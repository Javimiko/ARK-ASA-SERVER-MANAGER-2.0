import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import { FolderOpen } from 'lucide-react';
import { useServerStore } from '../stores/serverStore';
import { importServer, previewImportSettings, selectFolder, type ImportPreview } from '../utils/tauri';
import { normalizePath } from '../utils/helpers';
import { serversUsingPorts } from '../utils/portAllocator';
import { Button } from '../ui/Button';

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';

// Add a server that is already installed: pick its folder, check what was detected, import.
export default function ImportServer() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const servers = useServerStore((s) => s.servers);
    const [path, setPath] = useState('');
    const [name, setName] = useState('');
    const [preview, setPreview] = useState<ImportPreview | null>(null);
    const [error, setError] = useState('');
    const [reading, setReading] = useState(false);
    const [importing, setImporting] = useState(false);

    // Read the folder shortly after the path stops changing.
    useEffect(() => {
        if (!path.trim()) return;
        let cancelled = false;
        const timer = setTimeout(async () => {
            setReading(true);
            try {
                const p = await previewImportSettings(path.trim(), 'ASA');
                if (cancelled) return;
                setPreview(p);
                setName((n) => n || p.sessionName?.trim() || '');
            } catch (err) {
                if (!cancelled) setError(String(err));
            }
            if (!cancelled) setReading(false);
        }, 400);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [path]);

    const changePath = (value: string) => {
        setPath(value);
        setPreview(null);
        setError('');
    };

    const taken = servers.find((s) => normalizePath(s.installPath) === normalizePath(path));
    const sharing = preview ? serversUsingPorts(preview, servers) : [];
    const mods = preview?.activeMods ? preview.activeMods.split(',').filter((m) => m.trim()).length : 0;
    const blocked = !preview || !!taken || !!preview.isGameClientInstall || !name.trim();

    const pick = async () => {
        const folder = await selectFolder(t('importView.pick', 'Choose the server folder'));
        if (folder) changePath(folder);
    };

    const run = async () => {
        setImporting(true);
        try {
            const server = await importServer(path.trim(), name.trim());
            await useServerStore.getState().refreshServers();
            toast.success(t('importView.done', { name: server.name, defaultValue: '{{name}} imported' }));
            navigate(`/servers/${server.id}`);
        } catch (err) {
            setError(String(err));
        }
        setImporting(false);
    };

    return (
        <div className="shell max-w-3xl font-ui text-body text-ink">
            <h1 className="text-2xl font-semibold">{t('importView.title', 'Import a server')}</h1>
            <p className="mt-1 text-ink-dim">
                {t('importView.intro', 'Adds a server that is already installed. Nothing in its folder is moved or changed.')}{' '}
                <Link to="/servers/new" className="text-accent underline">{t('importView.installInstead', 'Install a new one instead')}</Link>
            </p>

            <section className="mt-6 space-y-3 rounded-lg border border-line bg-surface p-4">
                <div className="flex flex-col gap-1">
                    {t('importView.folder', 'Server folder')}
                    <div className="flex flex-wrap gap-2">
                        <input className={`${FIELD} min-w-0 flex-1`} value={path} placeholder="C:\ARKServers\MiServidor" aria-label={t('importView.folder', 'Server folder')}
                            onChange={(e) => changePath(e.target.value)} />
                        <Button icon={<FolderOpen aria-hidden className="size-4" />} onClick={pick}>{t('importView.choose', 'Choose…')}</Button>
                    </div>
                    <span className="text-tiny text-ink-dim">{t('importView.folderHint', 'The folder that contains ShooterGame.')}</span>
                </div>

                <div role="status" className="text-small">
                    {reading && <span className="text-ink-dim">{t('importView.reading', 'Reading the folder…')}</span>}
                    {taken && <span className="text-state-err">{t('importView.taken', { name: taken.name, defaultValue: '{{name}} already uses this folder.' })}</span>}
                    {preview?.isGameClientInstall && <span className="text-state-err">{preview.clientInstallMessage || t('importView.client', 'This is the game, not a dedicated server.')}</span>}
                    {error && <span className="text-state-err">{error}</span>}
                </div>

                {preview && (
                    <>
                        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
                            <dt className="text-ink-dim">{t('importView.map', 'Map')}</dt><dd>{preview.mapName || '—'}</dd>
                            <dt className="text-ink-dim">{t('importView.players', 'Max players')}</dt><dd>{preview.maxPlayers}</dd>
                            <dt className="text-ink-dim">{t('importView.ports', 'Ports')}</dt><dd>{preview.gamePort} / {preview.queryPort} / {preview.rconPort}</dd>
                            <dt className="text-ink-dim">{t('importView.mods', 'Mods')}</dt><dd>{t('importView.modCount', { count: mods, defaultValue: '{{count}} mods' })}</dd>
                            {preview.clusterId && <><dt className="text-ink-dim">{t('importView.cluster', 'Cluster')}</dt><dd>{preview.clusterId}</dd></>}
                            {preview.playerCount > 0 && <><dt className="text-ink-dim">{t('importView.save', 'Saved world')}</dt>
                                <dd>{t('importView.saveInfo', { players: preview.playerCount, tribes: preview.tribeCount, defaultValue: '{{players}} players, {{tribes}} tribes' })}</dd></>}
                        </dl>
                        {sharing.length > 0 && (
                            <p className="text-small text-accent">{t('importView.sharedPorts', { names: sharing.join(', '), defaultValue: 'Shares ports with {{names}}: they cannot run at the same time.' })}</p>
                        )}
                        {preview.warnings.length > 0 && (
                            <ul className="list-disc pl-5 text-small text-ink-dim">{preview.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                        )}
                        <label className="flex flex-col gap-1">
                            {t('importView.name', 'Name')}
                            <input className={FIELD} value={name} onChange={(e) => setName(e.target.value)} />
                        </label>
                    </>
                )}

                <Button variant="primary" loading={importing} disabled={blocked} onClick={run}>{t('importView.import', 'Import')}</Button>
            </section>
        </div>
    );
}
