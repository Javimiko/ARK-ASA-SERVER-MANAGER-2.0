import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Archive, Check, FileText, Lock, LockOpen, Pencil, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';
import type { Backup, BackupPolicy, Server } from '../types';
import {
    cleanupOldBackups, createBackup, deleteBackup, getBackupContents, getBackupPolicy, getBackups, restoreBackup,
    saveBackupPolicy, selectFolder, toggleBackupProtection, updateBackupLabel, verifyBackup,
} from '../utils/tauri';
import { formatBytes } from '../utils/helpers';
import { Button, IconButton } from '../ui/Button';

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';
const STOPPED = new Set(['stopped', 'crashed']);
const INTERVALS = [1, 2, 3, 6, 12, 24];
// The backend labels the copy it takes before every restore with this text.
const ROLLBACK_LABEL = 'Pre-Restore Rollback';

// A server's backups: make one, automatic copies and clean-up limits, and the list with restore.
export default function ServerBackups({ server }: { server: Server }) {
    const { t } = useTranslation();
    const uid = useId();
    const qc = useQueryClient();
    const id = server.id;
    const { data: backups } = useQuery({ queryKey: ['backups', id], queryFn: () => getBackups(id) });
    const { data: policy } = useQuery({ queryKey: ['backup-policy', id], queryFn: () => getBackupPolicy(id) });
    const [what, setWhat] = useState({ includeSaves: true, includeConfigs: true, includeMods: false });
    const [creating, setCreating] = useState(false);
    const [busy, setBusy] = useState<number | null>(null);
    const [open, setOpen] = useState<{ id: number; files: string[] } | null>(null);

    const stopped = STOPPED.has(server.status);
    const list = backups ?? [];
    const total = list.reduce((sum, b) => sum + b.size, 0);
    const refresh = () => qc.invalidateQueries({ queryKey: ['backups'] });

    const act = async (backupId: number | null, action: () => Promise<unknown>, done?: string) => {
        setBusy(backupId);
        try {
            await action();
            if (done) toast.success(done);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : String(err));
        }
        setBusy(null);
        refresh();
    };

    const create = async () => {
        setCreating(true);
        await act(null, () => createBackup(id, 'manual', { ...what, includeCluster: false, compressionLevel: 6 }), t('backupsView.created', 'Backup done'));
        setCreating(false);
    };

    const restore = (b: Backup) => {
        const ok = window.confirm(t('backupsView.confirmRestore', {
            name: server.name, date: new Date(b.createdAt).toLocaleString(),
            defaultValue: 'Restore {{name}} to {{date}}? Its current saves and config are replaced. A protected copy of the current state is made first.',
        }));
        if (ok) act(b.id, () => restoreBackup(b.id, { restoreSaves: true, restoreConfigs: true, stopServerFirst: true, restartAfter: false }), t('backupsView.restored', 'Backup restored'));
    };

    const verify = (b: Backup) => act(b.id, async () => {
        if (!(await verifyBackup(b.id))) throw new Error(t('backupsView.verifyFailed', 'The file is damaged or incomplete'));
    }, t('backupsView.verifyOk', 'The file is complete'));

    const rename = (b: Backup) => {
        const label = window.prompt(t('backupsView.labelPrompt', 'Name for this backup (empty to remove it)'), b.label ?? '');
        if (label !== null) act(b.id, () => updateBackupLabel(b.id, label.trim() || null));
    };

    const toggleFiles = async (b: Backup) => {
        if (open?.id === b.id) return setOpen(null);
        setBusy(b.id);
        try {
            setOpen({ id: b.id, files: await getBackupContents(b.id) });
        } catch (err) {
            toast.error(String(err));
        }
        setBusy(null);
    };

    const contents = (b: Backup) => [
        b.includesSaves && t('backupsView.saves', 'Saves'),
        b.includesConfigs && t('backupsView.configs', 'Config'),
        b.includesMods && t('backupsView.mods', 'Mods'),
        b.includesCluster && t('backupsView.cluster', 'Cluster'),
    ].filter(Boolean).join(', ');

    return (
        <div className="mt-6 space-y-4">
            <section aria-labelledby={`${uid}-now`} className="rounded-lg border border-line bg-surface p-4">
                <h2 id={`${uid}-now`} className="font-semibold">{t('backupsView.make', 'Make a backup')}</h2>
                <div className="mt-3 flex flex-wrap items-center gap-4">
                    {([['includeSaves', t('backupsView.saves', 'Saves')], ['includeConfigs', t('backupsView.configs', 'Config')], ['includeMods', t('backupsView.mods', 'Mods')]] as const).map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2">
                            <input type="checkbox" checked={what[key]} onChange={(e) => setWhat({ ...what, [key]: e.target.checked })} />
                            {label}
                        </label>
                    ))}
                    <Button variant="primary" icon={<Archive aria-hidden className="size-4" />} loading={creating}
                        disabled={!what.includeSaves && !what.includeConfigs && !what.includeMods} onClick={create}>
                        {t('backupsView.makeNow', 'Back up now')}
                    </Button>
                </div>
            </section>

            {policy && <PolicyForm key={id} initial={policy} />}

            <section aria-labelledby={`${uid}-list`} className="rounded-lg border border-line bg-surface">
                <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
                    <h2 id={`${uid}-list`} className="font-semibold">{t('backupsView.list', 'Backups')}</h2>
                    {list.length > 0 && (
                        <span className="mr-auto text-small text-ink-dim">
                            {t('backupsView.total', { count: list.length, size: formatBytes(total, 1), defaultValue: '{{count}} backups, {{size}}' })}
                        </span>
                    )}
                    {list.length > 0 && (
                        <Button onClick={() => window.confirm(t('backupsView.confirmCleanup', 'Delete the backups over the limits now? Protected backups are kept.'))
                            && act(null, async () => {
                                const gone = await cleanupOldBackups(id);
                                toast.success(t('backupsView.cleaned', { count: gone.length, defaultValue: '{{count}} backups deleted' }));
                            })}>
                            {t('backupsView.cleanup', 'Clean up now')}
                        </Button>
                    )}
                </div>
                {!stopped && list.length > 0 && (
                    <p className="border-b border-line px-4 py-2 text-small text-ink-dim">{t('backupsView.stopToRestore', 'Stop the server to restore a backup.')}</p>
                )}
                {!backups ? (
                    <p className="p-4 text-ink-dim">…</p>
                ) : !list.length ? (
                    <p className="max-w-prose p-4 text-ink-dim">{t('backupsView.empty', 'No backups yet. Make one now or turn on automatic backups.')}</p>
                ) : (
                    <ul>
                        {list.map((b) => {
                            const label = b.label === ROLLBACK_LABEL ? t('backupsView.rollback', 'Before restoring') : b.label;
                            const date = new Date(b.createdAt).toLocaleString();
                            return (
                                <li key={b.id} className="border-b border-line px-4 py-3 last:border-0">
                                    <div className="flex flex-wrap items-center gap-3">
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2 font-medium">
                                                {b.isProtected && <Lock aria-label={t('backupsView.protected', 'Protected')} className="size-4 shrink-0 text-accent" />}
                                                <span className="truncate">{label || date}</span>
                                            </div>
                                            <div className="text-small text-ink-dim">
                                                {label && `${date}. `}
                                                {t(`backupsView.type.${b.backupType}`, b.backupType)}. {contents(b)}. {formatBytes(b.size, 1)}
                                                {b.verified && <> <Check aria-hidden className="inline size-3.5 text-state-run" /> {t('backupsView.verified', 'Checked')}</>}
                                            </div>
                                            {b.status && b.status !== 'completed' && <div className="text-small text-state-err">{b.status}</div>}
                                        </div>
                                        <Button icon={<RotateCcw aria-hidden className="size-4" />} disabled={!stopped || busy === b.id} onClick={() => restore(b)}>
                                            {t('backupsView.restore', 'Restore')}
                                        </Button>
                                        <IconButton label={t('backupsView.files', 'Show files')} aria-expanded={open?.id === b.id} onClick={() => toggleFiles(b)}>
                                            <FileText aria-hidden className="size-4" />
                                        </IconButton>
                                        <IconButton label={t('backupsView.verify', 'Check the file')} disabled={busy === b.id} onClick={() => verify(b)}>
                                            <ShieldCheck aria-hidden className="size-4" />
                                        </IconButton>
                                        <IconButton label={t('backupsView.rename', 'Name')} onClick={() => rename(b)}>
                                            <Pencil aria-hidden className="size-4" />
                                        </IconButton>
                                        <IconButton label={b.isProtected ? t('backupsView.unprotect', 'Allow automatic deletion') : t('backupsView.protect', 'Protect from automatic deletion')}
                                            aria-pressed={!!b.isProtected} onClick={() => act(b.id, () => toggleBackupProtection(b.id, !b.isProtected))}>
                                            {b.isProtected ? <Lock aria-hidden className="size-4" /> : <LockOpen aria-hidden className="size-4" />}
                                        </IconButton>
                                        <IconButton label={t('backupsView.delete', 'Delete')} className="hover:text-state-err" disabled={!!b.isProtected}
                                            onClick={() => window.confirm(t('backupsView.confirmDelete', { date, defaultValue: 'Delete the backup of {{date}}? The file is deleted too.' }))
                                                && act(b.id, () => deleteBackup(b.id))}>
                                            <Trash2 aria-hidden className="size-4" />
                                        </IconButton>
                                    </div>
                                    {open?.id === b.id && (
                                        <div className="mt-2 max-h-60 overflow-auto rounded border border-line bg-canvas p-2 font-code text-tiny text-ink-dim">
                                            {open.files.length ? open.files.map((f) => <div key={f}>{f}</div>) : t('backupsView.noFiles', 'The file is empty.')}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </section>
        </div>
    );
}

// Automatic backups and the limits applied after every backup. Fields the backend ignores (cloud sync, webhook) pass through untouched.
function PolicyForm({ initial }: { initial: BackupPolicy }) {
    const { t } = useTranslation();
    const uid = useId();
    const qc = useQueryClient();
    const [p, setP] = useState(initial);
    const [saving, setSaving] = useState(false);
    const set = (patch: Partial<BackupPolicy>) => setP({ ...p, ...patch });
    const num = (v: string) => Math.max(0, Number(v) || 0);

    const save = async () => {
        setSaving(true);
        try {
            await saveBackupPolicy({ ...p, customBackupDir: p.customBackupDir?.trim() || undefined });
            toast.success(t('backupsView.policySaved', 'Saved'));
            qc.invalidateQueries({ queryKey: ['backup-policy'] });
        } catch (err) {
            toast.error(String(err));
        }
        setSaving(false);
    };

    const pickFolder = async () => {
        const folder = await selectFolder(t('backupsView.pickFolder', 'Choose where to keep the backups'));
        if (folder) set({ customBackupDir: folder });
    };

    return (
        <section aria-labelledby={`${uid}-auto`} className="rounded-lg border border-line bg-surface p-4">
            <h2 id={`${uid}-auto`} className="font-semibold">{t('backupsView.auto', 'Automatic backups')}</h2>
            <div className="mt-3 space-y-3">
                <label className="flex flex-wrap items-center gap-2">
                    <input type="checkbox" checked={p.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
                    {t('backupsView.every', 'Back up every')}
                    <select className={FIELD} value={p.intervalHours} disabled={!p.enabled} onChange={(e) => set({ intervalHours: Number(e.target.value) })}>
                        {[...new Set([...INTERVALS, p.intervalHours])].sort((a, b) => a - b).map((h) => (
                            <option key={h} value={h}>{t('backupsView.hours', { count: h, defaultValue: '{{count}} h' })}</option>
                        ))}
                    </select>
                    <span className="text-small text-ink-dim">{t('backupsView.onlyRunning', 'only while the server runs')}</span>
                </label>
                <div className="flex flex-wrap gap-4 pl-6">
                    <label className="flex items-center gap-2">
                        <input type="checkbox" checked={p.backupBeforeUpdate} disabled={!p.enabled} onChange={(e) => set({ backupBeforeUpdate: e.target.checked })} />
                        {t('backupsView.beforeUpdate', 'Also before updating')}
                    </label>
                    <label className="flex items-center gap-2">
                        <input type="checkbox" checked={p.backupBeforeRestart} disabled={!p.enabled} onChange={(e) => set({ backupBeforeRestart: e.target.checked })} />
                        {t('backupsView.beforeRestart', 'Also before restarting')}
                    </label>
                </div>
            </div>

            <h3 className="mt-5 font-semibold">{t('backupsView.limits', 'Clean-up')}</h3>
            <p className="mt-1 max-w-prose text-small text-ink-dim">
                {t('backupsView.limitsHint', 'Applied after every backup, automatic or not. The oldest go first; protected backups are never deleted. 0 means no limit.')}
            </p>
            <div className="mt-3 flex flex-wrap gap-4">
                <label className="flex items-center gap-2">
                    {t('backupsView.keepCount', 'Keep at most')}
                    <input type="number" min={0} className={`${FIELD} w-20`} value={p.retentionCount} onChange={(e) => set({ retentionCount: num(e.target.value) })} />
                    {t('backupsView.backupsUnit', 'backups')}
                </label>
                <label className="flex items-center gap-2">
                    {t('backupsView.keepDays', 'Delete after')}
                    <input type="number" min={0} className={`${FIELD} w-20`} value={p.retentionDays} onChange={(e) => set({ retentionDays: num(e.target.value) })} />
                    {t('backupsView.daysUnit', 'days')}
                </label>
                <label className="flex items-center gap-2">
                    {t('backupsView.quota', 'Use at most')}
                    <input type="number" min={1} step={1} className={`${FIELD} w-20`} value={p.storageQuotaGb} onChange={(e) => set({ storageQuotaGb: Math.max(1, Number(e.target.value) || 1) })} />
                    GB
                </label>
            </div>

            <h3 className="mt-5 font-semibold">{t('backupsView.folder', 'Folder')}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <input className={`${FIELD} min-w-0 flex-1`} value={p.customBackupDir ?? ''} placeholder={t('backupsView.defaultFolder', 'Default folder of the app')}
                    aria-label={t('backupsView.folder', 'Folder')} onChange={(e) => set({ customBackupDir: e.target.value })} />
                <Button onClick={pickFolder}>{t('backupsView.choose', 'Choose…')}</Button>
            </div>

            <div className="mt-4">
                <Button variant="primary" loading={saving} onClick={save}>{t('backupsView.save', 'Save')}</Button>
            </div>
        </section>
    );
}
