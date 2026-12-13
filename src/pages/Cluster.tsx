import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { MessagesSquare, Pencil, Play, Plus, RotateCw, Save, Square, Download } from 'lucide-react';
import { useServerStore } from '../stores/serverStore';
import {
    getAllServerHealth, getClusters, getPlayerCounts, getSystemInfo, rconSaveWorld, restartCluster,
    restartServer, startCluster, startServersStaggered, stopCluster, stopServer, updateServer,
} from '../utils/tauri';
import { startServerChecked } from '../utils/serverActions';
import { Button, IconButton } from '../ui/Button';
import { Meter } from '../ui/Meter';
import { StatusDot } from '../ui/StatusDot';
import ClusterForm from '../components/cluster/ClusterForm';
import CrossChatConfigDialog from '../components/cluster/CrossChatConfigDialog';
import type { Cluster as ClusterModel, Server } from '../types';

const LIVE = new Set(['running', 'online', 'starting', 'restarting', 'updating']);
const POLL = { refetchInterval: 10000 };

export default function Cluster() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const servers = useServerStore((s) => s.servers);
    const serverVersions = useServerStore((s) => s.serverVersions);
    useServerStore((s) => s.latestPublicVersion); // re-render when the outdated check changes
    const { isServerOutdated, refreshServers } = useServerStore.getState();

    const { data: clusters = [] } = useQuery({ queryKey: ['clusters'], queryFn: getClusters });
    const { data: system } = useQuery({ queryKey: ['system-info'], queryFn: getSystemInfo, ...POLL });
    const { data: players = {} } = useQuery({ queryKey: ['player-counts'], queryFn: getPlayerCounts, ...POLL });
    const { data: health = [] } = useQuery({ queryKey: ['server-health'], queryFn: getAllServerHealth, ...POLL });

    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState<ClusterModel | 'new' | null>(null);
    const [crossChat, setCrossChat] = useState<ClusterModel | null>(null);

    const nameOf = (id: number) => servers.find((s) => s.id === id)?.name ?? `#${id}`;
    const totalPlayers = Object.values(players).reduce((sum, n) => sum + n, 0);
    const outdated = servers.filter((s) => isServerOutdated(s.id));
    const ids = [...selected].filter((id) => servers.some((s) => s.id === id));

    const groups = clusters.map((cluster) => ({
        cluster,
        servers: servers.filter((s) => cluster.serverIds.includes(s.id)),
    }));
    const unassigned = servers.filter((s) => !clusters.some((c) => c.serverIds.includes(s.id)));

    // Runs one action on several servers and reports every failure by server name.
    const run = async (serverIds: number[], action: (id: number) => Promise<unknown>, done: string) => {
        if (serverIds.length === 0) return;
        setBusy(true);
        const results = await Promise.allSettled(serverIds.map(action));
        const failed = results.flatMap((r, i) => (r.status === 'rejected' ? [`${nameOf(serverIds[i])}: ${String(r.reason)}`] : []));
        if (failed.length) toast.error(failed.join('\n'), { duration: 10000 });
        else toast.success(done);
        setBusy(false);
        refreshServers();
    };

    const runCluster = async (action: () => Promise<unknown>, done: string) => {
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

    const confirmFor = (key: string, fallback: string, names: string) =>
        window.confirm(t(key, { names, defaultValue: fallback }));

    const saveWorld = async (id: number) => {
        const res = await rconSaveWorld(id);
        if (!res.success) throw res.message;
    };

    const toggle = (id: number, on: boolean) =>
        setSelected((prev) => {
            const next = new Set(prev);
            if (on) next.add(id);
            else next.delete(id);
            return next;
        });

    const startOne = async (id: number) => {
        setBusy(true);
        try {
            if (await startServerChecked(id, t)) toast.success(t('clusterView.started', 'Starting'));
        } catch (err) {
            toast.error(String(err));
        }
        setBusy(false);
        refreshServers();
    };

    const selectedNames = ids.map(nameOf).join(', ');

    return (
        <div className="shell font-ui text-body text-ink">
            <header className="flex flex-wrap items-end justify-between gap-6">
                <h1 className="text-2xl font-semibold">{t('clusterView.title', 'Cluster')}</h1>
                <div className="flex flex-wrap gap-6">
                    <Meter label="CPU" ratio={(system?.cpuUsage ?? 0) / 100} value={system ? `${system.cpuUsage.toFixed(0)} %` : '…'} />
                    <Meter label="RAM" ratio={system ? system.ramUsage / system.ramTotal : 0} value={system ? `${system.ramUsage.toFixed(1)} / ${system.ramTotal.toFixed(0)} GB` : '…'} />
                    <Meter label={t('clusterView.disk', 'Disk')} ratio={system ? system.diskUsage / system.diskTotal : 0} value={system ? `${system.diskUsage.toFixed(0)} / ${system.diskTotal.toFixed(0)} GB` : '…'} />
                    <div className="text-small">
                        <div className="text-ink-dim">{t('clusterView.players', 'Players')}</div>
                        <div className="text-xl tabular-nums">{totalPlayers}</div>
                    </div>
                </div>
            </header>

            <div role="toolbar" aria-label={t('clusterView.bulkActions', 'Actions for the selected servers')} className="sticky top-0 z-10 -mx-6 mt-6 flex flex-wrap items-center gap-2 border-y border-line bg-canvas px-6 py-2">
                <span className="mr-2 text-small text-ink-dim tabular-nums">
                    {t('clusterView.selected', { count: ids.length, defaultValue: '{{count}} selected' })}
                </span>
                <Button icon={<Play aria-hidden className="size-4" />} disabled={busy || !ids.length}
                    onClick={() => runCluster(() => startServersStaggered(ids), t('clusterView.startSent', 'Starting, 15 s apart'))}>
                    {t('clusterView.start', 'Start')}
                </Button>
                <Button icon={<Square aria-hidden className="size-4" />} disabled={busy || !ids.length}
                    onClick={() => confirmFor('clusterView.confirmStop', 'Stop {{names}}?', selectedNames) && run(ids, stopServer, t('clusterView.stopSent', 'Stopping'))}>
                    {t('clusterView.stop', 'Stop')}
                </Button>
                <Button icon={<RotateCw aria-hidden className="size-4" />} disabled={busy || !ids.length}
                    onClick={() => confirmFor('clusterView.confirmRestart', 'Restart {{names}}?', selectedNames) && run(ids, (id) => restartServer(id), t('clusterView.restartSent', 'Restarting'))}>
                    {t('clusterView.restart', 'Restart')}
                </Button>
                <Button icon={<Download aria-hidden className="size-4" />} disabled={busy || !ids.length}
                    onClick={() => run(ids, updateServer, t('clusterView.updateSent', 'Update started'))}>
                    {t('clusterView.update', 'Update')}
                </Button>
                <Button icon={<Save aria-hidden className="size-4" />} disabled={busy || !ids.length}
                    onClick={() => run(ids, saveWorld, t('clusterView.saved', 'World saved'))}>
                    {t('clusterView.saveWorld', 'Save world')}
                </Button>
                <div className="ml-auto flex gap-2">
                    {outdated.length > 0 && (
                        <Button variant="primary" disabled={busy}
                            onClick={() => run(outdated.map((s) => s.id), updateServer, t('clusterView.updateSent', 'Update started'))}>
                            {t('clusterView.updateOutdated', { count: outdated.length, defaultValue: 'Update outdated ({{count}})' })}
                        </Button>
                    )}
                    <Button variant="ghost" icon={<Plus aria-hidden className="size-4" />} onClick={() => setEditing('new')}>
                        {t('clusterView.newCluster', 'New cluster')}
                    </Button>
                </div>
            </div>

            {editing && (
                <ClusterForm
                    cluster={editing === 'new' ? null : editing}
                    clusters={clusters}
                    servers={servers}
                    onDone={() => {
                        setEditing(null);
                        queryClient.invalidateQueries({ queryKey: ['clusters'] });
                    }}
                />
            )}

            {groups.map(({ cluster, servers: members }) => (
                <section key={cluster.id} aria-labelledby={`cluster-${cluster.id}`} className="mt-6 rounded-lg border border-line bg-surface">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-4 py-3">
                        <h2 id={`cluster-${cluster.id}`} className="text-lg font-semibold">{cluster.name}</h2>
                        <dl className="flex flex-wrap gap-x-6 text-small">
                            <div className="flex gap-2"><dt className="text-ink-dim">ID</dt><dd className="font-code">{cluster.clusterIdString || cluster.name}</dd></div>
                            <div className="flex min-w-0 gap-2"><dt className="text-ink-dim">{t('clusterView.folder', 'Folder')}</dt><dd className="truncate font-code" title={cluster.clusterPath}>{cluster.clusterPath}</dd></div>
                        </dl>
                        <div className="ml-auto flex gap-1">
                            <Button disabled={busy || !members.length} icon={<Play aria-hidden className="size-4" />}
                                onClick={() => runCluster(() => startCluster(cluster.id), t('clusterView.startSent', 'Starting, 15 s apart'))}>
                                {t('clusterView.startCluster', 'Start cluster')}
                            </Button>
                            <IconButton label={t('clusterView.stopCluster', 'Stop cluster')} disabled={busy || !members.length}
                                onClick={() => confirmFor('clusterView.confirmStop', 'Stop {{names}}?', cluster.name) && runCluster(() => stopCluster(cluster.id), t('clusterView.stopSent', 'Stopping'))}>
                                <Square aria-hidden className="size-4" />
                            </IconButton>
                            <IconButton label={t('clusterView.restartCluster', 'Restart cluster')} disabled={busy || !members.length}
                                onClick={() => confirmFor('clusterView.confirmRestart', 'Restart {{names}}?', cluster.name) && runCluster(() => restartCluster(cluster.id), t('clusterView.restartSent', 'Restarting'))}>
                                <RotateCw aria-hidden className="size-4" />
                            </IconButton>
                            <IconButton label={t('clusterView.crossChat', 'Chat between servers')} onClick={() => setCrossChat(cluster)}>
                                <MessagesSquare aria-hidden className="size-4" />
                            </IconButton>
                            <IconButton label={t('clusterView.edit', 'Edit cluster')} onClick={() => setEditing(cluster)}>
                                <Pencil aria-hidden className="size-4" />
                            </IconButton>
                        </div>
                    </div>
                    {serverTable(members)}
                </section>
            ))}

            {unassigned.length > 0 && (
                <section aria-labelledby="cluster-none" className="mt-6 rounded-lg border border-line bg-surface">
                    <h2 id="cluster-none" className="border-b border-line px-4 py-3 text-lg font-semibold">
                        {t('clusterView.noCluster', 'Not in a cluster')}
                    </h2>
                    {serverTable(unassigned)}
                </section>
            )}

            {crossChat && (
                <CrossChatConfigDialog isOpen cluster={crossChat} onClose={() => setCrossChat(null)} onSaved={() => setCrossChat(null)} />
            )}
        </div>
    );

    // A render function, not a component: a nested component would remount on every render.
    function serverTable(rows: Server[]) {
        if (!rows.length) {
            return <p className="px-4 py-3 text-small text-ink-dim">{t('clusterView.empty', 'No servers yet. Edit the cluster to add some.')}</p>;
        }
        const allOn = rows.every((s) => selected.has(s.id));
        return (
            <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] table-fixed text-left">
                {/* Fixed widths keep the columns aligned across the cluster tables. */}
                <colgroup>
                    <col className="w-10" /><col /><col className="w-36" /><col className="w-20" /><col className="w-40" /><col className="w-20" /><col className="w-16" /><col className="w-12" />
                </colgroup>
                <thead className="text-small text-ink-dim">
                    <tr className="border-b border-line">
                        <th className="py-2 pl-4 font-normal">
                            <input type="checkbox" checked={allOn} aria-label={t('clusterView.selectAll', 'Select all')}
                                onChange={(e) => rows.forEach((s) => toggle(s.id, e.target.checked))} />
                        </th>
                        <th className="py-2 font-normal">{t('clusterView.server', 'Server')}</th>
                        <th className="py-2 font-normal">{t('clusterView.map', 'Map')}</th>
                        <th className="py-2 text-right font-normal">{t('clusterView.players', 'Players')}</th>
                        <th className="py-2 pl-6 font-normal">{t('clusterView.version', 'Version')}</th>
                        <th className="py-2 text-right font-normal">RAM</th>
                        <th className="py-2 pr-4 text-right font-normal">{t('clusterView.port', 'Port')}</th>
                        <th className="pr-2"><span className="sr-only">{t('clusterView.quickAction', 'Start or stop')}</span></th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((server) => {
                        const live = LIVE.has(server.status);
                        const mem = health.find((h) => h.serverId === server.id)?.memoryMb;
                        return (
                            <tr key={server.id} className="border-b border-line last:border-0 hover:bg-raised/50">
                                <td className="py-1.5 pl-4">
                                    <input type="checkbox" checked={selected.has(server.id)} aria-label={server.name}
                                        onChange={(e) => toggle(server.id, e.target.checked)} />
                                </td>
                                <td className="py-1.5">
                                    <Link to={`/servers/${server.id}`} className="flex items-center gap-2.5 rounded hover:underline">
                                        <StatusDot status={server.status} />
                                        {server.name}
                                    </Link>
                                </td>
                                <td className="truncate py-1.5 text-ink-dim">{server.config.mapName}</td>
                                <td className="py-1.5 text-right tabular-nums">
                                    {live ? players[server.id] ?? 0 : '–'}<span className="text-ink-dim">/{server.config.maxPlayers}</span>
                                </td>
                                <td className="truncate py-1.5 pl-6 tabular-nums">
                                    <span className="text-ink-dim">{serverVersions[server.id] ?? '…'}</span>
                                    {isServerOutdated(server.id) && <span className="ml-2 text-accent">{t('clusterView.outdated', 'Outdated')}</span>}
                                </td>
                                <td className="py-1.5 text-right tabular-nums">{live && mem ? `${(mem / 1024).toFixed(1)} GB` : '–'}</td>
                                <td className="py-1.5 pr-4 text-right font-code tabular-nums text-ink-dim">{server.ports.gamePort}</td>
                                <td className="py-1 pr-2 text-right">
                                    {live ? (
                                        <IconButton label={t('clusterView.stopOne', { name: server.name, defaultValue: 'Stop {{name}}' })} disabled={busy}
                                            onClick={() => confirmFor('clusterView.confirmStop', 'Stop {{names}}?', server.name) && run([server.id], stopServer, t('clusterView.stopSent', 'Stopping'))}>
                                            <Square aria-hidden className="size-4" />
                                        </IconButton>
                                    ) : (
                                        <IconButton label={t('clusterView.startOne', { name: server.name, defaultValue: 'Start {{name}}' })} disabled={busy}
                                            onClick={() => startOne(server.id)}>
                                            <Play aria-hidden className="size-4" />
                                        </IconButton>
                                    )}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            </div>
        );
    }
}
