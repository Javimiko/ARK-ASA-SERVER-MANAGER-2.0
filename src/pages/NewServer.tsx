import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-hot-toast';
import { ArrowLeft, ArrowRight, Download, FolderOpen, X } from 'lucide-react';
import { useServerStore } from '../stores/serverStore';
import { useInstallStore } from '../stores/installStore';
import { useOfficialMapStore } from '../stores/officialMapStore';
import {
    cancelInstallation, getInstallSystemSpecs, installServer, selectFolder, updateServerSettings,
    type InstallServerParams, type SystemHardwareSpecs,
} from '../utils/tauri';
import { deriveDefaultFolderName, generateAutoServerName, normalizePath, sanitizeFolderNameInput, validateFolderName } from '../utils/helpers';
import { allocateNextAvailablePorts, serversUsingPorts } from '../utils/portAllocator';
import { MODDED_MAP_PRESETS, buildLaunchArgs, getModdedMapByMapArg } from '../data/moddedMapRegistry';
import { getDefaultServerDir, getPlatformInfo, joinPlatformPath } from '../platform/platform';
import { Button } from '../ui/Button';
import { cn } from '../utils/helpers';

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';
const STEPS = ['map', 'details', 'ports', 'install'] as const;
// A server with mods needs about this much; the old dialog warned under 65 GB too.
const MIN_FREE_GB = 65;

