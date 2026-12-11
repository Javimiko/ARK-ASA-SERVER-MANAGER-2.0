import type { TFunction } from 'i18next';
import { checkPortConflicts, startServer } from './tauri';

/**
 * Starts a server, but first checks whether a running server already uses its ports and, if so,
 * asks before starting anyway. Returns false when the user cancels.
 */
export async function startServerChecked(serverId: number, t: TFunction): Promise<boolean> {
    // If the check itself fails, start anyway and let the backend report the problem.
    const result = await checkPortConflicts(serverId).catch(() => null);
    const active = result?.conflicts.filter((c) => c.is_running) ?? [];
    if (active.length) {
        const list = active
            .map((c) => `${c.port_type} ${c.port_number}${c.conflicting_server_name ? ` (${c.conflicting_server_name})` : ''}`)
            .join('\n');
        const ok = window.confirm(t('serverView.portConflict', {
            list,
            defaultValue: 'These ports are already used by a running server:\n{{list}}\n\nStart anyway?',
        }));
        if (!ok) return false;
    }
    await startServer(serverId);
    return true;
}
