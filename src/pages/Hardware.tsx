import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import { Copy, Save } from 'lucide-react';
import { useHardwareStore, type HardwareAllocation } from '../stores/hardwareStore';
import { useServerStore } from '../stores/serverStore';
import { Button, IconButton } from '../ui/Button';
import { StatusDot } from '../ui/StatusDot';
import { cn } from '../utils/helpers';

const PRIORITIES = ['Idle', 'BelowNormal', 'Normal', 'AboveNormal', 'High', 'RealTime'] as const;
type Preset = 'all' | 'even' | 'odd' | 'skip_os' | 'first_half' | 'second_half' | 'none';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Cores the server may run on; an empty list means all of them. */
function coresOf(alloc: HardwareAllocation | undefined, total: number): number[] {
    if (!alloc || alloc.useAllCores) return range(total);
    try {
        const cores: number[] = JSON.parse(alloc.cpuAffinity || '[]');
        return cores.length ? cores : range(total);
    } catch {
        return range(total);
    }
}

function maskHex(cores: number[]) {
    const mask = cores.reduce((m, c) => m | (1n << BigInt(c)), 0n);
    return `0x${mask.toString(16).toUpperCase().padStart(8, '0')}`;
}

// CPU cores and Windows priority for each server process.
export default function Hardware() {
    const { t } = useTranslation();
    const servers = useServerStore((s) => s.servers);
    const { cpuTopology, allocations, fetchTopology, fetchAllocation, saveAllocation, loading, error } = useHardwareStore();
    const [selectedId, setSelectedId] = useState<number | null>(null);
    // Unsaved changes, kept per server so switching servers drops them.
    const [draft, setDraft] = useState<{ serverId: number; cores: number[]; priority: string } | null>(null);

    const total = cpuTopology?.logical_cores || 8;
    const physical = cpuTopology?.physical_cores || total / 2;
    const selected = servers.find((s) => s.id === selectedId) ?? servers[0];
    const stored = selected ? allocations[selected.id] : undefined;
    const storedCores = coresOf(stored, total);
    const storedPriority = stored?.processPriority || 'Normal';
    const { cores, priority } = draft && draft.serverId === selected?.id ? draft : { cores: storedCores, priority: storedPriority };
    const all = cores.length === total;
    const edit = (patch: { cores?: number[]; priority?: string }) => selected && setDraft({ serverId: selected.id, cores, priority, ...patch });

    useEffect(() => { fetchTopology(); }, [fetchTopology]);
    useEffect(() => { servers.forEach((s) => fetchAllocation(s.id)); }, [servers, fetchAllocation]);

    // Other servers that may run on each core.
    const sharedBy = useMemo(() => {
        const map: Record<number, string[]> = {};
        for (const s of servers) {
            if (s.id === selected?.id || !allocations[s.id]) continue;
            for (const c of coresOf(allocations[s.id], total)) (map[c] ??= []).push(s.name);
        }
        return map;
    }, [servers, selected, allocations, total]);

    const dirty = priority !== storedPriority || cores.join() !== storedCores.join();

    const toggle = (core: number) => edit({ cores: cores.includes(core) ? cores.filter((c) => c !== core) : [...cores, core].sort((a, b) => a - b) });

    const half = Math.ceil(total / 2);
    const presets: [Preset, string, number[]][] = [
        ['all', t('hardwareView.presetAll', 'All'), range(total)],
        ['skip_os', t('hardwareView.presetSkipOs', 'All but 0 and 1'), range(total).filter((i) => i >= 2)],
        ['even', t('hardwareView.presetEven', 'Even'), range(total).filter((i) => i % 2 === 0)],
        ['odd', t('hardwareView.presetOdd', 'Odd'), range(total).filter((i) => i % 2 === 1)],
        ['first_half', t('hardwareView.presetRange', { from: 0, to: half - 1, defaultValue: '{{from}}–{{to}}' }), range(half)],
        ['second_half', t('hardwareView.presetRange', { from: half, to: total - 1, defaultValue: '{{from}}–{{to}}' }), range(total - half).map((i) => i + half)],
        ['none', t('hardwareView.presetNone', 'None'), []],
    ];

    const choosePriority = (value: string) => {
        if (value === 'RealTime' && !window.confirm(t('hardwareView.realTimeConfirm',
            'RealTime runs the server ahead of Windows itself, including mouse, keyboard and remote desktop. Under heavy load the machine can stop responding. High is usually enough. Use RealTime anyway?'))) return;
        edit({ priority: value });
    };

    const save = async () => {
        if (!selected) return;
        // No cores would leave the process unable to run: save it as all cores.
        const useAll = cores.length === 0 || cores.length === total;
        try {
            await saveAllocation({ serverId: selected.id, useAllCores: useAll, cpuAffinity: JSON.stringify(useAll ? range(total) : cores), processPriority: priority });
            setDraft(null);
            toast.success(t('hardwareView.saved', { name: selected.name, defaultValue: 'Saved. {{name}} uses it from its next start.' }));
        } catch (err) {
            toast.error(t('hardwareView.saveFailed', { message: String(err), defaultValue: 'Could not save: {{message}}' }));
        }
    };

    const mask = maskHex(cores.length ? cores : range(total));
    const copyMask = () => navigator.clipboard.writeText(mask).then(() => toast.success(t('hardwareView.maskCopied', { mask, defaultValue: 'Copied {{mask}}' })));

    return (
        <div className="shell font-ui text-body text-ink">
            <div className="flex flex-wrap items-start gap-3">
                <div className="mr-auto">
                    <h1 className="text-2xl font-semibold">{t('hardwareView.title', 'Hardware')}</h1>
                    <p className="mt-1 max-w-prose text-ink-dim">
                        {t('hardwareView.intro', 'Choose which processor cores each server may use and how much priority Windows gives it. Changes apply the next time the server starts.')}
                    </p>
                </div>
                <p className="text-small text-ink-dim">
                    {t('hardwareView.topology', { physical, logical: total, defaultValue: '{{physical}} cores, {{logical}} threads' })}
                </p>
            </div>

            {error && <p role="alert" className="mt-4 rounded-lg border border-state-err px-4 py-3 text-state-err">{String(error)}</p>}

            {!servers.length ? (
                <p className="mt-6 text-ink-dim">{t('hardwareView.noServers', 'There are no servers yet.')}</p>
            ) : (
                <div className="mt-6 grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
                    <ul aria-label={t('hardwareView.servers', 'Servers')} className="self-start rounded-lg border border-line bg-surface p-1">
                        {servers.map((s) => {
                            const n = coresOf(allocations[s.id], total).length;
                            return (
                                <li key={s.id}>
                                    <button aria-pressed={s.id === selected?.id} onClick={() => setSelectedId(s.id)}
                                        className={cn('flex w-full items-center gap-2 rounded px-3 py-2 text-left hover:bg-raised', s.id === selected?.id && 'bg-raised')}>
                                        <StatusDot status={s.status} />
                                        <span className="min-w-0 flex-1 truncate">{s.name}</span>
                                        <span className="shrink-0 text-small tabular-nums text-ink-dim">
                                            {n === total ? t('hardwareView.allCores', 'all') : n}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    {selected && (
                        <div className="flex min-w-0 flex-col gap-4">
                            <section aria-labelledby="hw-cores" className="rounded-lg border border-line bg-surface p-4">
                                <div className="flex flex-wrap items-center gap-3">
                                    <h2 id="hw-cores" className="mr-auto font-semibold">
                                        {t('hardwareView.coresOf', { name: selected.name, defaultValue: 'Cores for {{name}}' })}
                                    </h2>
                                    <Button variant="primary" icon={<Save aria-hidden className="size-4" />} loading={loading} disabled={!dirty} onClick={save}>
                                        {t('hardwareView.save', 'Save')}
                                    </Button>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-1" role="group" aria-label={t('hardwareView.presets', 'Quick choices')}>
                                    {presets.map(([key, label, list]) => (
                                        <Button key={key} variant="ghost" className="h-7 px-2 text-small" aria-pressed={cores.join() === list.join()} onClick={() => edit({ cores: list })}>
                                            {label}
                                        </Button>
                                    ))}
                                </div>

                                <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
                                    {range(total).map((i) => {
                                        const on = cores.includes(i);
                                        const others = sharedBy[i] ?? [];
                                        return (
                                            <button key={i} aria-pressed={on} onClick={() => toggle(i)}
                                                title={others.length ? t('hardwareView.sharedWith', { names: others.join(', '), defaultValue: 'Also used by {{names}}' }) : undefined}
                                                className={cn('flex flex-col items-center rounded border px-2 py-2 tabular-nums transition-colors',
                                                    on ? 'border-accent bg-accent/15 text-ink' : 'border-line text-ink-dim hover:bg-raised hover:text-ink')}>
                                                <span className="font-semibold">{i}</span>
                                                <span className="text-tiny text-ink-dim">
                                                    {others.length ? t('hardwareView.shared', { count: others.length, defaultValue: '+{{count}}' }) : ' '}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-dim">
                                    <span>
                                        {cores.length === 0
                                            ? t('hardwareView.noneWarning', 'No cores chosen: it will be saved as all cores.')
                                            : all ? t('hardwareView.usingAll', 'Uses every core.') : t('hardwareView.using', { count: cores.length, total, defaultValue: 'Uses {{count}} of {{total}} threads.' })}
                                    </span>
                                    <span>{t('hardwareView.sharedHint', 'A number under a core counts the other servers that may use it too.')}</span>
                                    <span className="ml-auto inline-flex items-center gap-1">
                                        {t('hardwareView.mask', 'Affinity mask')} <code className="font-code text-ink">{mask}</code>
                                        <IconButton label={t('hardwareView.copyMask', 'Copy mask')} onClick={copyMask}><Copy aria-hidden className="size-4" /></IconButton>
                                    </span>
                                </div>
                            </section>

                            <fieldset className="rounded-lg border border-line bg-surface p-4">
                                <legend className="float-left mb-3 w-full font-semibold">{t('hardwareView.priority', 'Priority in Windows')}</legend>
                                <div className="clear-both grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
                                    {PRIORITIES.map((p) => (
                                        <label key={p} className={cn('flex cursor-pointer gap-2 rounded px-3 py-2 hover:bg-raised', priority === p && 'bg-raised')}>
                                            <input type="radio" name="priority" className="mt-1" checked={priority === p} onChange={() => choosePriority(p)} />
                                            <span>
                                                <span className={cn('block font-medium', p === 'RealTime' && 'text-state-err')}>{t(`hardwareView.p.${p}`, p)}</span>
                                                <span className="block text-small text-ink-dim">{t(`hardwareView.p.${p}Hint`, '')}</span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
