import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import {
    addServerToCluster, createCluster, deleteCluster, removeServerFromCluster, selectFolder, updateCluster,
} from '../../utils/tauri';
import { Button } from '../../ui/Button';
import { StatusDot } from '../../ui/StatusDot';
import type { Cluster, Server } from '../../types';

const FIELD = 'h-8 w-full rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';

interface Props {
    /** null creates a new cluster. */
    cluster: Cluster | null;
    clusters: Cluster[];
    servers: Server[];
    onDone: () => void;
}

/** Create or edit a cluster in one form: name, cluster ID, folder and member servers. */
export default function ClusterForm({ cluster, clusters, servers, onDone }: Props) {
    const { t } = useTranslation();
    const id = useId();
    const [name, setName] = useState(cluster?.name ?? '');
    const [idString, setIdString] = useState(cluster?.clusterIdString ?? '');
    const [path, setPath] = useState(cluster?.clusterPath ?? '');
    const [members, setMembers] = useState<Set<number>>(new Set(cluster?.serverIds ?? []));
    const [moveData, setMoveData] = useState(true);
    const [saving, setSaving] = useState(false);

    const pathChanged = !!cluster && path.trim() !== '' && path.trim().replace(/\\/g, '/') !== cluster.clusterPath;
    const otherClusterOf = (serverId: number) =>
        clusters.find((c) => c.id !== cluster?.id && c.serverIds.includes(serverId));

    const toggle = (serverId: number, on: boolean) =>
        setMembers((prev) => {
            const next = new Set(prev);
            if (on) next.add(serverId);
            else next.delete(serverId);
            return next;
        });

    const browse = async () => {
        const folder = await selectFolder(t('clusterView.form.pickFolder', 'Choose the cluster folder'));
        if (folder) setPath(folder);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            if (!cluster) {
                await createCluster(name, [...members], path, idString);
            } else {
                await updateCluster(cluster.id, name, path, idString, pathChanged && moveData);
                for (const serverId of members) {
                    if (!cluster.serverIds.includes(serverId)) await addServerToCluster(cluster.id, serverId);
                }
                for (const serverId of cluster.serverIds) {
                    if (!members.has(serverId)) await removeServerFromCluster(cluster.id, serverId);
                }
            }
            // A server belongs to one cluster. Detach it from its old one only after it joined this one,
            // so a failed save leaves it where it was (the backend keeps its new cluster_id).
            for (const serverId of members) {
                const other = otherClusterOf(serverId);
                if (other) await removeServerFromCluster(other.id, serverId);
            }
            toast.success(t('clusterView.form.saved', 'Cluster saved. Restart its servers to apply the changes.'), { duration: 8000 });
            onDone();
        } catch (err) {
            toast.error(String(err));
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        if (!cluster) return;
        const ok = window.confirm(t('clusterView.form.confirmDelete', {
            name: cluster.name,
            defaultValue: 'Delete the cluster "{{name}}"? Its servers, saves and cluster folder stay as they are.',
        }));
        if (!ok) return;
        try {
            await deleteCluster(cluster.id);
            onDone();
        } catch (err) {
            toast.error(String(err));
        }
    };

    return (
        <form onSubmit={submit} aria-labelledby={`${id}-title`} className="mt-6 scroll-mt-32 rounded-lg border border-line-strong bg-surface p-4">
            <h2 id={`${id}-title`} className="text-lg font-semibold">
                {cluster ? t('clusterView.form.editTitle', { name: cluster.name, defaultValue: 'Edit {{name}}' }) : t('clusterView.newCluster', 'New cluster')}
            </h2>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                    <label htmlFor={`${id}-name`} className="text-small text-ink-dim">{t('clusterView.form.name', 'Name')}</label>
                    <input id={`${id}-name`} className={FIELD} required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                    <label htmlFor={`${id}-cid`} className="text-small text-ink-dim">{t('clusterView.form.clusterId', 'Cluster ID')}</label>
                    <input id={`${id}-cid`} className={`${FIELD} font-code`} value={idString} placeholder={name.trim().replace(/ /g, '_')}
                        aria-describedby={`${id}-cid-hint`} onChange={(e) => setIdString(e.target.value)} />
                    <p id={`${id}-cid-hint`} className="mt-1 text-tiny text-ink-dim">
                        {t('clusterView.form.clusterIdHint', 'Servers with the same ID share characters, dinos and items. Use the same ID on every PC of the cluster. Empty uses the name.')}
                    </p>
                </div>
                <div className="md:col-span-2">
                    <label htmlFor={`${id}-path`} className="text-small text-ink-dim">{t('clusterView.folder', 'Folder')}</label>
                    <div className="flex gap-2">
                        <input id={`${id}-path`} className={`${FIELD} font-code`} value={path} aria-describedby={`${id}-path-hint`}
                            placeholder={t('clusterView.form.defaultFolder', 'Default folder')} onChange={(e) => setPath(e.target.value)} />
                        <Button onClick={browse}>{t('clusterView.form.browse', 'Browse')}</Button>
                    </div>
                    <p id={`${id}-path-hint`} className="mt-1 text-tiny text-ink-dim">
                        {t('clusterView.form.folderHint', 'Where the uploaded characters and items are stored. Every server of the cluster points here.')}
                    </p>
                    {pathChanged && (
                        <label className="mt-2 flex items-center gap-2 text-small">
                            <input type="checkbox" checked={moveData} onChange={(e) => setMoveData(e.target.checked)} />
                            {t('clusterView.form.moveData', 'Move the current cluster data to the new folder')}
                        </label>
                    )}
                </div>
            </div>

            <fieldset className="mt-4">
                <legend className="text-small text-ink-dim">{t('clusterView.form.servers', 'Servers')}</legend>
                <ul className="mt-1 grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                    {servers.map((server) => {
                        const other = otherClusterOf(server.id);
                        return (
                            <li key={server.id}>
                                <label className="flex h-8 items-center gap-2.5">
                                    <input type="checkbox" checked={members.has(server.id)} onChange={(e) => toggle(server.id, e.target.checked)} />
                                    <StatusDot status={server.status} />
                                    <span className="truncate">{server.name}</span>
                                    {other && (
                                        <span className="text-small text-ink-dim">
                                            {members.has(server.id)
                                                ? t('clusterView.form.movesFrom', { name: other.name, defaultValue: 'leaves {{name}}' })
                                                : t('clusterView.form.inCluster', { name: other.name, defaultValue: 'in {{name}}' })}
                                        </span>
                                    )}
                                </label>
                            </li>
                        );
                    })}
                </ul>
            </fieldset>

            <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button type="submit" variant="primary" loading={saving}>{t('clusterView.form.save', 'Save cluster')}</Button>
                <Button variant="ghost" onClick={onDone} disabled={saving}>{t('clusterView.form.cancel', 'Cancel')}</Button>
                <span className="text-small text-ink-dim">{t('clusterView.form.restartHint', 'Changes apply when the servers restart.')}</span>
                {cluster && (
                    <Button variant="danger" className="ml-auto" onClick={remove} disabled={saving}>
                        {t('clusterView.form.delete', 'Delete cluster')}
                    </Button>
                )}
            </div>
        </form>
    );
}
