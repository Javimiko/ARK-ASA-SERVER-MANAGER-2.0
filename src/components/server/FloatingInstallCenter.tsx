import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, SquareTerminal, Trash2, X } from 'lucide-react';
import { useInstallStore, type InstallTask } from '../../stores/installStore';
import { IconButton } from '../../ui/Button';
import { cn } from '../../utils/helpers';

// Installs and updates running in the background, in the corner of every page.
export default function FloatingInstallCenter() {
    const { t } = useTranslation();
    const { activeInstalls, setViewingPath, removeInstall, clearCompleted, draftSetup, setDraftSetup, setDraftOpen, isDraftOpen } = useInstallStore();
    const [collapsed, setCollapsed] = useState(false);

    const tasks = Object.values(activeInstalls);
    const running = tasks.filter((task) => !task.isComplete && !task.isError).length;
    const finished = tasks.length - running;
    const hasDraft = !!draftSetup && !isDraftOpen;
    if (!tasks.length && !hasDraft) return null;

    const summary = running
        ? t('installCenter.activeJobs', { count: running, defaultValue: '{{count}} installs running' })
        : t('installCenter.allDone', 'All installations complete');

    return (
        <section aria-label={t('installCenter.title', 'Installation Center')}
            className="shell fixed bottom-4 right-4 z-50 w-80 rounded-lg border border-line-strong bg-raised font-ui text-body text-ink shadow-[0_8px_24px_rgb(0_0_0/0.45)]">
            <div className="flex items-center gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                    <h2 className="font-semibold">{t('installCenter.title', 'Installation Center')}</h2>
                    <p aria-live="polite" className="text-small text-ink-dim">{summary}</p>
                </div>
                {finished > 0 && (
                    <IconButton label={t('installCenter.clearAll', 'Clear finished jobs')} onClick={clearCompleted}>
                        <Trash2 aria-hidden className="size-4" />
                    </IconButton>
                )}
                <IconButton label={collapsed ? t('installCenter.expand', 'Show') : t('installCenter.collapse', 'Hide')} aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>
                    {collapsed ? <ChevronUp aria-hidden className="size-4" /> : <ChevronDown aria-hidden className="size-4" />}
                </IconButton>
            </div>

            {!collapsed && (
                <ul className="max-h-72 overflow-y-auto border-t border-line">
                    {hasDraft && (
                        <li className="flex items-center gap-2 border-b border-line px-3 py-2 last:border-0">
                            <button className="min-w-0 flex-1 truncate text-left hover:text-accent" onClick={() => setDraftOpen(true)}>
                                {t('installCenter.resumeDraft', { name: draftSetup.formData?.name || t('installCenter.unnamedSetup', 'Unnamed Server Setup'), defaultValue: 'Continue setting up {{name}}' })}
                            </button>
                            <IconButton label={t('installCenter.discard', 'Discard Draft')} onClick={() => setDraftSetup(null)}>
                                <X aria-hidden className="size-4" />
                            </IconButton>
                        </li>
                    )}
                    {tasks.map((task) => (
                        <TaskRow key={task.installPath} task={task} onLog={() => setViewingPath(task.installPath)} onRemove={() => removeInstall(task.installPath)} />
                    ))}
                </ul>
            )}
        </section>
    );
}

function TaskRow({ task, onLog, onRemove }: { task: InstallTask; onLog: () => void; onRemove: () => void }) {
    const { t } = useTranslation();
    const done = task.isComplete || task.isError;
    const pct = Math.round(Math.min(100, Math.max(0, task.progress)));
    return (
        <li className="border-b border-line px-3 py-2 last:border-0">
            <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{task.name}</p>
                    <p className={cn('truncate text-small', task.isError ? 'text-state-err' : 'text-ink-dim')} title={task.message || task.stage}>
                        {task.message || task.stage}
                    </p>
                </div>
                <IconButton label={t('installCenter.viewLogs', 'View Installation Logs')} onClick={onLog}>
                    <SquareTerminal aria-hidden className="size-4" />
                </IconButton>
                {done && (
                    <IconButton label={t('installCenter.dismiss', 'Dismiss')} onClick={onRemove}>
                        <X aria-hidden className="size-4" />
                    </IconButton>
                )}
            </div>
            <div className="mt-1 flex items-center gap-2">
                <div aria-hidden className="h-1 flex-1 rounded-full bg-surface">
                    <div className={cn('h-full rounded-full transition-[width] duration-500', task.isError ? 'bg-state-err' : task.isComplete ? 'bg-state-run' : 'bg-accent')} style={{ width: `${pct}%` }} />
                </div>
                <span className="w-9 text-right text-tiny tabular-nums text-ink-dim">{pct}%</span>
            </div>
        </li>
    );
}
