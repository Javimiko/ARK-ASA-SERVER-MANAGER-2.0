import { useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { History, RotateCcw, Save } from 'lucide-react';
import type { Server } from '../types';
import { useServerStore } from '../stores/serverStore';
import {
    backupConfig, listConfigBackups, readConfig, restoreConfig, saveConfig, syncServerFromIni, updateServerSettings,
} from '../utils/tauri';
import { parseIniContent } from '../data/configMappings';
import { diffIni } from '../utils/iniDiff';
import { serversUsingPorts } from '../utils/portAllocator';
import { Button } from '../ui/Button';
import { cn } from '../utils/helpers';

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';
const PANEL = 'rounded-lg border border-line bg-surface p-4';
const GUS = 'GameUserSettings';
const GAME = 'Game';
const SERVER_SETTINGS = 'ServerSettings';
const GAME_MODE = '/Script/ShooterGame.ShooterGameMode';
const FILES = [GUS, GAME, 'Engine'] as const;

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err));

type Setting = { file: string; section: string; key: string; def: string; bool?: boolean; step?: number; text?: boolean };
const num = (key: string, def = '1', step = 0.1, file = GUS, section = SERVER_SETTINGS): Setting => ({ file, section, key, def, step });
const bool = (key: string, def: boolean, file = GUS, section = SERVER_SETTINGS): Setting => ({ file, section, key, def: def ? 'True' : 'False', bool: true });
const breed = (key: string, step = 0.1) => num(key, '1', step, GAME, GAME_MODE);

// The settings most servers change. Everything else stays in the INI files below or in the full editor.
const GROUPS: { id: string; settings: Setting[] }[] = [
    { id: 'rates', settings: [num('XPMultiplier'), num('TamingSpeedMultiplier'), num('HarvestAmountMultiplier'), num('ResourcesRespawnPeriodMultiplier'), num('DifficultyOffset', '1', 0.05), num('OverrideOfficialDifficulty', '5', 0.5)] },
    { id: 'breeding', settings: [breed('MatingIntervalMultiplier', 0.01), breed('EggHatchSpeedMultiplier'), breed('BabyMatureSpeedMultiplier'), breed('BabyCuddleIntervalMultiplier', 0.01), breed('BabyImprintAmountMultiplier'), breed('CropGrowthSpeedMultiplier')] },
    { id: 'combat', settings: [num('DinoDamageMultiplier'), num('PlayerDamageMultiplier'), num('StructureResistanceMultiplier')] },
    {
        id: 'rules', settings: [bool('ServerPVE', false), bool('AllowThirdPersonPlayer', true), bool('ServerCrosshair', true), bool('ShowMapPlayerLocation', true),
            bool('AllowFlyerCarryPvE', false), bool('AllowCaveBuildingPvE', false), bool('AlwaysAllowStructurePickup', false), bool('DisableStructureDecayPvE', false),
            bool('bAllowUnlimitedRespecs', false, GAME, GAME_MODE)],
    },
    { id: 'world', settings: [num('DayCycleSpeedScale'), num('DayTimeSpeedScale'), num('NightTimeSpeedScale'), num('AutoSavePeriodMinutes', '15', 1), num('KickIdlePlayersPeriod', '3600', 60), num('MaxTamedDinos', '5000', 100), num('MaxPersonalTamedDinos', '0', 10)] },
    { id: 'motd', settings: [{ file: GUS, section: 'MessageOfTheDay', key: 'Message', def: '', text: true }, num('Duration', '20', 1, GUS, 'MessageOfTheDay')] },
];

