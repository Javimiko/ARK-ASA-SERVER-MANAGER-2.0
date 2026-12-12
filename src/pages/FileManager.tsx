import { invoke } from '@tauri-apps/api/core';
import { ArrowLeft, ArrowRight, ArrowUp, ExternalLink, FileText, Folder, FolderPlus, Pencil, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { isWindowsOS } from '../platform/platform';
import { useServerStore } from '../stores/serverStore';
import { Button, IconButton } from '../ui/Button';
import { Meter } from '../ui/Meter';
import { cn, formatBytes } from '../utils/helpers';

interface FileEntry {
    name: string;
    path: string;
    is_dir: boolean;
    size: number;
    last_modified: number;
}

interface DiskEntry {
    name: string;
    mount_point: string;
    total_space: number;
    available_space: number;
}

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';
const ROOT = isWindowsOS() ? 'C:/' : '/';
const join = (dir: string, name: string) => `${dir}${/[\\/]$/.test(dir) ? '' : '/'}${name}`;
// Folders first, then by name.
const byKind = (a: FileEntry, b: FileEntry) => Number(b.is_dir) - Number(a.is_dir) || a.name.localeCompare(b.name, undefined, { numeric: true });

// Browse, edit, rename and delete files on this machine.
export default function FileManager() {
    const { t } = useTranslation();
    const servers = useServerStore((s) => s.servers);
    const activeServer = useServerStore((s) => s.activeServer);
    const [nav, setNav] = useState(() => ({ stack: [activeServer?.installPath || ROOT], i: 0 }));
    const path = nav.stack[nav.i];
    const [address, setAddress] = useState(path);
    const [filter, setFilter] = useState('');
    const [editing, setEditing] = useState<{ file: FileEntry; content: string } | null>(null);
    const dir = useQuery({ queryKey: ['dir', path], queryFn: async () => (await invoke<FileEntry[]>('read_directory', { path })).sort(byKind), retry: false });
    const drives = useQuery({ queryKey: ['disks'], queryFn: () => invoke<DiskEntry[]>('get_disks') }).data ?? [];
    const files = dir.data ?? [];
    const loading = dir.isFetching;
    const error = dir.error && t('filesView.loadFailed', { path, message: String(dir.error), defaultValue: 'Could not open {{path}}: {{message}}' });

    const show = (stack: string[], i: number) => { setNav({ stack, i }); setAddress(stack[i]); setFilter(''); };
    const load = (target: string) => { if (target !== path) show([...nav.stack.slice(0, nav.i + 1), target], nav.i + 1); };
    const go = (step: -1 | 1) => show(nav.stack, nav.i + step);
    const up = async () => {
        const parent = await invoke<string>('get_parent_directory', { path }).catch(() => path);
        load(parent);
    };
    const refresh = () => dir.refetch();
    const run = (action: Promise<unknown>, done: string) => action.then(() => { toast.success(done); refresh(); }).catch((err) => toast.error(String(err)));

    const open = async (file: FileEntry) => {
        if (file.is_dir) return load(file.path);
        try {
            setEditing({ file, content: await invoke<string>('read_file_content', { path: file.path }) });
        } catch (err) {
            toast.error(t('filesView.readFailed', { message: String(err), defaultValue: 'Could not open the file: {{message}}' }));
        }
    };

    const newFolder = () => {
        const name = window.prompt(t('filesView.newFolderPrompt', 'Name of the new folder'))?.trim();
        if (name) run(invoke('create_directory', { path: join(path, name) }), t('filesView.folderCreated', 'Folder created'));
    };
    const rename = (file: FileEntry) => {
        const name = window.prompt(t('filesView.renamePrompt', { name: file.name, defaultValue: 'New name for {{name}}' }), file.name)?.trim();
        if (name && name !== file.name) run(invoke('rename_item', { oldPath: file.path, newPath: join(path, name) }), t('filesView.renamed', 'Renamed'));
    };
    const remove = (file: FileEntry) => {
        if (window.confirm(t('filesView.deleteConfirm', { name: file.name, defaultValue: 'Delete {{name}} for good? It does not go to the Recycle Bin.' })))
            run(invoke('delete_item', { path: file.path }), t('filesView.deleted', 'Deleted'));
    };
    const openExplorer = () => invoke('open_in_explorer', { path }).catch((err) => toast.error(String(err)));

    const shown = files.filter((f) => f.name.toLowerCase().includes(filter.toLowerCase()));
    const places = [
        ...servers.filter((s) => s.installPath).map((s) => ({ label: s.name, path: s.installPath })),
        { label: t('filesView.users', 'Users'), path: isWindowsOS() ? 'C:/Users/' : '/home/' },
    ];

    return (
        <div className="shell font-ui text-body text-ink">
            <h1 className="text-2xl font-semibold">{t('filesView.title', 'File manager')}</h1>

            <div className="mt-4 flex flex-wrap items-center gap-1">
                <IconButton label={t('filesView.back', 'Back')} disabled={nav.i <= 0} onClick={() => go(-1)}><ArrowLeft aria-hidden className="size-4" /></IconButton>
                <IconButton label={t('filesView.forward', 'Forward')} disabled={nav.i >= nav.stack.length - 1} onClick={() => go(1)}><ArrowRight aria-hidden className="size-4" /></IconButton>
                <IconButton label={t('filesView.up', 'Parent folder')} onClick={up}><ArrowUp aria-hidden className="size-4" /></IconButton>
                <form className="flex min-w-64 flex-1 gap-1" onSubmit={(e) => { e.preventDefault(); load(address.trim()); }}>
                    <input aria-label={t('filesView.address', 'Folder')} spellCheck={false} className={cn(FIELD, 'flex-1 font-code')} value={address} onChange={(e) => setAddress(e.target.value)} />
                    <IconButton type="button" label={t('filesView.refresh', 'Refresh')} onClick={refresh}>
                        <RefreshCw aria-hidden className={cn('size-4', loading && 'motion-safe:animate-spin')} />
                    </IconButton>
                </form>
                <input type="search" aria-label={t('filesView.filter', 'Filter this folder')} placeholder={t('filesView.filter', 'Filter this folder')}
                    className={cn(FIELD, 'w-48')} value={filter} onChange={(e) => setFilter(e.target.value)} />
                <Button variant="ghost" icon={<FolderPlus aria-hidden className="size-4" />} onClick={newFolder}>{t('filesView.newFolder', 'New folder')}</Button>
                <Button variant="ghost" icon={<ExternalLink aria-hidden className="size-4" />} onClick={openExplorer}>{t('filesView.explorer', 'Open in Explorer')}</Button>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
                <nav aria-label={t('filesView.places', 'Places')} className="flex flex-col gap-4 self-start">
                    {drives.length > 0 && (
                        <ul className="flex flex-col gap-1">
                            {drives.map((d) => (
                                <li key={d.mount_point}>
                                    <button onClick={() => load(join(d.mount_point, ''))} className="w-full rounded px-2 py-1.5 text-left hover:bg-raised">
                                        <Meter label={`${d.name || t('filesView.disk', 'Disk')} (${d.mount_point.replace(/[\\/]$/, '')})`}
                                            ratio={d.total_space ? 1 - d.available_space / d.total_space : 0}
                                            value={t('filesView.free', { size: formatBytes(d.available_space, 0), defaultValue: '{{size}} free' })} />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <ul className="flex flex-col">
                        {places.map((p) => (
                            <li key={p.path}>
                                <button onClick={() => load(p.path)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-raised">
                                    <Folder aria-hidden className="size-4 shrink-0 text-ink-dim" />
                                    <span className="truncate">{p.label}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                </nav>

                <div className="min-w-0 rounded-lg border border-line bg-surface">
                    {error ? (
                        <p role="alert" className="p-4 text-state-err">{error}</p>
                    ) : !shown.length ? (
                        <p className="p-4 text-ink-dim">{filter ? t('filesView.noMatch', 'Nothing here matches the filter.') : t('filesView.empty', 'This folder is empty.')}</p>
                    ) : (
                        <table className="w-full text-small">
                            <thead className="text-ink-dim">
                                <tr className="border-b border-line">
                                    <th className="px-3 py-2 text-left font-normal">{t('filesView.name', 'Name')}</th>
                                    <th className="hidden px-3 py-2 text-left font-normal md:table-cell">{t('filesView.modified', 'Modified')}</th>
                                    <th className="px-3 py-2 text-right font-normal">{t('filesView.size', 'Size')}</th>
                                    <th className="w-20"><span className="sr-only">{t('filesView.actions', 'Actions')}</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((f) => (
                                    <tr key={f.path} className="group border-b border-line last:border-0 hover:bg-raised">
                                        <td className="max-w-0 px-3 py-1">
                                            <button onClick={() => open(f)} className="flex w-full items-center gap-2 py-1 text-left text-body">
                                                {f.is_dir ? <Folder aria-hidden className="size-4 shrink-0 text-accent" /> : <FileText aria-hidden className="size-4 shrink-0 text-ink-dim" />}
                                                <span className="truncate">{f.name}</span>
                                            </button>
                                        </td>
                                        <td className="hidden whitespace-nowrap px-3 text-ink-dim md:table-cell">{new Date(f.last_modified * 1000).toLocaleString()}</td>
                                        <td className="whitespace-nowrap px-3 text-right tabular-nums text-ink-dim">{f.is_dir ? '' : formatBytes(f.size, 1)}</td>
                                        <td className="whitespace-nowrap px-1 text-right">
                                            <span className="opacity-0 focus-within:opacity-100 group-hover:opacity-100">
                                                <IconButton label={t('filesView.rename', { name: f.name, defaultValue: 'Rename {{name}}' })} onClick={() => rename(f)}><Pencil aria-hidden className="size-4" /></IconButton>
                                                <IconButton label={t('filesView.delete', { name: f.name, defaultValue: 'Delete {{name}}' })} onClick={() => remove(f)} className="hover:text-state-err"><Trash2 aria-hidden className="size-4" /></IconButton>
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
            <p className="mt-2 text-small text-ink-dim">{t('filesView.count', { count: shown.length, defaultValue: '{{count}} items' })}</p>

            {editing && <Editor key={editing.file.path} file={editing.file} initial={editing.content} onClose={() => setEditing(null)} onSaved={refresh} />}
        </div>
    );
}

function Editor({ file, initial, onClose, onSaved }: { file: FileEntry; initial: string; onClose: () => void; onSaved: () => void }) {
    const { t } = useTranslation();
    const ref = useRef<HTMLDialogElement>(null);
    const uid = useId();
    const [content, setContent] = useState(initial);
    const [saved, setSaved] = useState(initial);
    const [saving, setSaving] = useState(false);
    useEffect(() => { ref.current?.showModal(); }, []);

    const close = () => {
        if (content === saved || window.confirm(t('filesView.discard', 'Close without saving your changes?'))) ref.current?.close();
    };
    const save = async () => {
        setSaving(true);
        try {
            await invoke('write_file_content', { path: file.path, content });
            setSaved(content);
            onSaved();
            toast.success(t('filesView.saved', 'Saved'));
        } catch (err) {
            toast.error(t('filesView.saveFailed', { message: String(err), defaultValue: 'Could not save: {{message}}' }));
        } finally {
            setSaving(false);
        }
    };

    return (
        <dialog ref={ref} aria-labelledby={`${uid}-h`} onClose={onClose} onCancel={(e) => { e.preventDefault(); close(); }}
            className="shell m-auto h-[85vh] open:flex w-[min(64rem,94vw)] flex-col rounded-lg border border-line-strong bg-surface p-0 text-ink backdrop:bg-black/60">
            <div className="flex items-center gap-2 border-b border-line p-3">
                <div className="min-w-0 flex-1">
                    <h2 id={`${uid}-h`} className="truncate font-semibold">{file.name}</h2>
                    <p className="truncate font-code text-tiny text-ink-dim">{file.path}</p>
                </div>
                <Button variant="primary" icon={<Save aria-hidden className="size-4" />} loading={saving} disabled={content === saved} onClick={save}>
                    {t('filesView.save', 'Save')}
                </Button>
                <IconButton label={t('filesView.close', 'Close')} onClick={close}><X aria-hidden className="size-4" /></IconButton>
            </div>
            <textarea aria-label={t('filesView.contents', 'Contents')} spellCheck={false} value={content} onChange={(e) => setContent(e.target.value)}
                onKeyDown={(e) => { if (e.key === 's' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (content !== saved) save(); } }}
                className="flex-1 resize-none bg-canvas p-4 font-code text-small leading-relaxed text-ink outline-none" />
        </dialog>
    );
}
