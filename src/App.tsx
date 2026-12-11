import { Suspense, lazy, useEffect } from 'react';
import { createBrowserRouter, createRoutesFromElements, Route, RouterProvider, Navigate } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import UpdateChecker from './components/UpdateChecker';
import DonationAlert from './components/ui/DonationAlert';
import { Loader2 } from 'lucide-react';
import { checkIsAdmin, getSetting } from './utils/tauri';
import { toast } from 'react-hot-toast';
import ErrorBoundary from './components/ErrorBoundary';
import i18n from './i18n'; // Initialize i18n
import { initializeInstallListeners } from './stores/installStore';
import { useThemeStore } from './stores/themeStore';


// Lazy load pages for performance optimization
const Cluster = lazy(() => import('./pages/Cluster'));
const ServerDetail = lazy(() => import('./pages/ServerDetail'));
const ServerManager = lazy(() => import('./pages/ServerManager'));
const ModManager = lazy(() => import('./pages/ModManager'));
const Mods = lazy(() => import('./pages/Mods'));
const Tasks = lazy(() => import('./pages/Tasks'));
const ConfigEditor = lazy(() => import('./pages/ConfigEditor'));
const BackupsOverview = lazy(() => import('./pages/BackupsOverview'));
const NewServer = lazy(() => import('./pages/NewServer'));
const ImportServer = lazy(() => import('./pages/ImportServer'));
const RconConsole = lazy(() => import('./pages/RconConsole'));
const Scheduler = lazy(() => import('./pages/Scheduler'));
const Settings = lazy(() => import('./pages/Settings'));
const AdvancedPage = lazy(() => import('./pages/tools/AdvancedPage'));
const PluginManager = lazy(() => import('./pages/PluginManager'));
const ChatTranslator = lazy(() => import('./pages/tools/ChatTranslator'));
const FileManager = lazy(() => import('./pages/FileManager'));
const TribeLogViewer = lazy(() => import('./pages/tools/TribeLogViewer'));
const UPnPPanel = lazy(() => import('./pages/tools/UPnPPanel'));
const ServerOrganization = lazy(() => import('./pages/tools/ServerOrganization'));
const Hardware = lazy(() => import('./pages/Hardware'));


// Loading component for Suspense
const PageLoader = () => (
    <div className="flex items-center justify-center h-full w-full min-h-[400px]">
        <Loader2 className="w-8 h-8 text-sky-500 animate-spin" />
    </div>
);


/**
 * Root route element: wraps the persistent app shell (`AppLayout`) in an error
 * boundary and a Suspense boundary so lazily-loaded pages show the loader while
 * their chunks download.
 */
const RootLayout = () => (
    <ErrorBoundary>
        <Suspense fallback={<PageLoader />}>
            <AppLayout />
        </Suspense>
    </ErrorBoundary>
);

/**
 * Application data router. A data router (`createBrowserRouter`) is required for
 * `useBlocker`, which the Settings page uses to guard against navigating away
 * with unsaved changes. Holds the full route tree under `RootLayout`.
 */
const router = createBrowserRouter(
    createRoutesFromElements(
        <Route path="/" element={<RootLayout />}>
            <Route index element={<Cluster />} />
            <Route path="dashboard" element={<Navigate to="/" replace />} />
            <Route path="servers" element={<ServerManager />} />
            <Route path="servers/new" element={<NewServer />} />
            <Route path="servers/import" element={<ImportServer />} />
            <Route path="servers/:id" element={<ServerDetail />} />
            <Route path="servers/:id/console" element={<ServerDetail />} />
            <Route path="servers/:id/mods" element={<ServerDetail />} />
            <Route path="servers/:id/tasks" element={<ServerDetail />} />
            <Route path="servers/:id/backups" element={<ServerDetail />} />
            <Route path="servers/:id/config" element={<ServerDetail />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="mods" element={<Mods />} />
            <Route path="tools/mod-manager" element={<ModManager />} />
            <Route path="config" element={<ConfigEditor />} />
            <Route path="clusters" element={<Navigate to="/" replace />} />
            <Route path="backups" element={<BackupsOverview />} />
            <Route path="rcon" element={<RconConsole />} />
            <Route path="scheduler" element={<Scheduler />} />
            <Route path="logs" element={<Navigate to="/" replace />} />
            <Route path="tools/advanced" element={<AdvancedPage />} />
            <Route path="tools/plugins" element={<PluginManager />} />
            <Route path="tools/chat-translator" element={<ChatTranslator />} />
            <Route path="tools/files" element={<FileManager />} />
            <Route path="tools/tribe-logs" element={<TribeLogViewer />} />
            <Route path="tools/upnp" element={<UPnPPanel />} />
            <Route path="tools/organization" element={<ServerOrganization />} />
            <Route path="hardware" element={<Hardware />} />
            <Route path="settings" element={<Settings />} />
        </Route>
    )
);

function App() {
    // Check admin status on mount - just for warning, not blocking
    useEffect(() => {
        // Initialize global theme
        useThemeStore.getState().initTheme();

        // Initialize persisted application language
        getSetting('app_language').then(savedLang => {
            if (savedLang && savedLang !== i18n.language) {
                i18n.changeLanguage(savedLang);
            }
        }).catch(() => { });

        // Initialize global Tauri installation event listeners
        initializeInstallListeners();

        checkIsAdmin()
            .then(isAdmin => {
                if (!isAdmin) {
                    console.warn('[App] Running without Administrator privileges. Some features may not work.');
                    // Show a toast warning instead of blocking
                    setTimeout(() => {
                        toast('Running without Admin privileges. Some features may be limited.', {
                            icon: '⚠️',
                            duration: 6000,
                        });
                    }, 4000);
                }
            })
            .catch(err => {
                console.warn('[App] Could not check admin status:', err);
            });
    }, []);

    return (
        <>
            <RouterProvider router={router} />
            <UpdateChecker />
            <DonationAlert />
        </>
    );
}

export default App;