// Server › Config: what the manager stores, the key game settings, and the INI files with change preview and copies.
export default function ServerConfig({ server }: { server: Server }) {
    const { t } = useTranslation();
    const live = server.status !== 'stopped' && server.status !== 'crashed';
    const gus = useQuery({ queryKey: ['config', server.id, GUS], queryFn: () => readConfig(server.id, GUS) });
    const game = useQuery({ queryKey: ['config', server.id, GAME], queryFn: () => readConfig(server.id, GAME) });

    return (
        <div className="mt-4 space-y-4 font-ui text-body text-ink">
            {live && (
                <p role="note" className="rounded border border-line bg-raised px-3 py-2 text-small">
                    {t('configView.liveNote', 'The server is running: changes apply the next time it starts. ARK rewrites its INI files when it stops, so the manager keeps a copy of what you save and puts it back before starting.')}
                </p>
            )}
            <ServerForm key={server.id} server={server} />
            {gus.data !== undefined && game.data !== undefined
                ? <GameSettings key={`${gus.dataUpdatedAt}-${game.dataUpdatedAt}`} server={server} gus={gus.data} game={game.data} />
                : <section className={PANEL}><p className="text-ink-dim">{gus.error || game.error ? errText(gus.error ?? game.error) : t('configView.loading', 'Reading the INI files…')}</p></section>}
            <IniFiles server={server} />
            <p className="text-small text-ink-dim">
                {t('configView.fullEditor', 'Stats per level, loot, spawns, engrams and the rest of the settings are in the')}{' '}
                <Link to="/config" className="text-accent underline">{t('configView.fullEditorLink', 'full config editor')}</Link>.
            </p>
        </div>
    );
}

