import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Plus, Power, RotateCw, Sparkles, Trash2 } from 'lucide-react';
import type { Server } from '../types';
import { getRoutines, getRunningRoutines, runRoutineNow, saveRoutine, type Routine, type RoutineStep } from '../utils/routines';
import { deleteScheduledTask, getScheduledTasks, getSchedulerSettings, saveSchedulerSettings, toggleScheduledTask } from '../utils/tauri';
import { RoutineEditor, TemplateWizard } from '../components/scheduler/RoutineDialogs';
import { RoutineList, RunningRoutineBar } from '../components/scheduler/RoutineList';
import { Button, IconButton } from '../ui/Button';

const LIVE = new Set(['running', 'online']);
const LEADS = [1, 5, 10, 15, 30];
const MARKS = [30, 15, 10, 5, 1];

const newRoutine = (serverId: number): Routine => ({ id: 0, serverId, name: '', enabled: true, cronExpression: '0 18 * * *', runOnce: false, steps: [] });

// A server's routines, a stop or restart with warnings, and what is left of the old scheduler.
export default function ServerTasks({ server }: { server: Server }) {
    const { t } = useTranslation();
    const uid = useId();
    const qc = useQueryClient();
    const id = server.id;
    const { data: routines } = useQuery({ queryKey: ['routines', id], queryFn: () => getRoutines(id) });
    const { data: running = [] } = useQuery({ queryKey: ['running-routines'], queryFn: getRunningRoutines, refetchInterval: 15000 });
    const { data: legacy = [] } = useQuery({ queryKey: ['scheduled-tasks', id], queryFn: () => getScheduledTasks(id) });
    const { data: legacySettings } = useQuery({ queryKey: ['scheduler-settings', id], queryFn: () => getSchedulerSettings(id) });
    const [editing, setEditing] = useState<Routine | null>(null);
    const [templates, setTemplates] = useState(false);
    const [lead, setLead] = useState(10);
    const [starting, setStarting] = useState(false);

    const live = LIVE.has(server.status);
    const runningHere = running.find((r) => r.serverId === id);
    const list = routines ?? [];

    const refresh = () => {
        qc.invalidateQueries({ queryKey: ['routines'] });
        qc.invalidateQueries({ queryKey: ['running-routines'] });
    };

    // Errors propagate to the open dialog, which shows them.
    const save = async (items: Routine[], done: string) => {
        try {
            for (const r of items) await saveRoutine(r);
        } finally {
            refresh();
        }
        toast.success(done);
        setEditing(null);
        setTemplates(false);
    };

    // Replaces the old React-only countdown: a manual routine the backend runs (and the MCP can see).
    const withWarning = async (action: 'stop' | 'restart') => {
        const name = action === 'stop' ? t('tasksView.quick.stopName', 'Stop with warning') : t('tasksView.quick.restartName', 'Restart with warning');
        const ask = action === 'stop'
            ? t('tasksView.quick.confirmStop', { name: server.name, count: lead, defaultValue: 'Warn the players and stop {{name}} in {{count}} min?' })
            : t('tasksView.quick.confirmRestart', { name: server.name, count: lead, defaultValue: 'Warn the players and restart {{name}} in {{count}} min?' });
        if (!window.confirm(ask)) return;
        const message = action === 'stop'
            ? t('tasksView.quick.stopMessage', 'The server stops in {minutes} minute(s). Find a safe place!')
            : t('tasksView.quick.restartMessage', 'The server restarts in {minutes} minute(s). Find a safe place!');
        const steps: RoutineStep[] = [{ type: 'countdown', minutes: MARKS.filter((m) => m <= lead), message }, { type: 'saveWorld' }, { type: action }];
        const existing = list.find((r) => r.name === name && r.cronExpression === '@manual');
        setStarting(true);
        try {
            const rid = await saveRoutine({ ...(existing ?? newRoutine(id)), name, cronExpression: '@manual', runOnce: false, steps });
            await runRoutineNow(rid);
            toast.success(t('routines.toast.started', { name, defaultValue: 'Routine "{{name}}" started' }));
        } catch (err) {
            toast.error(String(err));
        }
        setStarting(false);
        refresh();
    };

    const legacyAct = async (action: () => Promise<unknown>) => {
        try {
            await action();
        } catch (err) {
            toast.error(String(err));
        }
        qc.invalidateQueries({ queryKey: ['scheduled-tasks', id] });
        qc.invalidateQueries({ queryKey: ['scheduler-settings', id] });
    };

    return (
        <div className="mt-6 space-y-4">
            {runningHere && <RunningRoutineBar run={runningHere} />}

            <section aria-labelledby={`${uid}-now`} className="rounded-lg border border-line bg-surface p-4">
                <h2 id={`${uid}-now`} className="font-semibold">{t('tasksView.quick.title', 'Stop or restart with a warning')}</h2>
                <p className="mt-1 max-w-prose text-small text-ink-dim">
                    {t('tasksView.quick.hint', 'Players get messages counting down, then the world is saved and the server stops or restarts.')}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-2 text-small text-ink-dim">
                        {t('tasksView.quick.in', 'In')}
                        <select className="h-8 rounded border border-line-strong bg-canvas px-2 text-ink" value={lead} onChange={(e) => setLead(Number(e.target.value))}>
                            {LEADS.map((m) => <option key={m} value={m}>{t('tasksView.quick.minutes', { count: m, defaultValue: '{{count}} min' })}</option>)}
                        </select>
                    </label>
                    <Button icon={<RotateCw aria-hidden className="size-4" />} disabled={!live || !!runningHere} loading={starting} onClick={() => withWarning('restart')}>
                        {t('tasksView.quick.restart', 'Restart')}
                    </Button>
                    <Button icon={<Power aria-hidden className="size-4" />} disabled={!live || !!runningHere} loading={starting} onClick={() => withWarning('stop')}>
                        {t('tasksView.quick.stop', 'Stop')}
                    </Button>
                    {!live && <span className="text-small text-ink-dim">{t('tasksView.quick.needsRunning', 'The server is not running.')}</span>}
                </div>
            </section>

            <section aria-labelledby={`${uid}-routines`} className="rounded-lg border border-line bg-surface">
                <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
                    <h2 id={`${uid}-routines`} className="mr-auto font-semibold">{t('tasksView.routines', 'Routines')}</h2>
                    <Button icon={<Sparkles aria-hidden className="size-4" />} onClick={() => setTemplates(true)}>{t('routines.fromTemplate', 'From template')}</Button>
                    <Button variant="primary" icon={<Plus aria-hidden className="size-4" />} onClick={() => setEditing(newRoutine(id))}>{t('routines.new', 'New routine')}</Button>
                </div>
                {!routines ? (
                    <p className="p-4 text-ink-dim">…</p>
                ) : !list.length ? (
                    <p className="max-w-prose p-4 text-ink-dim">
                        {t('tasksView.empty', 'No routines yet. A routine is a list of steps (warn, save, stop, back up, update, start…) that runs on a schedule or when you press Run now. Start from a template: opening hours, nightly maintenance or a weekend event.')}
                    </p>
                ) : (
                    <RoutineList routines={list} running={running} />
                )}
            </section>

            {(legacy.length > 0 || (legacySettings && legacySettings.mode !== 'disabled')) && (
                <section aria-labelledby={`${uid}-legacy`} className="rounded-lg border border-line bg-surface">
                    <h2 id={`${uid}-legacy`} className="border-b border-line px-4 py-3 font-semibold">{t('tasksView.legacy.title', 'Old scheduler')}</h2>
                    <p className="max-w-prose px-4 pt-3 text-small text-ink-dim">
                        {t('tasksView.legacy.hint', 'These still run, but they are a separate system. Recreate them as routines and delete them here.')}
                    </p>
                    {legacySettings && legacySettings.mode !== 'disabled' && (
                        <p className="flex flex-wrap items-center gap-3 px-4 pt-2 text-small">
                            {legacySettings.mode === 'basic'
                                ? t('tasksView.legacy.basic', { count: legacySettings.basicIntervalHours, defaultValue: 'Automatic restart every {{count}} h is on.' })
                                : t('tasksView.legacy.advanced', { time: legacySettings.advancedTime ?? '?', defaultValue: 'Daily maintenance at {{time}} is on.' })}
                            <Button variant="ghost" onClick={() => legacyAct(() => saveSchedulerSettings({ ...legacySettings, mode: 'disabled' }))}>{t('tasksView.legacy.turnOff', 'Turn off')}</Button>
                        </p>
                    )}
                    <ul className="mt-2">
                        {legacy.map((task) => (
                            <li key={task.id} className="flex items-center gap-3 border-t border-line px-4 py-2">
                                <label className="flex items-center gap-2 text-small text-ink-dim">
                                    <input type="checkbox" checked={task.enabled} onChange={(e) => legacyAct(() => toggleScheduledTask(task.id, e.target.checked))} />
                                    <span className="sr-only">{t('tasksView.enable', { name: task.taskName || task.taskType, defaultValue: 'Enable {{name}}' })}</span>
                                </label>
                                <div className={task.enabled ? 'min-w-0 flex-1' : 'min-w-0 flex-1 opacity-60'}>
                                    <div className="truncate">{task.taskName || task.taskType}</div>
                                    <div className="font-code text-tiny text-ink-dim">{task.taskType} {task.cronExpression}</div>
                                </div>
                                <IconButton label={t('tasksView.delete', { name: task.taskName || task.taskType, defaultValue: 'Delete {{name}}' })} className="hover:text-state-err"
                                    onClick={() => window.confirm(t('tasksView.legacy.confirmDelete', { name: task.taskName || task.taskType, defaultValue: 'Delete the old task {{name}}?' }))
                                        && legacyAct(() => deleteScheduledTask(task.id))}>
                                    <Trash2 aria-hidden className="size-4" />
                                </IconButton>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {editing && <RoutineEditor initial={editing} onCancel={() => setEditing(null)} onSave={(r) => save([r], t('routines.toast.saved', 'Routine saved'))} />}
            {templates && (
                <TemplateWizard serverId={id} onCancel={() => setTemplates(false)}
                    onCreate={(items) => save(items, t('routines.toast.created', { count: items.length, defaultValue: '{{count}} routines created' }))} />
            )}
        </div>
    );
}
