import { useTranslation } from 'react-i18next';
import type { ServerStatus } from '../types';
import { cn } from '../utils/helpers';

export type ServerTone = 'run' | 'busy' | 'stop' | 'err';

/** Collapses the backend's server statuses into the four states the UI shows. */
function serverTone(status: ServerStatus): ServerTone {
    switch (status) {
        case 'running':
        case 'online':
            return 'run';
        case 'starting':
        case 'updating':
        case 'restarting':
        case 'repairing':
            return 'busy';
        case 'crashed':
        case 'startup_timeout':
            return 'err';
        default:
            return 'stop';
    }
}

const TONE_CLASS: Record<ServerTone, string> = {
    run: 'bg-state-run',
    busy: 'bg-state-busy motion-safe:animate-pulse',
    // Hollow ring, so "stopped" differs from the others by shape and not only by color.
    stop: 'border-2 border-state-stop',
    err: 'bg-state-err',
};

const TONE_LABEL: Record<ServerTone, [string, string]> = {
    run: ['shell.status.running', 'Running'],
    busy: ['shell.status.busy', 'Working'],
    stop: ['shell.status.stopped', 'Stopped'],
    err: ['shell.status.error', 'Error'],
};

/** Server state dot. The state is also exposed as text: visible with showLabel, otherwise for screen readers. */
export function StatusDot({ status, showLabel = false, className }: { status: ServerStatus; showLabel?: boolean; className?: string }) {
    const { t } = useTranslation();
    const tone = serverTone(status);
    const label = t(...TONE_LABEL[tone]);
    return (
        <span className={cn('inline-flex shrink-0 items-center gap-2', className)} title={showLabel ? undefined : label}>
            <span aria-hidden="true" className={cn('size-2.5 rounded-full', TONE_CLASS[tone])} />
            <span className={showLabel ? undefined : 'sr-only'}>{label}</span>
        </span>
    );
}