// Values kept in the manager's database; it writes them into GameUserSettings.ini itself.
function ServerForm({ server }: { server: Server }) {
    const { t } = useTranslation();
    const uid = useId();
    const servers = useServerStore((s) => s.servers);
    const qc = useQueryClient();
    const initial = {
        sessionName: server.config.sessionName || server.name,
        mapName: server.config.mapName,
        maxPlayers: server.config.maxPlayers,
        adminPassword: server.config.adminPassword ?? '',
        serverPassword: server.config.serverPassword ?? '',
        customArgs: server.config.customArgs ?? server.config.custom_args ?? '',
        ...server.ports,
    };
    const [form, setForm] = useState(initial);
    const [saving, setSaving] = useState(false);
    const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
    const changed = (Object.keys(form) as (keyof typeof form)[]).filter((k) => form[k] !== initial[k]);
    const sharing = serversUsingPorts(form, servers.filter((s) => s.id !== server.id));

    const save = async () => {
        setSaving(true);
        try {
            await updateServerSettings({ serverId: server.id, ...Object.fromEntries(changed.map((k) => [k, form[k]])) });
            await useServerStore.getState().refreshServers();
            await qc.invalidateQueries({ queryKey: ['config', server.id] });
            toast.success(t('configView.saved', 'Saved'));
        } catch (err) {
            toast.error(errText(err));
        }
        setSaving(false);
    };

    const text = (key: 'sessionName' | 'mapName' | 'customArgs', label: string, wide = false) => (
        <label className={cn('flex flex-col gap-1', wide && 'sm:col-span-2')}>
            {label}
            <input className={FIELD} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
        </label>
    );

    return (
        <section aria-labelledby={`${uid}-h`} className={PANEL}>
            <h2 id={`${uid}-h`} className="font-semibold">{t('configView.server', 'Server')}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {text('sessionName', t('configView.sessionName', 'Name in the server list'))}
                {text('mapName', t('configView.mapName', 'Map'))}
                <label className="flex flex-col gap-1">
                    {t('configView.maxPlayers', 'Max players')}
                    <input type="number" min={1} className={FIELD} value={form.maxPlayers} onChange={(e) => set({ maxPlayers: Number(e.target.value) || 1 })} />
                </label>
                <div className="flex flex-wrap gap-3">
                    {(['gamePort', 'queryPort', 'rconPort'] as const).map((k) => (
                        <label key={k} className="flex flex-col gap-1">
                            {t(`configView.${k}`, k)}
                            <input type="number" min={1024} max={65535} className={`${FIELD} w-24`} value={form[k]} onChange={(e) => set({ [k]: Number(e.target.value) || 0 })} />
                        </label>
                    ))}
                </div>
                <label className="flex flex-col gap-1">
                    {t('configView.adminPassword', 'Admin and RCON password')}
                    <input type="password" autoComplete="new-password" className={FIELD} value={form.adminPassword} onChange={(e) => set({ adminPassword: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1">
                    {t('configView.serverPassword', 'Join password')}
                    <input type="password" autoComplete="new-password" className={FIELD} value={form.serverPassword} onChange={(e) => set({ serverPassword: e.target.value })} />
                </label>
                {text('customArgs', t('configView.customArgs', 'Extra launch arguments'), true)}
            </div>
            {sharing.length > 0 && (
                <p className="mt-2 text-small text-accent">{t('newServer.sharedPorts', { names: sharing.join(', '), defaultValue: 'Shares ports with {{names}}: they cannot run at the same time.' })}</p>
            )}
            <div className="mt-3">
                <Button variant="primary" icon={<Save aria-hidden className="size-4" />} loading={saving} disabled={!changed.length} onClick={save}>
                    {t('configView.save', 'Save')}
                </Button>
            </div>
        </section>
    );
}

// Repeated keys come joined by newlines; only the message of the day is really multi-line.
const readValue = (ini: ReturnType<typeof parseIniContent>, s: Setting) => {
    const v = ini.get(s.section)?.get(s.key) ?? '';
    return s.text ? v : v.split('\n')[0];
};
const isTrue = (v: string) => v.trim().toLowerCase() === 'true';

// The key game settings, read from the INI files and merged back key by key.
function GameSettings({ server, gus, game }: { server: Server; gus: string; game: string }) {
    const { t } = useTranslation();
    const uid = useId();
    const qc = useQueryClient();
    const initial = useMemo(() => {
        const parsed: Record<string, ReturnType<typeof parseIniContent>> = { [GUS]: parseIniContent(gus), [GAME]: parseIniContent(game) };
        return Object.fromEntries(GROUPS.flatMap((g) => g.settings).map((s) => [s.key, readValue(parsed[s.file], s)]));
    }, [gus, game]);
    const [values, setValues] = useState(initial);
    const [saving, setSaving] = useState(false);
    const all = GROUPS.flatMap((g) => g.settings);
    const changed = all.filter((s) => values[s.key] !== initial[s.key]);

    const save = async () => {
        setSaving(true);
        try {
            for (const file of [GUS, GAME]) {
                const mine = changed.filter((s) => s.file === file);
                if (!mine.length) continue;
                const sections = [...new Set(mine.map((s) => s.section))];
                // Only the changed keys are sent; the backend merges them into the file on disk.
                const content = sections.map((sec) => `[${sec}]\n${mine.filter((s) => s.section === sec).map((s) => `${s.key}=${(values[s.key] ?? '').replace(/\r?\n/g, '\\n')}`).join('\n')}\n`).join('\n');
                await saveConfig(server.id, file, content, false);
            }
            await qc.invalidateQueries({ queryKey: ['config', server.id] });
            toast.success(t('configView.saved', 'Saved'));
        } catch (err) {
            toast.error(errText(err));
        }
        setSaving(false);
    };

    return (
        <section aria-labelledby={`${uid}-h`} className={PANEL}>
            <h2 id={`${uid}-h`} className="font-semibold">{t('configView.game', 'Game settings')}</h2>
            <p className="mt-1 max-w-prose text-small text-ink-dim">{t('configView.gameHint', 'Empty means the file does not set it and ARK uses the default shown.')}</p>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
                {GROUPS.map((g) => (
                    <fieldset key={g.id} className="rounded border border-line p-3">
                        <legend className="px-1 text-small font-semibold">{t(`configView.groups.${g.id}`, g.id)}</legend>
                        <div className="space-y-2">
                            {g.settings.map((s) => {
                                const id = `${uid}-${s.key}`;
                                const label = t(`configView.keys.${s.key}`, s.key);
                                const dirty = values[s.key] !== initial[s.key];
                                if (s.bool) {
                                    const value = values[s.key] === '' ? isTrue(s.def) : isTrue(values[s.key]);
                                    return (
                                        <label key={s.key} className="flex items-center gap-2">
                                            <input type="checkbox" checked={value} onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.checked ? 'True' : 'False' }))} />
                                            <span className={cn(dirty && 'text-accent')}>{label}</span>
                                        </label>
                                    );
                                }
                                return (
                                    <div key={s.key} className={cn('flex gap-2', s.text ? 'flex-col' : 'items-center justify-between')}>
                                        <label htmlFor={id} className={cn(dirty && 'text-accent')}>{label}</label>
                                        {s.text
                                            ? <textarea id={id} rows={3} className="rounded border border-line-strong bg-canvas p-2 text-ink" value={values[s.key]} onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))} />
                                            : <input id={id} type="number" min={0} step={s.step} placeholder={s.def} className={`${FIELD} w-28 text-right tabular-nums`}
                                                value={values[s.key]} onChange={(e) => setValues((v) => ({ ...v, [s.key]: e.target.value }))} />}
                                    </div>
                                );
                            })}
                        </div>
                    </fieldset>
                ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
                <Button variant="primary" icon={<Save aria-hidden className="size-4" />} loading={saving} disabled={!changed.length} onClick={save}>
                    {changed.length ? t('configView.saveSettings', { count: changed.length, defaultValue: 'Save {{count}} changes' }) : t('configView.save', 'Save')}
                </Button>
                {changed.length > 0 && <Button variant="ghost" onClick={() => setValues(initial)}>{t('configView.discard', 'Discard')}</Button>}
            </div>
        </section>
    );
}

