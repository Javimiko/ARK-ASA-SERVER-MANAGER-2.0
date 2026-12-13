import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { ArrowDown, ArrowUp, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { Server, ServerModUpdateReport } from '../types';
import { checkServerModUpdates, getInstalledMods, pushModUpdates, toggleMod, uninstallMod, updateModOrder } from '../utils/tauri';
import { Button, IconButton } from '../ui/Button';
import { cn } from '../utils/helpers';

const LIVE = new Set(['running', 'online', 'starting', 'restarting', 'updating']);
const WARNINGS = [0, 5, 10, 15];

// Installed mods of one server: load order, on/off, remove, and CurseForge updates.
export default function ServerMods({ server }: { server: Server }) {
    const { t } = useTranslation();
    const uid = useId();
    const qc = useQueryClient();
    const id = server.id;
    const live = LIVE.has(server.status);
    const queryKey = ['installed-mods', id];
    const { data: mods, error } = useQuery({ queryKey, queryFn: () => getInstalledMods(id) });
    const [busy, setBusy] = useState(false);
    const [report, setReport] = useState<ServerModUpdateReport | null>(null);
    const [checking, setChecking] = useState(false);
    const [pushing, setPushing] = useState(false);
    const [warning, setWarning] = useState(5);

    const list = mods ?? [];
    const updates = report?.mods.filter((m) => m.hasUpdate) ?? [];
    const outdated = new Set(updates.map((m) => m.modId));

    const run = async (action: () => Promise<unknown>, done?: string) => {
        setBusy(true);
        try {
            await action();
            if (done) toast.success(done);
        } catch (err) {
            toast.error(String(err));
        }
        setBusy(false);
        qc.invalidateQueries({ queryKey });
    };

    const move = (index: number, delta: number) => {
        const ids = list.map((m) => m.id);
        [ids[index], ids[index + delta]] = [ids[index + delta], ids[index]];
        run(() => updateModOrder(id, ids));
    };

    const check = async () => {
        setChecking(true);
        try {
            setReport(await checkServerModUpdates(id));
        } catch (err) {
            toast.error(String(err));
        }
        setChecking(false);
    };

    const push = async () => {
        const names = updates.map((m) => m.name).join(', ');
        const msg = live
            ? t('modsView.confirmPushLive', { names, minutes: warning, defaultValue: 'Update {{names}}? Players get a {{minutes}} min warning, then the world is saved and the server restarts.' })
            : t('modsView.confirmPush', { names, defaultValue: 'Update {{names}}? They download again on the next start.' });
        if (!window.confirm(msg)) return;
        setPushing(true);
        try {
            // A running server is always restarted: its mod folders cannot be replaced while it runs.
            const res = await pushModUpdates(id, updates.map((m) => m.modId), true, live ? warning : 0);
            if (!res.success) throw res.message;
            toast.success(res.message || t('modsView.pushed', 'Mods updated'));
            setReport(null);
        } catch (err) {
            toast.error(String(err));
        }
        setPushing(false);
        qc.invalidateQueries({ queryKey });
    };

    return (
        <div className="mt-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
                <Link to={`/mods?server=${id}`}
                    className="inline-flex h-8 items-center gap-2 rounded bg-accent px-3 font-medium text-canvas hover:brightness-110">
                    <Plus aria-hidden className="size-4" />{t('modsView.add', 'Add mods')}
                </Link>
                <Button icon={<RefreshCw aria-hidden className="size-4" />} loading={checking} disabled={!list.length} onClick={check}>
                    {t('modsView.checkUpdates', 'Check for updates')}
                </Button>
                {live && <p className="text-small text-ink-dim">{t('modsView.liveHint', 'Changes apply on the next restart.')}</p>}
            </div>

            {report && (
                <section aria-live="polite" className={cn('rounded-lg border bg-surface p-4', updates.length ? 'border-accent' : 'border-line')}>
                    {updates.length ? (
                        <div className="flex flex-wrap items-center gap-3">
                            <p className="mr-auto">{t('modsView.updatesFound', { count: updates.length, defaultValue: '{{count}} mods have an update.' })}</p>
                            {live && (
                                <label className="flex items-center gap-2 text-small text-ink-dim">
                                    {t('modsView.warning', 'Warn players')}
                                    <select className="h-8 rounded border border-line-strong bg-canvas px-2 text-ink" value={warning}
                                        onChange={(e) => setWarning(Number(e.target.value))}>
                                        {WARNINGS.map((m) => (
                                            <option key={m} value={m}>{m ? t('modsView.minutes', { count: m, defaultValue: '{{count}} min before' }) : t('modsView.noWarning', 'No warning')}</option>
                                        ))}
                                    </select>
                                </label>
                            )}
                            <Button variant="primary" loading={pushing} onClick={push}>
                                {live ? t('modsView.pushRestart', 'Update and restart') : t('modsView.push', 'Update')}
                            </Button>
                            {pushing && live && warning > 0 && (
                                <p className="w-full text-small text-ink-dim">{t('modsView.waiting', { count: warning, defaultValue: 'Waiting {{count}} min for players before restarting…' })}</p>
                            )}
                        </div>
                    ) : (
                        <p className="text-ink-dim">{t('modsView.upToDate', 'Every mod is up to date.')}</p>
                    )}
                </section>
            )}

            <section aria-labelledby={`${uid}-title`} className="rounded-lg border border-line bg-surface">
                <h2 id={`${uid}-title`} className="border-b border-line px-4 py-3 font-semibold">
                    {t('modsView.installed', 'Installed mods')}
                    {mods && <span className="ml-2 font-normal tabular-nums text-ink-dim">{list.filter((m) => m.enabled !== false).length}/{list.length}</span>}
                </h2>
                {error ? (
                    <p className="p-4 text-state-err">{String(error)}</p>
                ) : !mods ? (
                    <p className="p-4 text-ink-dim">…</p>
                ) : !list.length ? (
                    <p className="p-4 text-ink-dim">{t('modsView.none', 'This server has no mods. Add them by name or ID.')}</p>
                ) : (
                    <ol>
                        {list.map((m, i) => {
                            const on = m.enabled !== false;
                            return (
                                <li key={m.id} className="flex items-center gap-3 border-b border-line px-4 py-2 last:border-0">
                                    <span className="w-6 text-right text-small tabular-nums text-ink-dim">{i + 1}</span>
                                    {m.thumbnailUrl
                                        ? <img src={m.thumbnailUrl} alt="" loading="lazy" className="size-8 rounded object-cover" />
                                        : <span aria-hidden className="size-8 rounded bg-raised" />}
                                    <div className={cn('min-w-0 flex-1', !on && 'opacity-60')}>
                                        <div className="truncate">
                                            {m.name}
                                            {outdated.has(m.id) && <span className="ml-2 text-small text-accent">{t('modsView.hasUpdate', 'Update available')}</span>}
                                        </div>
                                        <div className="font-code text-tiny text-ink-dim">
                                            {m.id}
                                            {m.author && <span className="ml-3 font-ui">{m.author}</span>}
                                            {m.isLocal && <span className="ml-3 font-ui">{t('modsView.local', 'local copy, not on CurseForge')}</span>}
                                        </div>
                                    </div>
                                    <label className="flex items-center gap-2 text-small text-ink-dim">
                                        <input type="checkbox" checked={on} disabled={busy}
                                            onChange={(e) => run(() => toggleMod(id, m.id, e.target.checked))} />
                                        {t('modsView.enabled', 'On')}
                                        <span className="sr-only">{m.name}</span>
                                    </label>
                                    <IconButton label={t('modsView.moveUp', { name: m.name, defaultValue: 'Load {{name}} earlier' })} disabled={busy || i === 0} onClick={() => move(i, -1)}>
                                        <ArrowUp aria-hidden className="size-4" />
                                    </IconButton>
                                    <IconButton label={t('modsView.moveDown', { name: m.name, defaultValue: 'Load {{name}} later' })} disabled={busy || i === list.length - 1} onClick={() => move(i, 1)}>
                                        <ArrowDown aria-hidden className="size-4" />
                                    </IconButton>
                                    <IconButton label={t('modsView.remove', { name: m.name, defaultValue: 'Remove {{name}}' })} disabled={busy} className="hover:text-state-err"
                                        onClick={() => window.confirm(t('modsView.confirmRemove', { name: m.name, server: server.name, defaultValue: 'Remove {{name}} from {{server}}?' }))
                                            && run(() => uninstallMod(id, m.id), t('modsView.removed', 'Mod removed'))}>
                                        <Trash2 aria-hidden className="size-4" />
                                    </IconButton>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </section>
        </div>
    );
}