// Install a new server: map, name and folder, ports, then install with live progress.
export default function NewServer() {
    const { t } = useTranslation();
    const uid = useId();
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const servers = useServerStore((s) => s.servers);
    const { maps: officialMaps, initOfficialMaps } = useOfficialMapStore();
    const { activeInstalls, startInstall } = useInstallStore();
    useEffect(() => { initOfficialMaps(); }, [initOfficialMaps]);

    const [step, setStep] = useState(0);
    const [form, setForm] = useState<InstallServerParams>(() => ({
        serverType: 'ASA',
        installPath: '',
        name: generateAutoServerName(servers),
        sessionName: '',
        mapName: 'TheIsland_WP',
        gamePort: 0,
        queryPort: 0,
        rconPort: 0,
        pveMode: true,
        crossplay: true,
        maxPlayers: 70,
        adminPassword: '',
        serverPassword: '',
    }));
    const set = (patch: Partial<InstallServerParams>) => setForm((f) => ({ ...f, ...patch }));

    // Presets from the old server screen hand over their values through the install store.
    useEffect(() => {
        const take = (s: ReturnType<typeof useInstallStore.getState>) => {
            const d = s.draftSetup?.formData as Partial<InstallServerParams> | undefined;
            if (!d) return;
            s.setDraftSetup(null);
            setStep(0);
            setForm((f) => ({
                ...f,
                name: d.name || f.name,
                mapName: d.mapName || f.mapName,
                pveMode: d.pveMode ?? f.pveMode,
                crossplay: d.crossplay ?? f.crossplay,
                maxPlayers: d.maxPlayers ?? f.maxPlayers,
            }));
        };
        take(useInstallStore.getState());
        return useInstallStore.subscribe(take);
    }, []);
    const [customMap, setCustomMap] = useState('');
    const [baseDir, setBaseDir] = useState(getDefaultServerDir());
    const [folder, setFolder] = useState<string | null>(null);
    const [specs, setSpecs] = useState<SystemHardwareSpecs | null>(null);
    // The server list may load after this page opens, so free ports are picked on reaching that step.
    const [portsTouched, setPortsTouched] = useState(false);
    // ?path= opens the progress of an install started elsewhere (the corner install center).
    const [installing, setInstalling] = useState<string | null>(null);
    const shown = installing ?? params.get('path');

    useEffect(() => {
        getPlatformInfo().then((info) => setBaseDir((d) => d || info?.defaultServerDir || '')).catch(() => {});
    }, []);

    const folderName = folder ?? deriveDefaultFolderName(form.name);
    const folderError = validateFolderName(folderName);
    const installPath = joinPlatformPath(baseDir, folderName);
    const pathTaken = servers.some((s) => normalizePath(s.installPath) === normalizePath(installPath));
    const mapName = form.mapName === '__custom' ? customMap.trim() : form.mapName;
    const sharing = serversUsingPorts(form, servers);

    useEffect(() => {
        if (STEPS[step] !== 'install' || !baseDir) return;
        let cancelled = false;
        getInstallSystemSpecs(installPath).then((s) => !cancelled && setSpecs(s)).catch(() => !cancelled && setSpecs(null));
        return () => { cancelled = true; };
    }, [step, installPath, baseDir]);

    const maps = useMemo(() => ({
        official: officialMaps.filter((m) => m.category !== 'upcoming'),
        modded: MODDED_MAP_PRESETS.filter((p) => p.serverType === 'ASA'),
    }), [officialMaps]);

    const valid = [
        !!mapName,
        !!form.name.trim() && !!baseDir && !folderError && !pathTaken,
        [form.gamePort, form.queryPort, form.rconPort].every((p) => p >= 1024 && p <= 65535),
        true,
    ];

    const install = async () => {
        const request = { ...form, mapName, installPath, name: form.name.trim(), sessionName: form.sessionName?.trim() || form.name.trim() };
        startInstall(installPath, request.name, mapName, 'ASA');
        setInstalling(installPath);
        try {
            const server = await installServer(request);
            // Mod maps need their mod and map launch arguments; official maps never do.
            const preset = getModdedMapByMapArg(mapName, 'ASA');
            if (preset?.mapModId) await updateServerSettings({ serverId: server.id, customArgs: buildLaunchArgs(preset, '') }).catch(() => {});
            await useServerStore.getState().refreshServers();
        } catch (err) {
            toast.error(t('newServer.failed', { error: String(err), defaultValue: 'The install failed: {{error}}' }), { duration: 10000 });
        }
    };

    if (shown) return <InstallProgress path={shown} task={activeInstalls[normalizePath(shown)]} onAnother={() => { setInstalling(null); setStep(0); navigate('/servers/new'); }} />;

    return (
        <div className="shell max-w-3xl font-ui text-body text-ink">
            <h1 className="text-2xl font-semibold">{t('newServer.title', 'New server')}</h1>
            <p className="mt-1 text-ink-dim">
                {t('newServer.intro', 'Installs a new ARK: Survival Ascended server with SteamCMD.')}{' '}
                <Link to="/servers/import" className="text-accent underline">{t('newServer.importInstead', 'Already have one installed? Import it')}</Link>
            </p>

            <ol className="mt-6 flex flex-wrap gap-2 text-small" aria-label={t('newServer.steps', 'Steps')}>
                {STEPS.map((s, i) => (
                    <li key={s} aria-current={i === step ? 'step' : undefined}
                        className={cn('rounded border px-2 py-1', i === step ? 'border-accent text-ink' : 'border-line text-ink-dim')}>
                        {i + 1}. {t(`newServer.step.${s}`, s)}
                    </li>
                ))}
            </ol>

            <section aria-labelledby={`${uid}-step`} className="mt-4 rounded-lg border border-line bg-surface p-4">
                <h2 id={`${uid}-step`} className="font-semibold">{t(`newServer.step.${STEPS[step]}`, STEPS[step])}</h2>

                {STEPS[step] === 'map' && (
                    <div className="mt-3 space-y-4">
                        {([['official', t('newServer.officialMaps', 'Official maps')], ['modded', t('newServer.modMaps', 'Mod maps')]] as const).map(([group, label]) => (
                            <fieldset key={group}>
                                <legend className="text-small text-ink-dim">{label}</legend>
                                <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                    {(group === 'official'
                                        ? maps.official.map((m) => ({ id: m.id, name: m.name, note: m.dlcType === 'Paid DLC' ? t('newServer.paidDlc', 'Paid DLC') : '' }))
                                        : maps.modded.map((p) => ({ id: p.mapArgument, name: p.name, note: p.author }))
                                    ).map((m) => (
                                        <label key={m.id} className={cn('flex cursor-pointer items-start gap-2 rounded border p-2', form.mapName === m.id ? 'border-accent bg-raised' : 'border-line')}>
                                            <input type="radio" name={`${uid}-map`} className="mt-1" checked={form.mapName === m.id} onChange={() => set({ mapName: m.id })} />
                                            <span>
                                                <span className="block">{m.name}</span>
                                                {m.note && <span className="block text-tiny text-ink-dim">{m.note}</span>}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </fieldset>
                        ))}
                        <label className="flex flex-wrap items-center gap-2">
                            <input type="radio" name={`${uid}-map`} checked={form.mapName === '__custom'} onChange={() => set({ mapName: '__custom' })} />
                            {t('newServer.otherMap', 'Other map, by its server name:')}
                            <input className={`${FIELD} w-56`} value={customMap} placeholder="Dragontopia_WP" aria-label={t('newServer.otherMapName', 'Map server name')}
                                onChange={(e) => { setCustomMap(e.target.value); set({ mapName: '__custom' }); }} />
                        </label>
                    </div>
                )}

                {STEPS[step] === 'details' && (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1">
                            {t('newServer.name', 'Name')}
                            <input className={FIELD} value={form.name} onChange={(e) => set({ name: e.target.value })} />
                            <span className="text-tiny text-ink-dim">{t('newServer.nameHint', 'Shown here and in the ARK server list.')}</span>
                        </label>
                        <label className="flex flex-col gap-1">
                            {t('newServer.maxPlayers', 'Max players')}
                            <input type="number" min={1} max={200} className={FIELD} value={form.maxPlayers}
                                onChange={(e) => set({ maxPlayers: Math.max(1, Number(e.target.value) || 1) })} />
                        </label>
                        <div className="flex flex-col gap-1 sm:col-span-2">
                            {t('newServer.folder', 'Folder')}
                            <div className="flex flex-wrap items-center gap-2">
                                <input className={`${FIELD} min-w-0 flex-1`} value={baseDir} aria-label={t('newServer.baseDir', 'Parent folder')}
                                    onChange={(e) => setBaseDir(e.target.value)} />
                                <span aria-hidden className="text-ink-dim">\</span>
                                <input className={`${FIELD} w-44`} value={folderName} aria-label={t('newServer.folderName', 'Server folder')}
                                    onChange={(e) => setFolder(sanitizeFolderNameInput(e.target.value))} />
                                <Button icon={<FolderOpen aria-hidden className="size-4" />}
                                    onClick={async () => { const f = await selectFolder(t('newServer.pickParent', 'Choose where to create the server folder')); if (f) setBaseDir(f); }}>
                                    {t('newServer.choose', 'Choose…')}
                                </Button>
                            </div>
                            <span className={cn('text-tiny', folderError || pathTaken ? 'text-state-err' : 'text-ink-dim')}>
                                {folderError ? t('newServer.badFolder', 'That folder name is not valid on Windows.')
                                    : pathTaken ? t('newServer.folderTaken', 'Another server already uses this folder.')
                                        : installPath}
                            </span>
                        </div>
                        <label className="flex flex-col gap-1">
                            {t('newServer.adminPassword', 'Admin password')}
                            <input type="password" autoComplete="new-password" className={FIELD} value={form.adminPassword} onChange={(e) => set({ adminPassword: e.target.value })} />
                            <span className="text-tiny text-ink-dim">{t('newServer.adminHint', 'Also the RCON password.')}</span>
                        </label>
                        <label className="flex flex-col gap-1">
                            {t('newServer.serverPassword', 'Join password')}
                            <input type="password" autoComplete="new-password" className={FIELD} value={form.serverPassword} onChange={(e) => set({ serverPassword: e.target.value })} />
                            <span className="text-tiny text-ink-dim">{t('newServer.serverPasswordHint', 'Empty: anyone can join.')}</span>
                        </label>
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={!!form.pveMode} onChange={(e) => set({ pveMode: e.target.checked })} />
                            {t('newServer.pve', 'PvE (players cannot hurt each other)')}
                        </label>
                        <label className="flex items-center gap-2">
                            <input type="checkbox" checked={!!form.crossplay} onChange={(e) => set({ crossplay: e.target.checked })} />
                            {t('newServer.crossplay', 'Crossplay with consoles')}
                        </label>
                    </div>
                )}

                {STEPS[step] === 'ports' && (
                    <div className="mt-3 space-y-3">
                        <div className="flex flex-wrap gap-3">
                            {([['gamePort', t('newServer.gamePort', 'Game')], ['queryPort', t('newServer.queryPort', 'Query')], ['rconPort', 'RCON']] as const).map(([key, label]) => (
                                <label key={key} className="flex flex-col gap-1">
                                    {label}
                                    <input type="number" min={1024} max={65535} className={`${FIELD} w-28`} value={form[key]}
                                        onChange={(e) => { setPortsTouched(true); set({ [key]: Number(e.target.value) || 0 }); }} />
                                </label>
                            ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Button onClick={() => { setPortsTouched(true); set(allocateNextAvailablePorts(servers)); }}>{t('newServer.freePorts', 'Use free ports')}</Button>
                            {servers.length > 0 && (
                                <select className={FIELD} value="" aria-label={t('newServer.copyPorts', 'Use the ports of another server')}
                                    onChange={(e) => { const s = servers.find((x) => x.id === Number(e.target.value)); if (s) { setPortsTouched(true); set({ ...s.ports }); } }}>
                                    <option value="">{t('newServer.copyPorts', 'Use the ports of another server')}</option>
                                    {servers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.ports.gamePort})</option>)}
                                </select>
                            )}
                        </div>
                        <p className={cn('text-small', sharing.length ? 'text-accent' : 'text-ink-dim')}>
                            {sharing.length
                                ? t('newServer.sharedPorts', { names: sharing.join(', '), defaultValue: 'Shares ports with {{names}}: they cannot run at the same time.' })
                                : t('newServer.portsFree', 'No other server uses these ports. Open them in the router to play from outside.')}
                        </p>
                    </div>
                )}

                {STEPS[step] === 'install' && (
                    <div className="mt-3 space-y-3">
                        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1">
                            <dt className="text-ink-dim">{t('newServer.map', 'Map')}</dt><dd>{mapName}</dd>
                            <dt className="text-ink-dim">{t('newServer.name', 'Name')}</dt><dd>{form.name.trim()}</dd>
                            <dt className="text-ink-dim">{t('newServer.folder', 'Folder')}</dt><dd className="break-all">{installPath}</dd>
                            <dt className="text-ink-dim">{t('newServer.portsLabel', 'Ports')}</dt><dd>{form.gamePort} / {form.queryPort} / {form.rconPort}</dd>
                        </dl>
                        {specs && specs.destinationTotalGb > 0 && (
                            <p className={cn('text-small', specs.destinationFreeGb < MIN_FREE_GB ? 'text-state-err' : 'text-ink-dim')}>
                                {t('newServer.freeSpace', { free: specs.destinationFreeGb.toFixed(0), min: MIN_FREE_GB, defaultValue: '{{free}} GB free on that drive. A server with mods needs about {{min}} GB.' })}
                            </p>
                        )}
                        <p className="max-w-prose text-small text-ink-dim">{t('newServer.installHint', 'The download takes a while. You can leave this page; the progress stays in the corner.')}</p>
                    </div>
                )}
            </section>

            <div className="mt-4 flex gap-2">
                {step > 0 && <Button icon={<ArrowLeft aria-hidden className="size-4" />} onClick={() => setStep(step - 1)}>{t('newServer.back', 'Back')}</Button>}
                {step < STEPS.length - 1
                    ? <Button variant="primary" icon={<ArrowRight aria-hidden className="size-4" />} disabled={!valid[step]} onClick={() => {
                        if (STEPS[step + 1] === 'ports' && !portsTouched) set(allocateNextAvailablePorts(servers));
                        setStep(step + 1);
                    }}>{t('newServer.next', 'Next')}</Button>
                    : <Button variant="primary" icon={<Download aria-hidden className="size-4" />} disabled={!valid.every(Boolean)} onClick={install}>{t('newServer.install', 'Install')}</Button>}
            </div>
        </div>
    );
}

type Task = ReturnType<typeof useInstallStore.getState>['activeInstalls'][string] | undefined;

// Progress and SteamCMD output of one install, fed by the install store's events.
function InstallProgress({ path, task, onAnother }: { path: string; task: Task; onAnother: () => void }) {
    const { t } = useTranslation();
    const removeInstall = useInstallStore((s) => s.removeInstall);
    const server = useServerStore((s) => s.servers.find((x) => normalizePath(x.installPath) === normalizePath(path)));
    const logRef = useRef<HTMLDivElement>(null);
    const [cancelling, setCancelling] = useState(false);
    const done = task?.isComplete;
    const failed = task?.isError;
    const lines = task?.logs ?? [];

    useEffect(() => {
        logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
    }, [lines.length]);

    const cancel = async () => {
        const deleteFiles = window.confirm(t('newServer.confirmCancel', 'Cancel the install? OK also deletes the downloaded files; Cancel keeps them to resume later.'));
        setCancelling(true);
        try {
            await cancelInstallation(path, deleteFiles, false);
            removeInstall(path);
            toast.success(t('newServer.cancelled', 'Install cancelled'));
            onAnother();
        } catch (err) {
            toast.error(String(err));
        }
        setCancelling(false);
    };

    return (
        <div className="shell max-w-3xl font-ui text-body text-ink">
            <h1 className="text-2xl font-semibold">{task?.name ?? t('newServer.title', 'New server')}</h1>
            <p className="mt-1 break-all text-ink-dim">{task?.installPath ?? path}</p>

            <section className="mt-6 rounded-lg border border-line bg-surface p-4">
                <div role="status" className={cn('font-medium', failed && 'text-state-err')}>
                    {done ? t('newServer.done', 'Installed') : failed ? t('newServer.failedShort', 'The install failed') : task?.message ?? t('newServer.starting', 'Starting…')}
                </div>
                <div aria-hidden className="mt-2 h-1 rounded-full bg-raised">
                    <div className={cn('h-full rounded-full', failed ? 'bg-state-err' : 'bg-accent')} style={{ width: `${Math.min(100, Math.max(0, task?.progress ?? 0))}%` }} />
                </div>
                {failed && task?.message && <p className="mt-2 text-small text-state-err">{task.message}</p>}
                <div ref={logRef} role="log" aria-label={t('newServer.output', 'SteamCMD output')}
                    className="mt-3 h-64 overflow-auto rounded border border-line bg-canvas p-2 font-code text-tiny text-ink-dim">
                    {lines.map((l, i) => <div key={i} className="break-words">{l.line}</div>)}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                    {done && server && <Link to={`/servers/${server.id}`} className="inline-flex h-8 items-center rounded bg-accent px-3 font-medium text-canvas">{t('newServer.open', 'Open the server')}</Link>}
                    {!done && !failed && task && (
                        <Button variant="danger" icon={<X aria-hidden className="size-4" />} loading={cancelling} onClick={cancel}>{t('newServer.cancel', 'Cancel install')}</Button>
                    )}
                    {(done || failed || !task) && <Button onClick={() => { removeInstall(path); onAnother(); }}>{t('newServer.another', 'Install another')}</Button>}
                </div>
            </section>
        </div>
    );
}
