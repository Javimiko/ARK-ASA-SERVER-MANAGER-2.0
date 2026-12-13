import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { listen } from '@tauri-apps/api/event';
import { toast } from 'react-hot-toast';
import { ArrowDown, Ban, MessageSquare, UserX } from 'lucide-react';
import type { Server } from '../types';
import {
    getServerLogs, rconBanPlayer, rconCommand, rconGetPlayers, rconKickPlayer, rconMessagePlayer, rconUnbanPlayer,
    startLogStream, stopLogStream, type RconResponse,
} from '../utils/tauri';
import { Button, IconButton } from '../ui/Button';
import { cn, logLevel } from '../utils/helpers';

type Kind = 'error' | 'warn' | 'info' | 'command' | 'reply';
interface Line { id: number; text: string; kind: Kind }
interface LogEvent { server_id: number; line: string }

const MAX_LINES = 2000;
// RCON connects on its own, but only to a server the backend marks as running.
const RCON_READY = new Set(['running', 'online']);
const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';

const KIND_CLASS: Record<Kind, string> = {
    error: 'text-state-err',
    warn: 'text-accent',
    info: 'text-ink-dim',
    command: 'font-semibold text-ink',
    reply: 'text-ink',
};

// Live ShooterGame.log, RCON commands and the players online. Mount with key={server.id}.
export default function ServerConsole({ server }: { server: Server }) {
    const { t } = useTranslation();
    const uid = useId();
    const id = server.id;
    const ready = RCON_READY.has(server.status);
    const [lines, setLines] = useState<Line[]>([]);
    const [filter, setFilter] = useState('');
    const [onlyProblems, setOnlyProblems] = useState(false);
    const [follow, setFollow] = useState(true);
    const [command, setCommand] = useState('');
    const [sending, setSending] = useState(false);
    const nextId = useRef(0);
    const history = useRef<string[]>([]);
    const historyPos = useRef(-1);
    const feed = useRef<HTMLDivElement>(null);

    const toLines = useCallback((texts: string[], kind?: Kind) =>
        texts.map((text) => ({ id: nextId.current++, text, kind: kind ?? logLevel(text) })), []);
    const append = useCallback((texts: string[], kind?: Kind) => {
        const add = toLines(texts, kind);
        setLines((prev) => [...prev, ...add].slice(-MAX_LINES));
    }, [toLines]);

    useEffect(() => {
        let cancelled = false;
        const unlisten: (() => void)[] = [];
        const keep = (u: () => void) => (cancelled ? u() : unlisten.push(u));

        getServerLogs(id, server.installPath)
            .then((past) => {
                if (cancelled) return;
                setLines((prev) => {
                    const live = new Set(prev.map((l) => l.text));
                    return [...toLines(past.map((p) => p.line).filter((l) => !live.has(l))), ...prev].slice(-MAX_LINES);
                });
            })
            .catch((err) => append([String(err)], 'error'));

        listen<LogEvent>('server_log_line', (e) => {
            if (e.payload.server_id === id) append([e.payload.line]);
        }).then(keep);
        // The manager's own notices (start, stop, crash). Its copies of log-file lines already come above.
        listen<LogEvent>('server_log', (e) => {
            if (e.payload.server_id === id && e.payload.line.startsWith('[Manager]')) append([e.payload.line]);
        }).then(keep);
        startLogStream(id).catch((err) => append([String(err)], 'error'));

        return () => {
            cancelled = true;
            unlisten.forEach((u) => u());
            stopLogStream(id).catch(() => {});
        };
    }, [id, server.installPath, append, toLines]);

    const q = filter.trim().toLowerCase();
    const shown = lines.filter((l) => (!onlyProblems || l.kind === 'error' || l.kind === 'warn') && (!q || l.text.toLowerCase().includes(q)));

    useEffect(() => {
        if (follow && feed.current) feed.current.scrollTop = feed.current.scrollHeight;
    }, [shown.length, follow]);

    const onScroll = () => {
        const el = feed.current;
        if (el) setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
    };

    const send = async (raw: string) => {
        const cmd = raw.trim();
        if (!cmd || !ready) return;
        append([`> ${cmd}`], 'command');
        setSending(true);
        try {
            const res = await rconCommand(id, cmd);
            const out = (res.data || res.message || '').trim();
            const silent = !out || out.includes('no response');
            append(silent ? [t('consoleView.noReply', 'Done, no reply')] : out.split(/\r?\n/), res.success ? 'reply' : 'error');
        } catch (err) {
            append([String(err)], 'error');
        }
        setSending(false);
        setFollow(true);
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!command.trim()) return;
        history.current = [command.trim(), ...history.current.filter((c) => c !== command.trim())].slice(0, 50);
        historyPos.current = -1;
        send(command);
        setCommand('');
    };

    const browseHistory = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        e.preventDefault();
        const pos = Math.max(-1, Math.min(history.current.length - 1, historyPos.current + (e.key === 'ArrowUp' ? 1 : -1)));
        historyPos.current = pos;
        setCommand(pos < 0 ? '' : history.current[pos]);
    };

    const ask = (key: string, fallback: string) => window.prompt(t(key, fallback))?.trim();

    // `text`: asks for text to append to the command. `confirm`: asks before sending.
    const quick: { label: string; cmd: string; text?: boolean; confirm?: string }[] = [
        { label: t('consoleView.quick.save', 'Save world'), cmd: 'SaveWorld' },
        { label: t('consoleView.quick.players', 'List players'), cmd: 'ListPlayers' },
        { label: t('consoleView.quick.broadcast', 'Message everyone…'), cmd: 'Broadcast', text: true },
        { label: t('consoleView.quick.noon', 'Set time to 12:00'), cmd: 'SetTimeOfDay 12:00' },
        {
            label: t('consoleView.quick.wildDinos', 'Wipe wild dinos'), cmd: 'DestroyWildDinos',
            confirm: t('consoleView.confirmWildDinos', { name: server.name, defaultValue: 'Kill every wild dino on {{name}}? They respawn over time.' }),
        },
    ];

    const runQuick = (c: (typeof quick)[number]) => {
        if (c.confirm && !window.confirm(c.confirm)) return;
        const text = c.text ? ask('consoleView.broadcastPrompt', 'Message for every player:') : '';
        if (c.text && !text) return;
        send(text ? `${c.cmd} ${text}` : c.cmd);
    };

    const players = useQuery({
        queryKey: ['rcon-players', id],
        queryFn: () => rconGetPlayers(id),
        enabled: ready,
        refetchInterval: 15000,
        retry: false,
    });

    const playerAction = async (run: () => Promise<RconResponse>, done: string) => {
        try {
            const res = await run();
            if (!res.success) throw res.message;
            toast.success(done);
        } catch (err) {
            toast.error(String(err));
        }
        players.refetch();
    };

    const unban = () => {
        const steamId = ask('consoleView.unbanPrompt', 'Player ID to unban:');
        if (steamId) playerAction(() => rconUnbanPlayer(id, steamId), t('consoleView.unbanned', 'Player unbanned'));
    };

    const list = players.data ?? [];

    return (
        <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <section aria-label={t('consoleView.log', 'Server log')} className="flex min-w-0 flex-col rounded-lg border border-line bg-surface">
                <div className="flex flex-wrap items-center gap-3 border-b border-line p-2">
                    <input type="search" className={cn(FIELD, 'w-56')} value={filter} onChange={(e) => setFilter(e.target.value)}
                        aria-label={t('consoleView.filter', 'Filter the log')} placeholder={t('consoleView.filter', 'Filter the log')} />
                    <label className="flex items-center gap-2 text-small text-ink-dim">
                        <input type="checkbox" checked={onlyProblems} onChange={(e) => setOnlyProblems(e.target.checked)} />
                        {t('consoleView.onlyProblems', 'Only errors and warnings')}
                    </label>
                    <span className="ml-auto text-small tabular-nums text-ink-dim">
                        {t('consoleView.count', { shown: shown.length, total: lines.length, defaultValue: '{{shown}} of {{total}} lines' })}
                    </span>
                    {!follow && (
                        <Button variant="ghost" icon={<ArrowDown aria-hidden className="size-4" />} onClick={() => setFollow(true)}>
                            {t('consoleView.follow', 'Go to the end')}
                        </Button>
                    )}
                </div>

                <div ref={feed} onScroll={onScroll} role="log" tabIndex={0}
                    className="h-[55vh] min-h-64 overflow-y-auto bg-canvas p-2 font-code text-small leading-5">
                    {shown.map((l) => (
                        <div key={l.id} className={cn('whitespace-pre-wrap break-words', KIND_CLASS[l.kind])}>{l.text}</div>
                    ))}
                    {!shown.length && (
                        <p className="text-ink-dim">{lines.length ? t('consoleView.noMatch', 'No line matches the filter.') : t('consoleView.empty', 'The log is empty.')}</p>
                    )}
                </div>

                <div className="flex flex-wrap gap-1 border-t border-line p-2">
                    {quick.map((c) => (
                        <Button key={c.label} variant="ghost" disabled={!ready} onClick={() => runQuick(c)}>{c.label}</Button>
                    ))}
                </div>

                <form onSubmit={submit} className="flex items-center gap-2 border-t border-line p-2">
                    <label htmlFor={`${uid}-cmd`} className="sr-only">{t('consoleView.command', 'RCON command')}</label>
                    <input id={`${uid}-cmd`} className={cn(FIELD, 'min-w-0 flex-1 font-code')} value={command} disabled={!ready}
                        autoComplete="off" spellCheck={false} onChange={(e) => setCommand(e.target.value)} onKeyDown={browseHistory}
                        placeholder={ready ? t('consoleView.commandHint', 'RCON command, for example ListPlayers') : t('consoleView.needsRunning', 'Start the server to send commands.')} />
                    <Button type="submit" variant="primary" disabled={!ready || !command.trim()} loading={sending}>
                        {t('consoleView.send', 'Send')}
                    </Button>
                </form>
            </section>

            <section aria-labelledby={`${uid}-players`} className="self-start rounded-lg border border-line bg-surface p-4">
                <h2 id={`${uid}-players`} className="mb-2 font-semibold">
                    {t('consoleView.players', 'Players online')}
                    {ready && players.data && <span className="ml-2 font-normal tabular-nums text-ink-dim">{list.length}</span>}
                </h2>
                {!ready ? (
                    <p className="text-small text-ink-dim">{t('consoleView.playersNeedRunning', 'Start the server to see who is playing.')}</p>
                ) : players.isError ? (
                    <p className="text-small text-state-err">{String(players.error)}</p>
                ) : !players.data ? (
                    <p className="text-small text-ink-dim">…</p>
                ) : !list.length ? (
                    <p className="text-small text-ink-dim">{t('consoleView.nobody', 'Nobody is playing.')}</p>
                ) : (
                    <ul>
                        {list.map((p) => (
                            <li key={p.steamId} className="flex items-center gap-1 border-b border-line py-1 last:border-0">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate">{p.name}</div>
                                    <div className="truncate font-code text-tiny text-ink-dim" title={p.steamId}>{p.steamId}</div>
                                </div>
                                <IconButton label={t('consoleView.message', { name: p.name, defaultValue: 'Message {{name}}' })}
                                    onClick={() => {
                                        const m = ask('consoleView.messagePrompt', 'Private message:');
                                        if (m) playerAction(() => rconMessagePlayer(id, p.steamId, m), t('consoleView.messageSent', 'Message sent'));
                                    }}>
                                    <MessageSquare aria-hidden className="size-4" />
                                </IconButton>
                                <IconButton label={t('consoleView.kick', { name: p.name, defaultValue: 'Kick {{name}}' })}
                                    onClick={() => window.confirm(t('consoleView.confirmKick', { name: p.name, defaultValue: 'Kick {{name}} from the server?' }))
                                        && playerAction(() => rconKickPlayer(id, p.steamId), t('consoleView.kicked', 'Player kicked'))}>
                                    <UserX aria-hidden className="size-4" />
                                </IconButton>
                                <IconButton label={t('consoleView.ban', { name: p.name, defaultValue: 'Ban {{name}}' })} className="hover:text-state-err"
                                    onClick={() => window.confirm(t('consoleView.confirmBan', { name: p.name, defaultValue: 'Ban {{name}}? They will not be able to join until unbanned.' }))
                                        && playerAction(() => rconBanPlayer(id, p.steamId), t('consoleView.banned', 'Player banned'))}>
                                    <Ban aria-hidden className="size-4" />
                                </IconButton>
                            </li>
                        ))}
                    </ul>
                )}
                <Button variant="ghost" className="mt-3" disabled={!ready} onClick={unban}>{t('consoleView.unban', 'Unban a player…')}</Button>
            </section>
        </div>
    );
}
