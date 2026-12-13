import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useMatch, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Copy, Download, FolderOpen, Play, RotateCw, Save, Square } from 'lucide-react';
import { useServerStore } from '../stores/serverStore';
import {
    checkPortConflicts, getClusters, getPlayerCounts, getServerHealth, getServerVisibility, openInExplorer,
    rconSaveWorld, restartServer, stopServer, updateServer,
} from '../utils/tauri';
import { startServerChecked } from '../utils/serverActions';
import { Button, IconButton } from '../ui/Button';
import { StatusDot } from '../ui/StatusDot';
import { cn } from '../utils/helpers';
import ServerConsole from './ServerConsole';
import ServerMods from './ServerMods';
import ServerTasks from './ServerTasks';
import ServerBackups from './ServerBackups';
import ServerConfig from './ServerConfig';
import ServerMap from './ServerMap';
import { AutomationPanel, ServerMoreMenu } from '../components/server/ServerManage';
import StartupProgress from '../components/server/StartupProgress';

const LIVE = new Set(['running', 'online', 'starting', 'restarting', 'updating']);
const POLL = { refetchInterval: 10000 };

// Section links.
const TAB = 'inline-flex h-9 items-center border-b-2 border-transparent px-3 text-ink-dim transition-colors hover:text-ink aria-[current]:border-accent aria-[current]:text-ink';

