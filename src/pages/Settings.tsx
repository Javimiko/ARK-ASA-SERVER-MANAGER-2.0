import { useEffect, useId, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { invoke } from '@tauri-apps/api/core';
import { getVersion } from '@tauri-apps/api/app';
import { toast } from 'react-hot-toast';
import { Eye, EyeOff, FolderOpen } from 'lucide-react';
import { supportedLanguages } from '../i18n';
import { getSetting, openInExplorer, selectFolder, setSetting } from '../utils/tauri';
import { getUpdateSettings, setUpdateSettings, type UpdateSettings } from '../utils/updateHistory';
import { manualCheckForUpdates } from '../components/UpdateChecker';
import { Button, IconButton } from '../ui/Button';
import { cn } from '../utils/helpers';

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';
const errText = (err: unknown) => (err instanceof Error ? err.message : String(err));

// Values stored in the app database and saved together with the Save button.
const TEXT_KEYS = ['curseforge_api_key', 'steam_api_key', 'user_config_folder', 'custom_steamcmd_path', 'global_boot_delay', 'loop_prevention_max_crashes', 'loop_prevention_time_window_mins'] as const;
const FLAG_KEYS = ['global_auto_start_enabled', 'windows_startup_shortcut', 'start_minimized_to_tray', 'silent_headless_startup'] as const;
const DEFAULTS: Record<string, string> = { global_boot_delay: '0', loop_prevention_max_crashes: '3', loop_prevention_time_window_mins: '15' };
type Form = Record<string, string>;

async function loadForm(): Promise<Form> {
    const keys = [...TEXT_KEYS, ...FLAG_KEYS];
    const values = await Promise.all(keys.map((k) => getSetting(k).catch(() => null)));
    return Object.fromEntries(keys.map((k, i) => [k, values[i] ?? DEFAULTS[k] ?? (FLAG_KEYS.includes(k as never) ? 'false' : '')]));
}

// Mirror the boot options into Windows: a Run key, or an elevated Task Scheduler task.
async function syncBootHooks(form: Form) {
    const atBoot = form.windows_startup_shortcut === 'true';
    const elevated = atBoot && form.silent_headless_startup === 'true';
    await invoke('set_startup_shortcut', { enabled: atBoot && !elevated, minimized: form.start_minimized_to_tray === 'true' });
    await invoke('set_startup_task_scheduler', { enabled: elevated });
}

function Panel({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
    const id = useId();
    return (
        <section aria-labelledby={id} className="rounded-lg border border-line bg-surface p-4">
            <h2 id={id} className="font-semibold">{title}</h2>
            {intro && <p className="mt-1 max-w-prose text-small text-ink-dim">{intro}</p>}
            <div className="mt-4 grid gap-4">{children}</div>
        </section>
    );
}

function Check({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
    return (
        <label className={cn('flex items-start gap-2', disabled && 'opacity-50')}>
            <input type="checkbox" className="mt-1" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
            <span>
                {label}
                {hint && <span className="block text-small text-ink-dim">{hint}</span>}
            </span>
        </label>
    );
}

export default function Settings() {
    const { t } = useTranslation();
    const stored = useQuery({ queryKey: ['app-settings'], queryFn: loadForm });
    const [form, setForm] = useState<Form | null>(null);
    const [saving, setSaving] = useState(false);
    const base = stored.data;
    const value = form ?? base;
    const dirty = !!form && !!base && Object.keys(form).some((k) => form[k] !== base[k]);

    const set = (key: string, v: string) => setForm((f) => ({ ...(f ?? base!), [key]: v }));
    const flag = (key: string) => value?.[key] === 'true';

    const save = async () => {
        if (!form || !base) return;
        setSaving(true);
        try {
            const changed = Object.keys(form).filter((k) => form[k] !== base[k]);
            await Promise.all(changed.map((k) => setSetting(k, form[k])));
            if (changed.some((k) => ['windows_startup_shortcut', 'silent_headless_startup', 'start_minimized_to_tray'].includes(k))) {
                await syncBootHooks(form).catch((err) => toast.error(t('settingsView.bootFailed', { error: errText(err), defaultValue: 'Saved, but Windows startup could not be changed: {{error}}' })));
            }
            await stored.refetch();
            setForm(null);
            toast.success(t('settingsView.saved', 'Settings saved'));
        } catch (err) {
            toast.error(t('settingsView.saveFailed', { error: errText(err), defaultValue: 'Could not save: {{error}}' }));
        } finally {
            setSaving(false);
        }
    };

    // Ask before leaving with unsaved changes.
    const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
    useEffect(() => {
        if (blocker.state !== 'blocked') return;
        if (window.confirm(t('settingsView.leave', 'You have unsaved changes. Leave without saving?'))) blocker.proceed();
        else blocker.reset();
    }, [blocker, t]);

    const pickFolder = async (key: string, title: string) => {
        const path = await selectFolder(title).catch(() => null);
        if (path) set(key, path);
    };

    return (
        <div className="shell font-ui text-body text-ink">
            <h1 className="text-2xl font-semibold">{t('settingsView.title', 'Settings')}</h1>

            {!value ? (
                <p className="mt-6 text-ink-dim">{stored.error ? errText(stored.error) : t('settingsView.loading', 'Loading…')}</p>
            ) : (
                <form className="mt-6 grid max-w-3xl gap-4 pb-16" onSubmit={(e) => { e.preventDefault(); save(); }}>
                    <Panel title={t('settingsView.keys', 'API keys')} intro={t('settingsView.keysIntro', 'The CurseForge key is needed to search and update mods. The Steam key is optional.')}>
                        <CurseForgeKey value={value.curseforge_api_key} onChange={(v) => set('curseforge_api_key', v)} />
                        <SecretField label={t('settingsView.steamKey', 'Steam Web API key')} value={value.steam_api_key} onChange={(v) => set('steam_api_key', v)} />
                    </Panel>

                    <Panel title={t('settingsView.folders', 'Folders')}>
                        <FolderField label={t('settingsView.configFolder', 'Config folder')} hint={t('settingsView.configFolderHint', 'Empty uses each server\'s own folder. Set it only to keep the INI files of every server somewhere else.')}
                            value={value.user_config_folder} onChange={(v) => set('user_config_folder', v)} onPick={() => pickFolder('user_config_folder', t('settingsView.configFolder', 'Config folder'))} />
                        <FolderField label={t('settingsView.steamcmd', 'SteamCMD folder')} hint={t('settingsView.steamcmdHint', 'Empty uses the copy the app installs for you.')}
                            value={value.custom_steamcmd_path} onChange={(v) => set('custom_steamcmd_path', v)} onPick={() => pickFolder('custom_steamcmd_path', t('settingsView.steamcmd', 'SteamCMD folder'))} />
                    </Panel>

                    <Panel title={t('settingsView.startup', 'Startup')}>
                        <Check checked={flag('global_auto_start_enabled')} onChange={(on) => set('global_auto_start_enabled', String(on))}
                            label={t('settingsView.autoStart', 'Start servers when the app opens')} hint={t('settingsView.autoStartHint', 'Only the servers with automatic start turned on in their page.')} />
                        <label className="flex flex-wrap items-center gap-2">
                            {t('settingsView.bootDelay', 'Wait before starting them')}
                            <input type="number" min={0} className={cn(FIELD, 'w-24')} value={value.global_boot_delay} onChange={(e) => set('global_boot_delay', e.target.value)} />
                            <span className="text-ink-dim">{t('settingsView.seconds', 'seconds')}</span>
                        </label>
                        <Check checked={flag('windows_startup_shortcut')} onChange={(on) => set('windows_startup_shortcut', String(on))} label={t('settingsView.atBoot', 'Open the app when Windows starts')} />
                        <Check checked={flag('start_minimized_to_tray')} disabled={!flag('windows_startup_shortcut')} onChange={(on) => set('start_minimized_to_tray', String(on))} label={t('settingsView.minimized', 'Open it minimized in the tray')} />
                        <Check checked={flag('silent_headless_startup')} disabled={!flag('windows_startup_shortcut')} onChange={(on) => set('silent_headless_startup', String(on))}
                            label={t('settingsView.elevated', 'Open it as administrator without asking')} hint={t('settingsView.elevatedHint', 'Uses the Windows Task Scheduler. Windows asks for permission once, when you save.')} />
                        <CloseAction />
                    </Panel>

                    <Panel title={t('settingsView.watchdog', 'Crash restarts')} intro={t('settingsView.watchdogIntro', 'A server that crashes is started again, but only this many times in a row, so a broken update or save does not loop forever.')}>
                        <div className="flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-2">
                                {t('settingsView.maxCrashes', 'At most')}
                                <input type="number" min={0} className={cn(FIELD, 'w-20')} value={value.loop_prevention_max_crashes} onChange={(e) => set('loop_prevention_max_crashes', e.target.value)} />
                            </label>
                            <label className="flex items-center gap-2">
                                {t('settingsView.window', 'restarts every')}
                                <input type="number" min={1} className={cn(FIELD, 'w-20')} value={value.loop_prevention_time_window_mins} onChange={(e) => set('loop_prevention_time_window_mins', e.target.value)} />
                                {t('settingsView.minutes', 'minutes')}
                            </label>
                        </div>
                    </Panel>

                    <div className={cn('sticky bottom-0 -mx-1 flex items-center gap-3 rounded-lg border border-line-strong bg-raised px-4 py-3', !dirty && 'hidden')}>
                        <span className="flex-1">{t('settingsView.unsaved', 'You have unsaved changes.')}</span>
                        <Button onClick={() => setForm(null)} disabled={saving}>{t('settingsView.discard', 'Discard')}</Button>
                        <Button type="submit" variant="primary" loading={saving}>{t('settingsView.save', 'Save')}</Button>
                    </div>

                    <LanguagePanel />
                    <UpdatesPanel />
                    <FirewallPanel />
                    <DiagnosticsPanel />
                </form>
            )}
        </div>
    );
}

function SecretField({ label, value, onChange, after }: { label: string; value: string; onChange: (v: string) => void; after?: ReactNode }) {
    const { t } = useTranslation();
    const id = useId();
    const [shown, setShown] = useState(false);
    return (
        <div className="grid gap-1">
            <label htmlFor={id}>{label}</label>
            <div className="flex flex-wrap items-center gap-2">
                <input id={id} type={shown ? 'text' : 'password'} autoComplete="off" spellCheck={false} className={cn(FIELD, 'min-w-64 flex-1 font-code')} value={value} onChange={(e) => onChange(e.target.value)} />
                <IconButton label={shown ? t('settingsView.hide', 'Hide') : t('settingsView.show', 'Show')} onClick={() => setShown(!shown)}>
                    {shown ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
                </IconButton>
                {after}
            </div>
        </div>
    );
}

function CurseForgeKey({ value, onChange }: { value: string; onChange: (v: string) => void }) {
    const { t } = useTranslation();
    const [state, setState] = useState<'idle' | 'checking' | 'ok' | 'bad'>('idle');
    const verify = async () => {
        setState('checking');
        const ok = await invoke<boolean>('verify_curseforge_key', { apiKey: value }).catch(() => false);
        setState(ok ? 'ok' : 'bad');
    };
    return (
        <SecretField label={t('settingsView.curseforgeKey', 'CurseForge API key')} value={value} onChange={(v) => { onChange(v); setState('idle'); }}
            after={(
                <>
                    <Button onClick={verify} loading={state === 'checking'} disabled={!value}>{t('settingsView.verify', 'Check')}</Button>
                    <span role="status" className={cn('text-small', state === 'ok' ? 'text-state-run' : 'text-state-err')}>
                        {state === 'ok' && t('settingsView.keyOk', 'The key works')}
                        {state === 'bad' && t('settingsView.keyBad', 'CurseForge rejected this key')}
                    </span>
                </>
            )} />
    );
}

function FolderField({ label, hint, value, onChange, onPick }: { label: string; hint: string; value: string; onChange: (v: string) => void; onPick: () => void }) {
    const { t } = useTranslation();
    const id = useId();
    return (
        <div className="grid gap-1">
            <label htmlFor={id}>{label}</label>
            <div className="flex flex-wrap gap-2">
                <input id={id} className={cn(FIELD, 'min-w-64 flex-1 font-code')} value={value} onChange={(e) => onChange(e.target.value)} placeholder={t('settingsView.default', 'Default')} />
                <Button icon={<FolderOpen aria-hidden className="size-4" />} onClick={onPick}>{t('settingsView.browse', 'Browse…')}</Button>
                {value && <Button variant="ghost" onClick={() => onChange('')}>{t('settingsView.useDefault', 'Use default')}</Button>}
            </div>
            <p className="text-small text-ink-dim">{hint}</p>
        </div>
    );
}

// What the window's close button does; read by the app shell from localStorage.
function CloseAction() {
    const { t } = useTranslation();
    const [pref, setPref] = useState(() => (localStorage.getItem('rememberCloseAction') === 'true' ? localStorage.getItem('closeActionPreference') ?? 'ask' : 'ask'));
    const change = (next: string) => {
        setPref(next);
        localStorage.setItem('rememberCloseAction', String(next !== 'ask'));
        localStorage.setItem('closeActionPreference', next);
    };
    return (
        <label className="flex flex-wrap items-center gap-2">
            {t('settingsView.onClose', 'When you close the window')}
            <select className={FIELD} value={pref} onChange={(e) => change(e.target.value)}>
                <option value="ask">{t('settingsView.closeAsk', 'Ask every time')}</option>
                <option value="tray">{t('settingsView.closeTray', 'Keep running in the tray')}</option>
                <option value="exit">{t('settingsView.closeExit', 'Quit the app')}</option>
            </select>
        </label>
    );
}

function LanguagePanel() {
    const { t, i18n } = useTranslation();
    const change = async (code: string) => {
        await i18n.changeLanguage(code);
        localStorage.setItem('ark_sm_language', code);
        setSetting('app_language', code).catch(() => {});
    };
    return (
        <Panel title={t('settingsView.language', 'Language')}>
            <select aria-label={t('settingsView.language', 'Language')} className={cn(FIELD, 'w-64')} value={i18n.resolvedLanguage ?? i18n.language} onChange={(e) => change(e.target.value)}>
                {supportedLanguages.map((l) => <option key={l.code} value={l.code}>{l.nativeName}</option>)}
            </select>
        </Panel>
    );
}

function UpdatesPanel() {
    const { t } = useTranslation();
    const version = useQuery({ queryKey: ['app-version'], queryFn: getVersion, staleTime: Infinity });
    const [prefs, setPrefs] = useState<UpdateSettings>(getUpdateSettings);
    const [checking, setChecking] = useState(false);
    const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

    const change = (patch: Partial<UpdateSettings>) => {
        setUpdateSettings(patch);
        setPrefs(getUpdateSettings());
        // UpdateChecker restarts its timer on this event.
        window.dispatchEvent(new Event('update-settings-changed'));
    };
    const check = async () => {
        setChecking(true);
        const r = await manualCheckForUpdates().catch((err) => ({ available: false, error: errText(err), update: null }));
        setChecking(false);
        if (r.error) setResult({ ok: false, text: r.error });
        else if (r.available && r.update) setResult({ ok: true, text: t('settingsView.updateFound', { version: r.update.version, defaultValue: 'Version {{version}} is available.' }) });
        else setResult({ ok: true, text: t('settingsView.upToDate', 'You have the latest version.') });
    };

    return (
        <Panel title={t('settingsView.updates', 'App updates')} intro={version.data && t('settingsView.version', { version: version.data, defaultValue: 'Installed version {{version}}.' })}>
            <Check checked={prefs.autoUpdate} onChange={(on) => change({ autoUpdate: on })} label={t('settingsView.autoCheck', 'Look for updates on my own')} />
            <label className="flex flex-wrap items-center gap-2">
                {t('settingsView.channel', 'Channel')}
                <select className={FIELD} value={prefs.updateChannel ?? 'release'} onChange={(e) => change({ updateChannel: e.target.value as UpdateSettings['updateChannel'] })}>
                    <option value="release">{t('settingsView.release', 'Stable')}</option>
                    <option value="beta">{t('settingsView.beta', 'Beta')}</option>
                    <option value="nightly">{t('settingsView.nightly', 'Nightly')}</option>
                </select>
            </label>
            <div className="flex flex-wrap items-center gap-3">
                <Button onClick={check} loading={checking}>{t('settingsView.checkNow', 'Look for updates now')}</Button>
                {result && <span role="status" className={cn('text-small', result.ok ? 'text-ink-dim' : 'text-state-err')}>{result.text}</span>}
            </div>
        </Panel>
    );
}

interface FirewallStatus {
    serverId: number; serverName: string; gamePort: number; queryPort: number; rconPort: number; rconEnabled: boolean;
    gamePortStatus: string; queryPortStatus: string; rconPortStatus: string;
}
interface FirewallResult { success: boolean; message: string; requiresAdmin: boolean }

function FirewallPanel() {
    const { t } = useTranslation();
    const status = useQuery({ queryKey: ['firewall-status'], queryFn: () => invoke<FirewallStatus[]>('get_all_servers_firewall_status') });
    const [busy, setBusy] = useState<string | null>(null);

    const run = async (key: string, command: string, args?: Record<string, unknown>) => {
        setBusy(key);
        try {
            const r = await invoke<FirewallResult>(command, args);
            if (r.success) toast.success(r.message);
            else toast.error(r.requiresAdmin ? t('settingsView.needsAdmin', 'Run the app as administrator to change the firewall.') : r.message);
        } catch (err) {
            toast.error(errText(err));
        }
        setBusy(null);
        status.refetch();
    };
    const open = (s: FirewallStatus) => [s.gamePortStatus, s.queryPortStatus, ...(s.rconEnabled ? [s.rconPortStatus] : [])].every((p) => p === 'open');

    return (
        <Panel title={t('settingsView.firewall', 'Windows firewall')} intro={t('settingsView.firewallIntro', 'Players need the game and query ports open. Changing a server\'s ports opens the new ones for you.')}>
            {status.error && <p className="text-state-err">{errText(status.error)}</p>}
            <ul className="grid gap-2">
                {(status.data ?? []).map((s) => (
                    <li key={s.serverId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span aria-hidden className={cn('size-2.5 rounded-full', open(s) ? 'bg-state-run' : 'border-2 border-state-stop')} />
                        <span className="min-w-40 font-medium">{s.serverName}</span>
                        <span className="font-code text-small text-ink-dim">{[s.gamePort, s.queryPort, s.rconEnabled && s.rconPort].filter(Boolean).join(', ')}</span>
                        <span className="text-small text-ink-dim">{open(s) ? t('settingsView.portsOpen', 'Open') : t('settingsView.portsClosed', 'Not open')}</span>
                        <span className="ml-auto flex gap-1">
                            {!open(s) && <Button loading={busy === `open-${s.serverId}`} disabled={!!busy} onClick={() => run(`open-${s.serverId}`, 'create_firewall_rules', { serverId: s.serverId })}>{t('settingsView.openPorts', 'Open ports')}</Button>}
                            {open(s) && <Button variant="ghost" loading={busy === `close-${s.serverId}`} disabled={!!busy} onClick={() => run(`close-${s.serverId}`, 'remove_firewall_rules', { serverId: s.serverId })}>{t('settingsView.removeRules', 'Remove rules')}</Button>}
                        </span>
                    </li>
                ))}
            </ul>
            {(status.data?.length ?? 0) > 1 && (
                <Button className="justify-self-start" loading={busy === 'all'} disabled={!!busy} onClick={() => run('all', 'create_all_firewall_rules')}>{t('settingsView.openAll', 'Open ports of every server')}</Button>
            )}
        </Panel>
    );
}

interface DiagnosticResult { steamcmd_installed: boolean; internet_connected: boolean; disk_space_ok: boolean; memory_ok: boolean; issues: string[] }

function DiagnosticsPanel() {
    const { t } = useTranslation();
    const [result, setResult] = useState<DiagnosticResult | null>(null);
    const [running, setRunning] = useState(false);
    const [installing, setInstalling] = useState(false);

    const runCheck = async () => {
        setRunning(true);
        try { setResult(await invoke<DiagnosticResult>('run_diagnostics')); } catch (err) { toast.error(errText(err)); }
        setRunning(false);
    };
    const installSteamcmd = async () => {
        setInstalling(true);
        try { await invoke('install_steamcmd'); toast.success(t('settingsView.steamcmdInstalled', 'SteamCMD installed')); await runCheck(); } catch (err) { toast.error(errText(err)); }
        setInstalling(false);
    };
    const openLogs = async () => {
        try { await openInExplorer(await invoke<string>('get_app_logs_dir')); } catch (err) { toast.error(errText(err)); }
    };

    return (
        <Panel title={t('settingsView.diagnostics', 'Troubleshooting')}>
            <div className="flex flex-wrap gap-2">
                <Button onClick={runCheck} loading={running}>{t('settingsView.runCheck', 'Check this PC')}</Button>
                <Button variant="ghost" icon={<FolderOpen aria-hidden className="size-4" />} onClick={openLogs}>{t('settingsView.openLogs', 'Open the log folder')}</Button>
            </div>
            {result && (
                <div role="status">
                    {result.issues.length === 0
                        ? <p className="text-state-run">{t('settingsView.allGood', 'Everything looks right.')}</p>
                        : <ul className="list-disc pl-5 text-state-err">{result.issues.map((i) => <li key={i}>{i}</li>)}</ul>}
                    {!result.steamcmd_installed && (
                        <Button className="mt-2" loading={installing} onClick={installSteamcmd}>{t('settingsView.installSteamcmd', 'Install SteamCMD')}</Button>
                    )}
                </div>
            )}
        </Panel>
    );
}
