import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { invoke } from '@tauri-apps/api/core';
import { Copy, FolderInput, MoreHorizontal, Trash2 } from 'lucide-react';
import type { Server } from '../../types';
import { useServerStore } from '../../stores/serverStore';
import {
    checkServerHasSaves, clearModCache, cloneServer, deleteServer, getServerUpdateSettings, moveServer, selectFolder, toggleServerAutomation,
} from '../../utils/tauri';
import { joinPlatformPath } from '../../platform/platform';
import { Button } from '../../ui/Button';

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err));
const stopped = (s: Server) => s.status === 'stopped' || s.status === 'crashed';
const ITEM = 'flex w-full items-center gap-2 rounded px-3 py-2 text-left hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50';

// Header menu with the actions that change the server itself: clone, move its folder, delete.
export function ServerMoreMenu({ server }: { server: Server }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const menuId = useId();
    const [busy, setBusy] = useState(false);
    const refresh = () => useServerStore.getState().refreshServers();
    const close = () => document.getElementById(menuId)?.hidePopover();

    const run = async (action: () => Promise<void>) => {
        close();
        setBusy(true);
        try {
            await action();
        } catch (err) {
            toast.error(errText(err));
        }
        setBusy(false);
    };

    const clone = () => run(async () => {
        if (!window.confirm(t('serverManage.confirmClone', { name: server.name, defaultValue: 'Make a copy of {{name}}? It gets its own folder and free ports, the same GameUserSettings.ini, Game.ini and mods, but not the saved world, Engine.ini, backups or cluster.' }))) return;
        const copy = await cloneServer(server.id);
        await refresh();
        toast.success(t('serverManage.cloned', { name: copy.name, defaultValue: '{{name}} created' }));
        navigate(`/servers/${copy.id}`);
    });

    const move = () => run(async () => {
        const parent = await selectFolder(t('serverManage.pickParent', 'Choose the new parent folder'));
        if (!parent) return;
        const folder = server.installPath.split(/[\\/]/).filter(Boolean).pop() ?? '';
        const target = joinPlatformPath(parent, folder);
        if (!window.confirm(t('serverManage.confirmMove', { from: server.installPath, to: target, defaultValue: 'Move the server folder from {{from}} to {{to}}?' }))) return;
        const toastId = `move-${server.id}`;
        toast.loading(t('serverManage.moving', 'Moving the folder…'), { id: toastId });
        try {
            await moveServer(server.id, target, false);
            toast.success(t('serverManage.moved', 'Folder moved'), { id: toastId });
        } catch (err) {
            toast.error(errText(err), { id: toastId });
        }
        await refresh();
    });

    const remove = () => run(async () => {
        const saves = await checkServerHasSaves(server.id).catch(() => null);
        const savesNote = saves?.has_saves
            ? t('serverManage.savesKept', { players: saves.player_count, tribes: saves.tribe_count, defaultValue: 'Its saved world ({{players}} players, {{tribes}} tribes) is copied to C:\\ASA_Backups\\safety_net first.' })
            : t('serverManage.noSaves', 'It has no saved world.');
        if (!window.confirm(`${t('serverManage.confirmDelete', { name: server.name, path: server.installPath, defaultValue: 'Delete {{name}}? This removes it from the manager, with its backups list, and deletes the folder {{path}}. It cannot be undone.' })}\n\n${savesNote}`)) return;
        const toastId = `delete-${server.id}`;
        toast.loading(t('serverManage.deleting', 'Deleting…'), { id: toastId });
        await deleteServer(server.id, true);
        await clearModCache(server.id).catch(() => {});
        await refresh();
        toast.success(t('serverManage.deleted', { name: server.name, defaultValue: '{{name}} deleted' }), { id: toastId });
        navigate('/');
    });

    const needsStop = !stopped(server);
    return (
        <>
            <Button icon={<MoreHorizontal aria-hidden className="size-4" />} disabled={busy} popoverTarget={menuId}>
                {t('serverManage.more', 'More')}
            </Button>
            <div id={menuId} popover="auto" role="menu"
                className="m-0 min-w-64 rounded-lg border border-line-strong bg-surface p-1 font-ui text-body text-ink shadow-lg [position-area:bottom_span-left] [position-try-fallbacks:flip-block]">
                <button role="menuitem" className={ITEM} onClick={clone}>
                    <Copy aria-hidden className="size-4" />{t('serverManage.clone', 'Make a copy')}
                </button>
                <button role="menuitem" className={ITEM} disabled={needsStop} onClick={move}>
                    <FolderInput aria-hidden className="size-4" />{t('serverManage.move', 'Move folder…')}
                </button>
                <button role="menuitem" className={`${ITEM} text-state-err`} disabled={needsStop} onClick={remove}>
                    <Trash2 aria-hidden className="size-4" />{t('serverManage.delete', 'Delete server…')}
                </button>
                {needsStop && <p className="px-3 py-2 text-small text-ink-dim">{t('serverManage.stopFirst', 'Stop the server to move or delete it.')}</p>}
            </div>
        </>
    );
}

// Start with the app and the automatic update switches.
export function AutomationPanel({ server }: { server: Server }) {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const { data: updates } = useQuery({ queryKey: ['update-settings', server.id], queryFn: () => getServerUpdateSettings(server.id) });
    const [saving, setSaving] = useState<string | null>(null);

    const toggle = async (key: string, action: () => Promise<unknown>) => {
        setSaving(key);
        try {
            await action();
            await Promise.all([useServerStore.getState().refreshServers(), qc.invalidateQueries({ queryKey: ['update-settings', server.id] })]);
        } catch (err) {
            toast.error(errText(err));
        }
        setSaving(null);
    };

    const rows = [
        {
            key: 'autoStart', checked: !!server.autoStart, label: t('serverManage.autoStart', 'Start when the manager opens'),
            hint: t('serverManage.autoStartHint', 'Only while automatic start is on in Settings › Startup.'),
            action: (on: boolean) => toggleServerAutomation(server.id, 'auto_start', on),
        },
        {
            key: 'autoUpdate', checked: !!updates?.auto_update, label: t('serverManage.autoUpdate', 'Update when ARK releases a new version'),
            hint: t('serverManage.autoUpdateHint', 'If it is running, warns the players 3 minutes before, stops it, updates it and starts it again.'),
            action: (on: boolean) => invoke('set_auto_update', { serverId: server.id, enabled: on }),
        },
        {
            key: 'updateOnStart', checked: !!updates?.update_on_start, label: t('serverManage.updateOnStart', 'Update before every start'),
            hint: t('serverManage.updateOnStartHint', 'Starts take longer when there is an update.'),
            action: (on: boolean) => invoke('set_update_on_start', { serverId: server.id, enabled: on }),
        },
    ];

    return (
        <section className="rounded-lg border border-line bg-surface p-4">
            <h2 className="mb-2 font-semibold">{t('serverManage.automation', 'Automation')}</h2>
            <ul className="space-y-3">
                {rows.map((r) => (
                    <li key={r.key}>
                        <label className="flex items-start gap-2">
                            <input type="checkbox" className="mt-1" checked={r.checked} disabled={saving === r.key || (r.key !== 'autoStart' && !updates)}
                                onChange={(e) => toggle(r.key, () => r.action(e.target.checked))} />
                            <span>
                                <span className="block">{r.label}</span>
                                <span className="block text-small text-ink-dim">{r.hint}</span>
                            </span>
                        </label>
                    </li>
                ))}
            </ul>
        </section>
    );
}
