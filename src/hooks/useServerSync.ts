import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useServerStore } from '../stores/serverStore';
import { useTauriEvent } from './useTauriEvent';
import type { ServerStatus } from '../types';
import type { RoutineProgressEvent } from '../utils/routines';

/**
 * App-wide server sync: live status events, a 10 s refresh while the window is visible,
 * version checks and backend alerts. Mounted once in AppLayout so it works on every page.
 */
export function useServerSync() {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const servers = useServerStore((s) => s.servers);
    const serverIds = servers.map((s) => s.id).join(',');

    useEffect(() => {
        const id = setInterval(() => {
            if (document.visibilityState === 'visible') useServerStore.getState().refreshServers();
        }, 10000);
        return () => clearInterval(id);
    }, []);

    useEffect(() => {
        if (!serverIds) return;
        const { fetchLatestPublicVersion, fetchAllServerVersions } = useServerStore.getState();
        fetchLatestPublicVersion();
        fetchAllServerVersions();
    }, [serverIds]);

    // Public/LAN reachability shown by the server list.
    useEffect(() => {
        for (const server of servers) {
            const live = server.status === 'running' || server.status === 'updating' || server.status === 'starting';
            if (live && !server.reachability) {
                useServerStore.getState().checkReachability(server.id, server.ports.gamePort);
            }
        }
    }, [servers]);

    const nameOf = (id: number) =>
        servers.find((s) => s.id === id)?.name ?? t('dashboard.serverFallbackName', { id, defaultValue: `Server ${id}` });

    useTauriEvent<{ server_id: number; status: ServerStatus }>('server-status-change', (p) => {
        useServerStore.getState().updateServerStatus(p.server_id, p.status);
    });

    useTauriEvent<{ server_id: number; error_type: string; details: string; suggestions: string[] }>('mod_load_failure', (p) => {
        const suggestions = p.suggestions.map((s, i) => `${i + 1}. ${s}`).join('\n');
        toast.error(`${nameOf(p.server_id)}: ${p.error_type}\n${p.details}\n\n${t('dashboard.suggestionsLabel', 'Suggestions:')}\n${suggestions}`, { duration: 15000 });
    });

    useTauriEvent<{ server_id: number; anomaly_type: string; details: string }>('log_anomaly', (p) => {
        toast.error(`${nameOf(p.server_id)}: ${p.anomaly_type}\n${p.details}`, { duration: 15000 });
    });

    // Routines run in the backend; this keeps their progress fresh and reports how each one ended.
    useTauriEvent<RoutineProgressEvent>('routine-progress', (p) => {
        qc.invalidateQueries({ queryKey: ['running-routines'] });
        if (p.status === 'running') return;
        qc.invalidateQueries({ queryKey: ['routines'] });
        const name = `${nameOf(p.serverId)}: ${p.name}`;
        if (p.status === 'success') toast.success(t('routines.toast.finished', { name, defaultValue: 'Routine "{{name}}" finished' }));
        if (p.status === 'failed') toast.error(t('routines.toast.failed', { name, error: p.message ?? '', defaultValue: 'Routine "{{name}}" failed: {{error}}' }), { duration: 8000 });
        if (p.status === 'cancelled') toast(t('routines.toast.cancelled', { name, defaultValue: 'Routine "{{name}}" cancelled' }));
    });
}
