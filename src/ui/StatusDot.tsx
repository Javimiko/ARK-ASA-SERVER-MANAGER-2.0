import { useTranslation } from 'react-i18next';
import type { ServerStatus } from '../types';
import { cn } from '../utils/helpers';

export type ServerTone = 'run' | 'busy' | 'stop' | 'err';

/** Collapses the backend's server statuses into the four tones the UI shows. */
function serverTone(status: ServerStatus): ServerTone {
    switch (status) {
        case 'online':
            return 'run';
        // 'running' means the process is up but players cannot join yet.
        case 'running':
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

const STATUS_LABEL: Record<ServerStatus, [string, string]> = {
    online: ['shell.status.running', 'Running'],
    running: ['shell.status.starting', 'Starting'],
    starting: ['shell.status.starting', 'Starting'],
    restarting: ['shell.status.restarting', 'Restarting'],
    updating: ['shell.status.updating', 'Updating'],
    repairing: ['shell.status.repairing', 'Repairing'],
    crashed: ['shell.status.crashed', 'Crashed'],
    startup_timeout: ['shell.status.timeout', 'Did not start in time'],
    stopped: ['shell.status.stopped', 'Stopped'],
};

/** Server state dot. The state is also exposed as text: visible with showLabel, otherwise for screen readers. */
export function StatusDot({ status, showLabel = false, className }: { status: ServerStatus; showLabel?: boolean; className?: string }) {
    const { t } = useTranslation();
    const tone = serverTone(status);
    const label = t(...(STATUS_LABEL[status] ?? STATUS_LABEL.stopped));
    return (
        <span className={cn('inline-flex shrink-0 items-center gap-2', className)} title={showLabel ? undefined : label}>
            <span aria-hidden="true" className={cn('size-2.5 rounded-full', TONE_CLASS[tone])} />
            <span className={showLabel ? undefined : 'sr-only'}>{label}</span>
        </span>
    );
}
