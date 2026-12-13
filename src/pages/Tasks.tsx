import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useServerStore } from '../stores/serverStore';
import { getRoutines, getRunningRoutines } from '../utils/routines';
import { RoutineList, RunningRoutineBar } from '../components/scheduler/RoutineList';

// Every routine of every server, and what is running now. Creating routines lives in each server's Tasks tab.
export default function Tasks() {
    const { t } = useTranslation();
    const servers = useServerStore((s) => s.servers);
    const { data: routines } = useQuery({ queryKey: ['routines', 'all'], queryFn: () => getRoutines() });
    const { data: running = [] } = useQuery({ queryKey: ['running-routines'], queryFn: getRunningRoutines, refetchInterval: 15000 });
    const nameOf = (id: number) => servers.find((s) => s.id === id)?.name ?? `#${id}`;

    return (
        <div className="shell font-ui text-body text-ink">
            <h1 className="text-2xl font-semibold">{t('tasksView.title', 'Tasks')}</h1>
            <p className="mt-1 max-w-prose text-ink-dim">
                {t('tasksView.intro', 'Routines of every server. Create and change them in the Tasks tab of each server.')}
            </p>

            {running.length > 0 && (
                <div className="mt-6 space-y-2">
                    {running.map((r) => <RunningRoutineBar key={r.serverId} run={r} label={nameOf(r.serverId)} />)}
                </div>
            )}

            <div className="mt-6 space-y-4">
                {servers.map((s) => {
                    const own = routines?.filter((r) => r.serverId === s.id) ?? [];
                    return (
                        <section key={s.id} aria-label={s.name} className="rounded-lg border border-line bg-surface">
                            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                                <h2 className="font-semibold">{s.name}</h2>
                                <Link to={`/servers/${s.id}/tasks`} className="text-small text-accent underline">
                                    {own.length ? t('tasksView.manage', 'Manage') : t('tasksView.add', 'Add a routine')}
                                </Link>
                            </div>
                            {!routines ? (
                                <p className="px-4 py-3 text-ink-dim">…</p>
                            ) : own.length ? (
                                <RoutineList routines={own} running={running} />
                            ) : (
                                <p className="px-4 py-3 text-small text-ink-dim">{t('tasksView.none', 'No routines.')}</p>
                            )}
                        </section>
                    );
                })}
            </div>
        </div>
    );
}
