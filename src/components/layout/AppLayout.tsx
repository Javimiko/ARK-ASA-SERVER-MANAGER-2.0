import { useEffect, useState } from 'react';
import { useIdleAnimations } from '../../hooks/useIdleAnimations';
import { useServerSync } from '../../hooks/useServerSync';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import TitleBar from './TitleBar';
import { optimizeMemory } from '../../utils/tauri';
import FloatingInstallCenter from '../server/FloatingInstallCenter';
import InstallServerDialog from '../server/InstallServerDialog';
import { useInstallStore } from '../../stores/installStore';
import { useServerStore } from '../../stores/serverStore';

export default function AppLayout() {
    useIdleAnimations();
    useServerSync();
    const location = useLocation();
    const navigate = useNavigate();
    const { activeInstalls, currentlyViewingPath, setViewingPath, isDraftOpen, setDraftOpen } = useInstallStore();
    const hasViewingTask = currentlyViewingPath && activeInstalls[currentlyViewingPath];
    const hasInstalledServers = useServerStore(state => state.servers.length > 0);

    // Stores start empty; wait for the first load before deciding there are no servers.
    const [serversLoaded, setServersLoaded] = useState(false);

    useEffect(() => {
        let cancelled = false;
        useServerStore.getState().refreshServers().finally(() => {
            if (!cancelled) setServersLoaded(true);
        });
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (serversLoaded && !hasInstalledServers) {
            const path = location.pathname;
            const isAllowed = path === '/servers' || path === '/settings';
            if (!isAllowed) {
                navigate('/servers', { replace: true });
            }
        }
    }, [serversLoaded, hasInstalledServers, location.pathname, navigate]);

    useEffect(() => {
        // Memory optimization: Trim working set periodically without page-fault churn
        const trimMemory = () => optimizeMemory().catch(() => { });

        trimMemory();
        const interval = setInterval(trimMemory, 180000);

        return () => clearInterval(interval);
    }, []);

    return (
        <div className="flex h-screen flex-col overflow-hidden bg-canvas text-[var(--text-primary)] theme-asa">
            <TitleBar />
            <div className="flex flex-1 overflow-hidden">
                <Sidebar />
                <main className="relative flex-1 overflow-y-auto theme-scrollbar">
                    {/* Legacy pages keep their container until each one is redesigned. */}
                    <div className="container relative z-10 mx-auto max-w-7xl p-6">
                        <Outlet />
                    </div>
                </main>
            </div>

            {/* Floating concurrent server installation center */}
            <FloatingInstallCenter />

            {/* Global restore dialog when clicking 'View Logs' from background tasks OR setup drafts */}
            {(hasViewingTask || isDraftOpen) && (
                <InstallServerDialog onClose={() => {
                    setViewingPath(null);
                    setDraftOpen(false);
                }} />
            )}
        </div>
    );
}
