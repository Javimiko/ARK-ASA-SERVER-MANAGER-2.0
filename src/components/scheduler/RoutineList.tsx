import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Ban, Pencil, Play, Trash2 } from 'lucide-react';
import {
    cancelRoutine, deleteRoutine, runRoutineNow, saveRoutine, scheduleText, setRoutineEnabled,
    type Routine, type RunningRoutine,
} from '../../utils/routines';
import { Button, IconButton } from '../../ui/Button';
import { cn } from '../../utils/helpers';
import { RoutineEditor } from './RoutineDialogs';

const refreshRoutines = (qc: ReturnType<typeof useQueryClient>) => {
    qc.invalidateQueries({ queryKey: ['routines'] });
    qc.invalidateQueries({ queryKey: ['running-routines'] });
};

// The routine running on a server right now, with its step and a cancel button.
export function RunningRoutineBar({ run, label }: { run: RunningRoutine; label?: string }) {
    const { t } = useTranslation();
    return (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-accent bg-surface p-3">
            <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{label ? `${label}: ${run.name}` : run.name}</div>
                <div className="text-small text-ink-dim">
                    {t('routines.runningStep', { current: run.stepIndex + 1, total: run.stepCount, step: t(`routines.steps.${run.stepLabel}`, run.stepLabel), defaultValue: 'Step {{current}}/{{total}}: {{step}}' })}
                </div>
                <div aria-hidden className="mt-2 h-1 rounded-full bg-raised">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${((run.stepIndex + 1) / Math.max(1, run.stepCount)) * 100}%` }} />
                </div>
            </div>
            <Button variant="danger" icon={<Ban aria-hidden className="size-4" />}
                onClick={() => cancelRoutine(run.serverId).catch((err) => toast.error(String(err)))}>
                {t('routines.cancel', 'Cancel')}
            </Button>
        </div>
    );
}

// Rows of routines with on/off, run now, edit and delete. Editing opens the routine editor.
export function RoutineList({ routines, running }: { routines: Routine[]; running: RunningRoutine[] }) {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const [editing, setEditing] = useState<Routine | null>(null);

    const act = async (action: () => Promise<unknown>, done?: string) => {
        try {
            await action();
            if (done) toast.success(done);
        } catch (err) {
            toast.error(String(err));
        }
        refreshRoutines(qc);
    };

    const status = (r: Routine) => {
        if (!r.lastRun || !r.lastStatus || r.lastStatus === 'running') return null;
        const when = new Date(r.lastRun).toLocaleString();
        const text = {
            success: t('tasksView.lastOk', { when, defaultValue: 'Last run {{when}}' }),
            failed: t('tasksView.lastFailed', { when, error: r.lastError ?? '', defaultValue: 'Failed {{when}}: {{error}}' }),
            cancelled: t('tasksView.lastCancelled', { when, defaultValue: 'Cancelled {{when}}' }),
        }[r.lastStatus];
        return <span className={r.lastStatus === 'failed' ? 'text-state-err' : undefined}>{text}</span>;
    };

    return (
        <>
            <ul>
                {routines.map((r) => {
                    const busyServer = running.some((x) => x.serverId === r.serverId);
                    return (
                        <li key={r.id} className={cn('flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-0', running.some((x) => x.routineId === r.id) && 'bg-raised')}>
                            <label className="flex items-center gap-2 text-small text-ink-dim">
                                <input type="checkbox" checked={r.enabled} onChange={(e) => act(() => setRoutineEnabled(r.id, e.target.checked))} />
                                <span className="sr-only">{t('tasksView.enable', { name: r.name, defaultValue: 'Enable {{name}}' })}</span>
                            </label>
                            <div className={cn('min-w-0 flex-1', !r.enabled && 'opacity-60')}>
                                <div className="truncate font-medium">{r.name}</div>
                                <div className="text-small text-ink-dim">{scheduleText(r, t)}</div>
                                <div className="mt-1 text-tiny text-ink-dim">
                                    {r.steps.map((s) => (s.type === 'setConfig' ? `${s.key}=${s.value}` : t(`routines.steps.${s.type}`, s.type))).join(' → ')}
                                </div>
                                {status(r) && <div className="mt-1 text-tiny text-ink-dim">{status(r)}</div>}
                            </div>
                            <Button icon={<Play aria-hidden className="size-4" />} disabled={busyServer}
                                onClick={() => act(() => runRoutineNow(r.id), t('routines.toast.started', { name: r.name, defaultValue: 'Routine "{{name}}" started' }))}>
                                {t('routines.runNow', 'Run now')}
                            </Button>
                            <IconButton label={t('tasksView.edit', { name: r.name, defaultValue: 'Edit {{name}}' })} onClick={() => setEditing(r)}>
                                <Pencil aria-hidden className="size-4" />
                            </IconButton>
                            <IconButton label={t('tasksView.delete', { name: r.name, defaultValue: 'Delete {{name}}' })} className="hover:text-state-err"
                                onClick={() => window.confirm(t('tasksView.confirmDelete', { name: r.name, defaultValue: 'Delete the routine {{name}}?' })) && act(() => deleteRoutine(r.id))}>
                                <Trash2 aria-hidden className="size-4" />
                            </IconButton>
                        </li>
                    );
                })}
            </ul>
            {editing && (
                <RoutineEditor initial={editing} onCancel={() => setEditing(null)}
                    onSave={async (r) => {
                        try { await saveRoutine(r); } finally { refreshRoutines(qc); }
                        setEditing(null);
                        toast.success(t('routines.toast.saved', 'Routine saved'));
                    }} />
            )}
        </>
    );
}
