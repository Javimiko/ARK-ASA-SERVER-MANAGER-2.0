import { useEffect, useState } from 'react';
import { useIdleAnimations } from '../../hooks/useIdleAnimations';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import TitleBar from './TitleBar';
import { optimizeMemory } from '../../utils/tauri';
import FloatingInstallCenter from '../server/FloatingInstallCenter';
import InstallServerDialog from '../server/InstallServerDialog';
import { useInstallStore } from '../../stores/installStore';
import { useServerStore } from '../../stores/serverStore';
import { cn } from '../../utils/helpers';

export default function AppLayout() {
    useIdleAnimations();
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
        <div className={cn("flex flex-col h-screen overflow-hidden bg-[var(--bg-primary)] text-[var(--text-primary)] transition-colors duration-300 theme-asa")}>
            <TitleBar />
            <div className="flex flex-1 overflow-hidden">
                <Sidebar />
                <main className="flex-1 flex flex-col overflow-hidden bg-[var(--bg-primary)] relative transition-colors duration-300">
                    <TopBar />
                    <div className="flex-1 overflow-y-auto relative theme-scrollbar">
                        <div className="container mx-auto p-6 max-w-7xl relative z-10">
                            <Outlet />
                        </div>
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