// "GameUserSettings_20261211_153000.ini.bak" → a local date string.
function backupDate(name: string) {
    const m = name.match(/_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})\.ini\.bak$/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).toLocaleString() : name;
}

// The raw INI files: edit, preview the changes, save with a copy first, and restore earlier copies.
function IniFiles({ server }: { server: Server }) {
    const { t } = useTranslation();
    const uid = useId();
    const [file, setFile] = useState<string>(GUS);
    const content = useQuery({ queryKey: ['config', server.id, file], queryFn: () => readConfig(server.id, file) });
    const copies = useQuery({ queryKey: ['config-backups', server.id, file], queryFn: () => listConfigBackups(server.id, file) });

    return (
        <section aria-labelledby={`${uid}-h`} className={PANEL}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id={`${uid}-h`} className="font-semibold">{t('configView.files', 'INI files')}</h2>
                <div role="group" aria-label={t('configView.fileChoice', 'File')} className="flex gap-1">
                    {FILES.map((f) => (
                        <Button key={f} variant={f === file ? 'secondary' : 'ghost'} aria-pressed={f === file} onClick={() => setFile(f)}>{f}.ini</Button>
                    ))}
                </div>
            </div>
            {content.data !== undefined
                ? <IniEditor key={`${file}-${content.dataUpdatedAt}`} server={server} file={file} original={content.data} />
                : <p className="mt-3 text-ink-dim">{content.error ? errText(content.error) : t('configView.loading', 'Reading the INI files…')}</p>}
            <Copies server={server} file={file} names={copies.data ?? []} live={server.status !== 'stopped' && server.status !== 'crashed'} />
        </section>
    );
}

