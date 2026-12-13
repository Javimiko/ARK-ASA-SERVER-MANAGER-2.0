import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Archive } from 'lucide-react';
import { useServerStore } from '../stores/serverStore';
import { createBackup, getBackupPolicy, getBackups } from '../utils/tauri';
import { formatBytes } from '../utils/helpers';
import { Button } from '../ui/Button';

// One row per server: last backup, how many, space used and whether automatic backups are on.
export default function BackupsOverview() {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const servers = useServerStore((s) => s.servers);
    const backups = useQueries({ queries: servers.map((s) => ({ queryKey: ['backups', s.id], queryFn: () => getBackups(s.id) })) });
    const policies = useQueries({ queries: servers.map((s) => ({ queryKey: ['backup-policy', s.id], queryFn: () => getBackupPolicy(s.id) })) });
    const [running, setRunning] = useState<string | null>(null);

    // ponytail: one server after another; the backend refuses two backups of the same server at once anyway.
    const backupAll = async () => {
        if (!window.confirm(t('backupsView.confirmAll', { count: servers.length, defaultValue: 'Back up all {{count}} servers now (saves and config)?' }))) return;
        const failed: string[] = [];
        for (const s of servers) {
            setRunning(s.name);
            try {
                await createBackup(s.id, 'manual', { includeSaves: true, includeConfigs: true, includeMods: false, includeCluster: false, compressionLevel: 6 });
            } catch (err) {
                failed.push(`${s.name}: ${String(err)}`);
            }
            qc.invalidateQueries({ queryKey: ['backups', s.id] });
        }
        setRunning(null);
        if (failed.length) toast.error(failed.join('\n'), { duration: 10000 });
        else toast.success(t('backupsView.allDone', 'All servers backed up'));
    };

    return (
        <div className="shell font-ui text-body text-ink">
            <div className="flex flex-wrap items-start gap-3">
                <div className="mr-auto">
                    <h1 className="text-2xl font-semibold">{t('backupsView.title', 'Backups')}</h1>
                    <p className="mt-1 max-w-prose text-ink-dim">
                        {t('backupsView.intro', 'Backups of every server. Restore them and change the automatic backups in the Backups tab of each server.')}
                    </p>
                </div>
                <Button variant="primary" icon={<Archive aria-hidden className="size-4" />} loading={!!running} disabled={!servers.length} onClick={backupAll}>
                    {running ? t('backupsView.backingUp', { name: running, defaultValue: 'Backing up {{name}}…' }) : t('backupsView.backupAll', 'Back up all')}
                </Button>
            </div>

            <ul className="mt-6 rounded-lg border border-line bg-surface">
                {servers.map((s, i) => {
                    const list = backups[i]?.data;
                    const policy = policies[i]?.data;
                    const last = list?.[0];
                    const size = list?.reduce((sum, b) => sum + b.size, 0) ?? 0;
                    return (
                        <li key={s.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-0">
                            <div className="min-w-0 flex-1">
                                <div className="font-medium">{s.name}</div>
                                <div className="text-small text-ink-dim">
                                    {!list ? '…' : last
                                        ? t('backupsView.summary', { when: new Date(last.createdAt).toLocaleString(), count: list.length, size: formatBytes(size, 1), defaultValue: 'Last {{when}}. {{count}} backups, {{size}}' })
                                        : t('backupsView.none', 'No backups')}
                                </div>
                            </div>
                            <span className="text-small text-ink-dim">
                                {policy?.enabled
                                    ? t('backupsView.autoEvery', { count: policy.intervalHours, defaultValue: 'Automatic every {{count}} h' })
                                    : t('backupsView.autoOff', 'Automatic backups off')}
                            </span>
                            <Link to={`/servers/${s.id}/backups`} className="text-small text-accent underline"
                                aria-label={t('backupsView.openServer', { name: s.name, defaultValue: 'Backups of {{name}}' })}>{t('backupsView.open', 'Open')}</Link>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
