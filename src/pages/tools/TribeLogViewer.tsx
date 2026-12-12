import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { getTribeLogs, type TribeLogEntry } from '../../utils/tauri';
import { useServerStore } from '../../stores/serverStore';
import { Button } from '../../ui/Button';
import { cn } from '../../utils/helpers';

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';

const EVENTS: Record<string, [string, string]> = {
    tamed: ['Tamed', 'text-state-run'],
    killed: ['Killed', 'text-state-err'],
    member_killed: ['Member killed', 'text-state-err'],
    enemy_killed: ['Enemy killed', 'text-accent'],
    destroyed: ['Destroyed', 'text-accent'],
    demolished: ['Demolished', 'text-accent'],
    starved: ['Starved', 'text-state-err'],
    claimed: ['Claimed', 'text-state-run'],
    member_added: ['Member joined', 'text-ink'],
    member_removed: ['Member left', 'text-ink'],
    tribe_renamed: ['Renamed', 'text-ink'],
    transfer: ['Transfer', 'text-ink'],
    other: ['Other', 'text-ink-dim'],
};
const kind = (type: string) => (type in EVENTS ? type : 'other');

// Tribe log of a server, newest day first, with a text filter and an event filter.
export default function TribeLogViewer() {
    const { t } = useTranslation();
    const servers = useServerStore((s) => s.servers);
    const activeServer = useServerStore((s) => s.activeServer);
    const [picked, setPicked] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [type, setType] = useState('all');
    const serverId = picked ?? activeServer?.id ?? servers[0]?.id;
    const logs = useQuery({ queryKey: ['tribe-logs', serverId], queryFn: () => getTribeLogs(serverId!, 500), enabled: serverId !== undefined });

    const label = (k: string) => t(`tribeLogView.events.${k}`, EVENTS[k][0]);
    const entries = logs.data?.entries ?? [];
    const counts = entries.reduce<Record<string, number>>((acc, e) => ({ ...acc, [kind(e.event_type)]: (acc[kind(e.event_type)] ?? 0) + 1 }), {});
    const shown = entries.filter((e) => (type === 'all' || kind(e.event_type) === type) && e.message.toLowerCase().includes(search.toLowerCase()));
    const days = new Map<number, TribeLogEntry[]>();
    for (const e of shown) (days.get(e.day) ?? days.set(e.day, []).get(e.day)!).push(e);
    const order = [...days.keys()].sort((a, b) => b - a);

    return (
        <div className="shell font-ui text-body text-ink">
            <div className="flex flex-wrap items-start gap-3">
                <div className="mr-auto">
                    <h1 className="text-2xl font-semibold">{t('tribeLogView.title', 'Tribe logs')}</h1>
                    <p className="mt-1 max-w-prose text-ink-dim">{t('tribeLogView.intro', 'What happened to each tribe: tames, deaths, destroyed buildings and members coming and going. Read from the server log files.')}</p>
                </div>
                <select aria-label={t('tribeLogView.server', 'Server')} className={FIELD} value={serverId ?? ''} onChange={(e) => setPicked(Number(e.target.value))}>
                    {servers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <Button icon={<RefreshCw aria-hidden className={cn('size-4', logs.isFetching && 'motion-safe:animate-spin')} />} disabled={serverId === undefined} onClick={() => logs.refetch()}>
                    {t('tribeLogView.refresh', 'Refresh')}
                </Button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
                <input type="search" aria-label={t('tribeLogView.search', 'Search the log')} placeholder={t('tribeLogView.search', 'Search the log')}
                    className={cn(FIELD, 'min-w-64 flex-1')} value={search} onChange={(e) => setSearch(e.target.value)} />
                <select aria-label={t('tribeLogView.type', 'Event')} className={FIELD} value={type} onChange={(e) => setType(e.target.value)}>
                    <option value="all">{t('tribeLogView.allEvents', { count: entries.length, defaultValue: 'All events ({{count}})' })}</option>
                    {Object.keys(EVENTS).filter((k) => counts[k]).map((k) => <option key={k} value={k}>{`${label(k)} (${counts[k]})`}</option>)}
                </select>
            </div>

            {logs.isError ? (
                <p role="alert" className="mt-4 text-state-err">{t('tribeLogView.failed', { message: String(logs.error), defaultValue: 'Could not read the tribe logs: {{message}}' })}</p>
            ) : logs.isPending ? (
                <p className="mt-4 text-ink-dim">{serverId === undefined ? t('tribeLogView.noServers', 'There are no servers yet.') : t('tribeLogView.loading', 'Reading the logs…')}</p>
            ) : !shown.length ? (
                <p className="mt-4 text-ink-dim">{entries.length ? t('tribeLogView.noMatch', 'No entries match the filters.') : t('tribeLogView.empty', 'This server has no tribe log entries yet.')}</p>
            ) : (
                order.map((day) => <Day key={day} day={day} entries={days.get(day)!} label={label} />)
            )}
        </div>
    );
}

function Day({ day, entries, label }: { day: number; entries: TribeLogEntry[]; label: (k: string) => string }) {
    const { t } = useTranslation();
    return (
        <section className="mt-4">
            <h2 className="mb-2 flex items-baseline gap-2 font-semibold">
                {t('tribeLogView.day', { day, defaultValue: 'Day {{day}}' })}
                <span className="text-small font-normal text-ink-dim">{t('tribeLogView.eventCount', { count: entries.length, defaultValue: '{{count}} events' })}</span>
            </h2>
            <ul className="rounded-lg border border-line bg-surface text-small">
                {entries.map((e, i) => (
                    <li key={i} className="flex flex-wrap items-baseline gap-x-3 border-b border-line px-3 py-2 last:border-0">
                        <span className="w-16 shrink-0 font-code text-tiny text-ink-dim">{e.timestamp}</span>
                        <span className={cn('w-28 shrink-0', EVENTS[kind(e.event_type)][1])}>{label(kind(e.event_type))}</span>
                        <span className="min-w-0 flex-1 break-words">{e.message}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