function IniEditor({ server, file, original }: { server: Server; file: string; original: string }) {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const [text, setText] = useState(original);
    const [saving, setSaving] = useState(false);
    const changes = useMemo(() => diffIni(original, text), [original, text]);

    const save = async () => {
        if (!window.confirm(t('configView.confirmSave', { file: `${file}.ini`, count: changes.length, defaultValue: 'Replace {{file}} with {{count}} changed lines? A copy of the current file is kept first.' }))) return;
        setSaving(true);
        try {
            await backupConfig(server.id, file);
            await saveConfig(server.id, file, text, true);
            // The name, map, passwords and ports also live in the manager; read them back from the file.
            if (file === GUS) {
                await syncServerFromIni(server.id);
                await useServerStore.getState().refreshServers();
            }
            await qc.invalidateQueries({ queryKey: ['config', server.id] });
            await qc.invalidateQueries({ queryKey: ['config-backups', server.id] });
            toast.success(t('configView.saved', 'Saved'));
        } catch (err) {
            toast.error(errText(err));
        }
        setSaving(false);
    };

    return (
        <div className="mt-3 space-y-3">
            <textarea aria-label={`${file}.ini`} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)}
                className="h-96 w-full resize-y rounded border border-line-strong bg-canvas p-2 font-code text-tiny leading-relaxed text-ink" />
            {changes.length > 0 && (
                <div>
                    <h3 className="text-small font-semibold">{t('configView.changes', { count: changes.length, defaultValue: '{{count}} changed lines' })}</h3>
                    <ul className="mt-1 max-h-48 overflow-auto rounded border border-line bg-canvas p-2 font-code text-tiny">
                        {changes.map((c, i) => (
                            <li key={i} className={c.kind === 'added' ? 'text-state-run' : 'text-state-err'}>
                                <span aria-hidden>{c.kind === 'added' ? '+ ' : '− '}</span>
                                <span className="sr-only">{t(`configView.${c.kind}`, c.kind)} </span>
                                {c.section && <span className="text-ink-dim">{c.section} </span>}{c.line}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <div className="flex flex-wrap gap-2">
                <Button variant="primary" icon={<Save aria-hidden className="size-4" />} loading={saving} disabled={!changes.length && text === original} onClick={save}>
                    {t('configView.saveFile', { file: `${file}.ini`, defaultValue: 'Save {{file}}' })}
                </Button>
                {text !== original && <Button variant="ghost" onClick={() => setText(original)}>{t('configView.discard', 'Discard')}</Button>}
            </div>
        </div>
    );
}

function Copies({ server, file, names, live }: { server: Server; file: string; names: string[]; live: boolean }) {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const [busy, setBusy] = useState<string | null>(null);

    const restore = async (name: string) => {
        if (!window.confirm(t('configView.confirmRestore', { file: `${file}.ini`, date: backupDate(name), defaultValue: 'Put back {{file}} as it was on {{date}}? A copy of the current file is kept first.' }))) return;
        setBusy(name);
        try {
            await backupConfig(server.id, file);
            await restoreConfig(server.id, file, name);
            if (file === GUS) {
                await syncServerFromIni(server.id);
                await useServerStore.getState().refreshServers();
            }
            await qc.invalidateQueries({ queryKey: ['config', server.id] });
            await qc.invalidateQueries({ queryKey: ['config-backups', server.id] });
            toast.success(t('configView.restored', 'Restored'));
        } catch (err) {
            toast.error(errText(err));
        }
        setBusy(null);
    };

    return (
        <details className="mt-4">
            <summary className="cursor-pointer text-small">
                <History aria-hidden className="mr-1 inline size-4 align-text-bottom" />
                {t('configView.copies', { count: names.length, file: `${file}.ini`, defaultValue: 'Earlier copies of {{file}} ({{count}})' })}
            </summary>
            {names.length === 0
                ? <p className="mt-2 text-small text-ink-dim">{t('configView.noCopies', 'No copies yet. One is made every time you save or restore here.')}</p>
                : (<>
                    {live && <p className="mt-2 text-small text-ink-dim">{t('configView.restoreStopped', 'Stop the server to restore a copy: ARK would overwrite it when it stops.')}</p>}
                    <ul className="mt-2 divide-y divide-line">
                        {names.map((n) => (
                            <li key={n} className="flex items-center justify-between gap-2 py-1">
                                <span className="tabular-nums">{backupDate(n)}</span>
                                <Button variant="ghost" icon={<RotateCcw aria-hidden className="size-4" />} loading={busy === n} disabled={!!busy || live} onClick={() => restore(n)}>
                                    {t('configView.restore', 'Restore')}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </>)}
        </details>
    );
}
