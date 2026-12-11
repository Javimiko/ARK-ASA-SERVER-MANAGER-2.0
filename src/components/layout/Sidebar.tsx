import { useState, type ComponentType } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import {
    Archive, CalendarClock, ChevronDown, Copy, LayoutGrid, Plus, Puzzle, Settings, Wrench,
} from 'lucide-react';
import { useServerStore } from '../../stores/serverStore';
import { useInstallStore } from '../../stores/installStore';
import { usePublicIP } from '../../hooks/usePublicIP';
import { StatusDot } from '../../ui/StatusDot';
import { IconButton } from '../../ui/Button';
import { cn } from '../../utils/helpers';
import type { Server } from '../../types';

type Icon = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

// Row look shared by links and buttons. NavLink sets aria-current="page" on the active route.
const ROW = 'flex h-8 w-full items-center gap-2.5 rounded px-2 text-left text-ink-dim transition-colors hover:bg-raised hover:text-ink';
const ROW_ACTIVE = 'aria-[current]:bg-raised aria-[current]:text-ink aria-[current]:shadow-[inset_2px_0_0_var(--c-accent)]';

function NavItem({ to, icon: Icon, label }: { to: string; icon?: Icon; label: string }) {
    return (
        <li>
            <NavLink to={to} className={cn(ROW, ROW_ACTIVE)}>
                {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
                <span className="truncate">{label}</span>
            </NavLink>
        </li>
    );
}

export default function Sidebar() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const servers = useServerStore((s) => s.servers);
    const activeServer = useServerStore((s) => s.activeServer);
    const setActiveServer = useServerStore((s) => s.setActiveServer);
    const setDraftOpen = useInstallStore((s) => s.setDraftOpen);
    const { data: publicIp } = usePublicIP();
    const [toolsOpen, setToolsOpen] = useState(false);

    // ponytail: until the per-server page exists (phase 3), picking a server makes it the
    // active one for the legacy pages and opens the server list.
    const openServer = (server: Server) => {
        setActiveServer(server);
        navigate('/servers');
    };

    const copyIp = () => {
        if (!publicIp) return;
        navigator.clipboard.writeText(publicIp);
        toast.success(t('shell.ipCopied', 'Public IP copied'));
    };

    // Legacy screens that have no place in the new navigation yet.
    const tools: { to: string; label: string }[] = [
        { to: '/servers', label: t('sidebar.serverManager', 'Server Manager') },
        { to: '/config', label: t('sidebar.configEditor', 'Config Editor') },
        { to: '/rcon', label: t('sidebar.rconConsole', 'RCON Console') },
        { to: '/logs', label: t('sidebar.logsConsole', 'Logs Console') },
        { to: '/clusters', label: t('sidebar.clusterManager', 'Cluster Manager') },
        { to: '/tools/advanced', label: t('sidebar.advanced', 'Boot Launch Parameter') },
        { to: '/hardware', label: t('sidebar.hardware', 'Hardware Allocation') },
        { to: '/tools/plugins', label: t('sidebar.plugins', 'Plugins') },
        { to: '/tools/files', label: t('sidebar.fileManager', 'File Manager') },
        { to: '/tools/tribe-logs', label: t('sidebar.tribeLogs', 'Tribe Logs') },
        { to: '/tools/organization', label: t('sidebar.serverOrganization', 'Server Organization') },
        { to: '/tools/chat-translator', label: t('sidebar.chatTranslator', 'Chat Translator') },
        { to: '/tools/upnp', label: t('sidebar.upnp', 'UPnP Ports') },
    ];

    return (
        <aside className="shell flex w-60 shrink-0 flex-col border-r border-line bg-canvas font-ui text-body text-ink">
            <nav aria-label={t('shell.nav.label', 'Main')} className="flex-1 overflow-y-auto p-2">
                <ul className="space-y-0.5">
                    <NavItem to="/dashboard" icon={LayoutGrid} label={t('shell.nav.cluster', 'Cluster')} />
                    <NavItem to="/mods" icon={Puzzle} label={t('sidebar.modManager', 'Mods')} />
                    <NavItem to="/scheduler" icon={CalendarClock} label={t('shell.nav.tasks', 'Tasks')} />
                    <NavItem to="/backups" icon={Archive} label={t('shell.nav.backups', 'Backups')} />
                </ul>

                <div className="mt-5 flex items-center justify-between pl-2">
                    <h2 className="text-small font-semibold text-ink-dim">{t('shell.servers', 'Servers')}</h2>
                    <IconButton label={t('shell.newServer', 'New server')} onClick={() => setDraftOpen(true)}>
                        <Plus aria-hidden className="size-4" />
                    </IconButton>
                </div>
                {servers.length === 0 ? (
                    <p className="px-2 py-1 text-small text-ink-dim">{t('shell.noServers', 'No servers yet. Create one with +.')}</p>
                ) : (
                    <ul className="space-y-0.5">
                        {servers.map((server) => (
                            <li key={server.id}>
                                <button
                                    type="button"
                                    onClick={() => openServer(server)}
                                    aria-current={activeServer?.id === server.id ? 'true' : undefined}
                                    className={cn(ROW, ROW_ACTIVE)}
                                >
                                    <StatusDot status={server.status} />
                                    <span className="truncate">{server.name}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}

                <button
                    type="button"
                    aria-expanded={toolsOpen}
                    aria-controls="shell-tools"
                    onClick={() => setToolsOpen((open) => !open)}
                    className={cn(ROW, 'mt-5')}
                >
                    <Wrench aria-hidden className="size-4 shrink-0" />
                    <span className="flex-1">{t('shell.moreTools', 'More tools')}</span>
                    <ChevronDown aria-hidden className={cn('size-4 transition-transform', toolsOpen && 'rotate-180')} />
                </button>
                <ul id="shell-tools" hidden={!toolsOpen} className="space-y-0.5 pl-6">
                    {tools.map((tool) => <NavItem key={tool.to} to={tool.to} label={tool.label} />)}
                </ul>
            </nav>

            <div className="space-y-1 border-t border-line p-2">
                <ul>
                    <NavItem to="/settings" icon={Settings} label={t('sidebar.settings', 'Settings')} />
                </ul>
                <div className="flex items-center justify-between pl-2 text-small text-ink-dim">
                    <span>
                        {t('shell.publicIp', 'Public IP')}{' '}
                        <span className="font-code tabular-nums text-ink">{publicIp ?? '…'}</span>
                    </span>
                    <IconButton label={t('shell.copyIp', 'Copy public IP')} onClick={copyIp} disabled={!publicIp}>
                        <Copy aria-hidden className="size-4" />
                    </IconButton>
                </div>
            </div>
        </aside>
    );
}