export default function ServerDetail() {
    const { t } = useTranslation();
    const id = Number(useParams().id);
    const server = useServerStore((s) => s.servers.find((x) => x.id === id));
    const version = useServerStore((s) => s.serverVersions[id]);
    useServerStore((s) => s.latestPublicVersion); // re-render when the outdated check changes
    const { isServerOutdated, setActiveServer, refreshServers } = useServerStore.getState();
    const [busy, setBusy] = useState(false);
    const section = useMatch('/servers/:id/:section')?.params.section;

    const enabled = !!server && !section;
    const { data: health } = useQuery({ queryKey: ['server-health', id], queryFn: () => getServerHealth(id), enabled, ...POLL });
    const { data: visibility } = useQuery({ queryKey: ['server-visibility', id], queryFn: () => getServerVisibility(id), enabled, ...POLL });
    const { data: conflicts } = useQuery({ queryKey: ['port-conflicts', id], queryFn: () => checkPortConflicts(id), enabled });
    const { data: players = {} } = useQuery({ queryKey: ['player-counts'], queryFn: getPlayerCounts, ...POLL });
    const { data: clusters = [] } = useQuery({ queryKey: ['clusters'], queryFn: getClusters });

    // Legacy screens (console, mods, config…) act on the active server.
    useEffect(() => {
        if (server && useServerStore.getState().activeServer?.id !== server.id) setActiveServer(server);
    }, [server, setActiveServer]);

    if (!server) {
        return (
            <div className="shell font-ui text-body text-ink">
                <h1 className="text-2xl font-semibold">{t('serverView.notFound', 'Server not found')}</h1>
                <p className="mt-2 text-ink-dim">
                    <Link to="/" className="text-accent underline">{t('serverView.backToCluster', 'Back to the cluster')}</Link>
                </p>
            </div>
        );
    }

    const live = LIVE.has(server.status);
    const cluster = clusters.find((c) => c.serverIds.includes(server.id));
    const saved = `${server.installPath}/ShooterGame/Saved`;

    const act = async (action: () => Promise<unknown>, done: string) => {
        setBusy(true);
        try {
            await action();
            toast.success(done);
        } catch (err) {
            toast.error(String(err));
        }
        setBusy(false);
        refreshServers();
    };

    const start = async () => {
        setBusy(true);
        try {
            if (await startServerChecked(server.id, t)) toast.success(t('clusterView.started', 'Starting'));
        } catch (err) {
            toast.error(String(err));
        }
        setBusy(false);
        refreshServers();
    };

    const confirmed = (key: string, fallback: string) => window.confirm(t(key, { names: server.name, defaultValue: fallback }));

    const copy = (text: string) => {
        navigator.clipboard.writeText(text);
        toast.success(t('serverView.copied', { text, defaultValue: 'Copied {{text}}' }));
    };

    const open = (path: string) => openInExplorer(path).catch((err) => toast.error(String(err)));

    const reach: Record<string, string> = {
        global: t('serverView.reach.global', 'Visible on the internet'),
        lan: t('serverView.reach.lan', 'Local network only'),
        unavailable: t('serverView.reach.unavailable', 'Not visible'),
    };

    const address = (label: string, ip: string | null | undefined) => (
        <Row label={label}>
            {ip ? (
                <span className="flex items-center gap-1">
                    <span className="font-code tabular-nums">{ip}:{server.ports.gamePort}</span>
                    <IconButton label={t('serverView.copyAddress', { label, defaultValue: 'Copy {{label}}' })} onClick={() => copy(`${ip}:${server.ports.gamePort}`)}>
                        <Copy aria-hidden className="size-3.5" />
                    </IconButton>
                </span>
            ) : '–'}
        </Row>
    );

    const portConflict = (type: string, port: number) => {
        const hit = conflicts?.conflicts.find((c) => c.port_number === port);
        return (
            <Row label={type}>
                <span className="font-code tabular-nums">{port}</span>
                {hit && (
                    <span className={cn('ml-2 text-small', hit.is_running ? 'text-state-err' : 'text-ink-dim')}>
                        {t('serverView.portUsedBy', { name: hit.conflicting_server_name ?? '?', defaultValue: 'also used by {{name}}' })}
                    </span>
                )}
            </Row>
        );
    };

    return (
        <div className="shell font-ui text-body text-ink">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold">{server.name}</h1>
                    <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-small text-ink-dim">
                        <StatusDot status={server.status} showLabel className="text-ink" />
                        <span className="tabular-nums">
                            {t('clusterView.players', 'Players')} <span className="text-ink">{live ? players[server.id] ?? 0 : '–'}</span>/{server.config.maxPlayers}
                        </span>
                        <span className="tabular-nums">
                            {version ?? '…'}
                            {isServerOutdated(server.id) && <span className="ml-2 text-accent">{t('clusterView.outdated', 'Outdated')}</span>}
                        </span>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    {live ? (
                        <Button icon={<Square aria-hidden className="size-4" />} disabled={busy}
                            onClick={() => confirmed('clusterView.confirmStop', 'Stop {{names}}?') && act(() => stopServer(server.id), t('clusterView.stopSent', 'Stopping'))}>
                            {t('clusterView.stop', 'Stop')}
                        </Button>
                    ) : (
                        <Button variant="primary" icon={<Play aria-hidden className="size-4" />} disabled={busy} onClick={start}>
                            {t('clusterView.start', 'Start')}
                        </Button>
                    )}
                    <Button icon={<RotateCw aria-hidden className="size-4" />} disabled={busy || !live}
                        onClick={() => confirmed('clusterView.confirmRestart', 'Restart {{names}}?') && act(() => restartServer(server.id), t('clusterView.restartSent', 'Restarting'))}>
                        {t('clusterView.restart', 'Restart')}
                    </Button>
                    <Button icon={<Download aria-hidden className="size-4" />} disabled={busy}
                        onClick={() => act(() => updateServer(server.id), t('clusterView.updateSent', 'Update started'))}>
                        {t('clusterView.update', 'Update')}
                    </Button>
                    <Button icon={<Save aria-hidden className="size-4" />} disabled={busy || !live}
                        onClick={() => act(async () => {
                            const res = await rconSaveWorld(server.id);
                            if (!res.success) throw res.message;
                        }, t('clusterView.saved', 'World saved'))}>
                        {t('clusterView.saveWorld', 'Save world')}
                    </Button>
                    <ServerMoreMenu server={server} />
                </div>
            </header>

            <StartupProgress server={server} />

            <nav aria-label={t('serverView.sections', 'Server sections')} className="mt-4 flex flex-wrap border-b border-line">
                <NavLink end to={`/servers/${server.id}`} className={TAB}>{t('serverView.tabs.summary', 'Summary')}</NavLink>
                <NavLink to={`/servers/${server.id}/map`} className={TAB}>{t('serverView.tabs.map', 'Map')}</NavLink>
                <NavLink to={`/servers/${server.id}/console`} className={TAB}>{t('serverView.tabs.console', 'Console')}</NavLink>
                <NavLink to={`/servers/${server.id}/mods`} className={TAB}>{t('serverView.tabs.mods', 'Mods')}</NavLink>
                <NavLink to={`/servers/${server.id}/config`} className={TAB}>{t('serverView.tabs.config', 'Config')}</NavLink>
                <NavLink to={`/servers/${server.id}/backups`} className={TAB}>{t('serverView.tabs.backups', 'Backups')}</NavLink>
                <NavLink to={`/servers/${server.id}/tasks`} className={TAB}>{t('serverView.tabs.tasks', 'Tasks')}</NavLink>
            </nav>

            {section === 'map' ? <ServerMap key={server.id} server={server} />
                : section === 'console' ? <ServerConsole key={server.id} server={server} />
                : section === 'mods' ? <ServerMods key={server.id} server={server} />
                : section === 'config' ? <ServerConfig key={server.id} server={server} />
                : section === 'backups' ? <ServerBackups key={server.id} server={server} />
                : section === 'tasks' ? <ServerTasks key={server.id} server={server} /> : (
            <div className="mt-6 grid gap-4 lg:grid-cols-2">
                <Panel title={t('serverView.state', 'State')}>
                    <dl>
                    <Row label={t('serverView.reachability', 'Visibility')}>
                        {visibility?.status === 'uninstalled' ? t('serverView.uninstalled', 'Not installed') : visibility ? reach[visibility.availability] ?? visibility.availability : '…'}
                    </Row>
                    {address(t('serverView.publicAddress', 'Public address'), visibility?.publicIp)}
                    {address(t('serverView.localAddress', 'Local address'), visibility?.localIp)}
                    <Row label="RAM">{live && health?.memoryMb ? `${(health.memoryMb / 1024).toFixed(1)} GB` : '–'}</Row>
                    <Row label={t('serverView.crashes', 'Crashes')}>{health ? health.crashCount : '–'}</Row>
                    </dl>
                </Panel>

                <Panel title={t('serverView.ports', 'Ports')}>
                    <dl>
                    {portConflict(t('serverView.gamePort', 'Game'), server.ports.gamePort)}
                    {portConflict(t('serverView.queryPort', 'Query'), server.ports.queryPort)}
                    {portConflict('RCON', server.ports.rconPort)}
                    </dl>
                    {conflicts && !conflicts.conflicts.length && (
                        <p className="pt-2 text-small text-ink-dim">{t('serverView.noConflicts', 'No other server uses these ports.')}</p>
                    )}
                </Panel>

                <Panel title={t('serverView.game', 'Game')}>
                    <dl>
                    <Row label={t('clusterView.map', 'Map')}>{server.config.mapName}</Row>
                    <Row label={t('serverView.sessionName', 'Session name')}>{server.config.sessionName || '–'}</Row>
                    <Row label={t('serverView.maxPlayers', 'Max players')}><span className="tabular-nums">{server.config.maxPlayers}</span></Row>
                    <Row label={t('clusterView.title', 'Cluster')}>
                        {cluster ? <Link to="/" className="text-accent underline">{cluster.name}</Link> : t('clusterView.noCluster', 'Not in a cluster')}
                    </Row>
                    </dl>
                </Panel>

                <Panel title={t('serverView.folders', 'Folders')}>
                    <p className="truncate font-code text-small text-ink-dim" title={server.installPath}>{server.installPath}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <Button icon={<FolderOpen aria-hidden className="size-4" />} onClick={() => open(server.installPath)}>{t('serverView.folder.install', 'Install')}</Button>
                        <Button icon={<FolderOpen aria-hidden className="size-4" />} onClick={() => open(`${saved}/Config/WindowsServer`)}>{t('serverView.folder.config', 'Config')}</Button>
                        <Button icon={<FolderOpen aria-hidden className="size-4" />} onClick={() => open(`${saved}/Logs`)}>{t('serverView.folder.logs', 'Logs')}</Button>
                        <Button icon={<FolderOpen aria-hidden className="size-4" />} onClick={() => open(`${saved}/SavedArks`)}>{t('serverView.folder.saves', 'Saves')}</Button>
                    </div>
                </Panel>

                <AutomationPanel server={server} />
            </div>
            )}
        </div>
    );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className="rounded-lg border border-line bg-surface p-4">
            <h2 className="mb-2 font-semibold">{title}</h2>
            {children}
        </section>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex min-h-8 items-center justify-between gap-4 border-b border-line py-1 last:border-0">
            <dt className="text-ink-dim">{label}</dt>
            <dd className="min-w-0 text-right">{children}</dd>
        </div>
    );
}
