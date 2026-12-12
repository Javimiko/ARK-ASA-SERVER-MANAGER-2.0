import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import type { Server } from '../../types';
import { getInstalledMods, readFileContent } from '../../utils/tauri';
import { joinPlatformPath } from '../../platform/platform';
import { parseStartupLog, type StartupPhase } from '../../utils/startupLog';
import { cn } from '../../utils/helpers';

const STARTING = new Set(['starting', 'running', 'restarting']);
const STEPS: StartupPhase[] = ['process', 'mods', 'world', 'ready'];
// loadMods belongs to the mods step.
const stepOf = (phase: StartupPhase) => STEPS.indexOf(phase === 'loadMods' ? 'mods' : phase);

/** Startup phases while the server is not ready yet ('running' means the process is up, 'online' that players can join). */
export default function StartupProgress({ server }: { server: Server }) {
    const { t } = useTranslation();
    const active = STARTING.has(server.status);
    const log = useQuery({
        queryKey: ['startup-log', server.id],
        queryFn: async () => ({
            ...parseStartupLog(await readFileContent(joinPlatformPath(server.installPath, 'ShooterGame/Saved/Logs/ShooterGame.log')).catch(() => '')),
            now: Date.now(),
        }),
        enabled: active,
        refetchInterval: 3000,
    });
    const mods = useQuery({ queryKey: ['installed-mods', server.id], queryFn: () => getInstalledMods(server.id), enabled: active });
    if (!active) return null;

    const state = log.data;
    const phase = state?.phase ?? 'process';
    const total = mods.data?.filter((m) => m.enabled !== false).length ?? 0;
    const minutes = state?.startedAt ? Math.max(0, Math.floor((state.now - state.startedAt) / 60000)) : null;
    // A log hours old is the previous run's, before ARK opens a new one.
    const elapsed = minutes !== null && minutes < 180 ? minutes : 0;

    const label = phase === 'mods'
        ? (state!.downloaded > 0
            ? (total >= state!.downloaded
                ? t('startup.downloadingOf', { done: state!.downloaded, total, defaultValue: 'Downloading mods: {{done}} of {{total}}' })
                : t('startup.downloading', { done: state!.downloaded, defaultValue: 'Downloading mods: {{done}}' }))
            : t('startup.checkingMods', 'Checking mods with CurseForge…'))
        : phase === 'loadMods' ? t('startup.loadingMods', { count: state!.loading ?? total, defaultValue: 'Loading {{count}} mods…' })
            : phase === 'world' ? t('startup.world', 'Loading the map and the saved world. This is the longest part.')
                : phase === 'ready' ? t('startup.ready', 'Almost ready…')
                    : t('startup.process', 'Opening the server process…');
    const current = stepOf(phase);

    return (
        <section aria-label={t('startup.title', 'Startup')} className="mt-4 rounded-lg border border-line bg-surface p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p aria-live="polite" className="font-medium">{label}</p>
                <p className="text-small text-ink-dim">
                    {!!elapsed && t('startup.elapsed', { count: elapsed, defaultValue: '{{count}} min so far' })}
                    {' '}{t('startup.joinHint', 'Players can join when it finishes.')}
                </p>
            </div>
            <ol className="mt-3 grid grid-cols-4 gap-2 text-small">
                {STEPS.map((step, i) => (
                    <li key={step} aria-current={i === current ? 'step' : undefined} className={i <= current ? 'text-ink' : 'text-ink-dim'}>
                        <div aria-hidden className={cn('h-1 rounded-full', i < current ? 'bg-accent' : i === current ? 'bg-accent motion-safe:animate-pulse' : 'bg-raised')} />
                        <span className="mt-1 block">{t(`startup.steps.${step}`, step)}</span>
                    </li>
                ))}
            </ol>
        </section>
    );
}
