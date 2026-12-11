import { useEffect, useState } from 'react';
import { useIdleAnimations } from '../../hooks/useIdleAnimations';
import { useServerSync } from '../../hooks/useServerSync';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import TitleBar from './TitleBar';
import { optimizeMemory } from '../../utils/tauri';
import FloatingInstallCenter from '../server/FloatingInstallCenter';
import { useInstallStore } from '../../stores/installStore';
import { useServerStore } from '../../stores/serverStore';

export default function AppLayout() {
    useIdleAnimations();
    useServerSync();
    const location = useLocation();
    const navigate = useNavigate();
    const { currentlyViewingPath, setViewingPath, isDraftOpen, setDraftOpen } = useInstallStore();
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
            const isAllowed = path === '/servers' || path === '/servers/new' || path === '/servers/import' || path === '/settings';
            if (!isAllowed) {
                navigate('/servers/new', { replace: true });
            }
        }
    }, [serversLoaded, hasInstalledServers, location.pathname, navigate]);

    // Older screens and the corner install center still ask the store to open the install dialog;
    // the new server page replaces it.
    useEffect(() => {
        if (isDraftOpen) {
            setDraftOpen(false);
            navigate('/servers/new');
        } else if (currentlyViewingPath) {
            setViewingPath(null);
            navigate(`/servers/new?path=${encodeURIComponent(currentlyViewingPath)}`);
        }
    }, [isDraftOpen, currentlyViewingPath, setDraftOpen, setViewingPath, navigate]);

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
        </div>
    );
}
