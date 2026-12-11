import { useState, useMemo, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
    ListOrdered, Play, Trash2, Plus, ChevronUp, ChevronDown, X,
    Megaphone, Timer, Hourglass, Terminal, Save, Power, PowerOff, RotateCw, Archive, Download,
    SlidersHorizontal, Skull, Clock, CalendarDays, Sparkles, Wrench,
} from 'lucide-react';
import { NumberInput } from '../ui/NumberInput';
import { getAllCategories } from '../../data/configMappings';
import { cn } from '../../utils/helpers';
import {
    Routine, RoutineStep, RoutineStepType, RoutineSchedule,
    scheduleToCron, cronToSchedule, shiftWeeklyBack, parseMinuteList,
} from '../../utils/routines';

const STEP_TYPES: { type: RoutineStepType; icon: typeof Play; label: string }[] = [
    { type: 'countdown', icon: Timer, label: 'Countdown warnings' },
    { type: 'broadcast', icon: Megaphone, label: 'Broadcast message' },
    { type: 'wait', icon: Hourglass, label: 'Wait' },
    { type: 'saveWorld', icon: Save, label: 'Save world' },
    { type: 'stop', icon: PowerOff, label: 'Stop server' },
    { type: 'setConfig', icon: SlidersHorizontal, label: 'Change config value' },
    { type: 'start', icon: Power, label: 'Start server' },
    { type: 'restart', icon: RotateCw, label: 'Restart server' },
    { type: 'backup', icon: Archive, label: 'Backup' },
    { type: 'updateServer', icon: Download, label: 'Update server (SteamCMD)' },
    { type: 'rcon', icon: Terminal, label: 'RCON command' },
    { type: 'destroyWildDinos', icon: Skull, label: 'Wipe wild dinos' },
];

const DAY_DEFAULTS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function newStep(type: RoutineStepType, t: (k: string, d: string) => string): RoutineStep {
    switch (type) {
        case 'countdown': return { type, minutes: [15, 10, 5, 1], message: t('routines.defaults.countdownMessage', 'Server shutting down in {minutes} minute(s)!') };
        case 'broadcast': return { type, message: '' };
        case 'wait': return { type, minutes: 1 };
        case 'rcon': return { type, command: '' };
        case 'setConfig': return { type, file: 'GameUserSettings', section: 'ServerSettings', key: '', value: '' };
        default: return { type } as RoutineStep;
    }
}


const inputCls = "w-full px-3 py-2 text-body rounded-lg bg-canvas border border-line-strong text-ink placeholder:text-ink-dim focus:border-accent";

function Modal({ title, children, onClose, footer, error }: { title: string; children: React.ReactNode; onClose: () => void; footer: React.ReactNode; error?: string }) {
    const { t } = useTranslation();
    const ref = useRef<HTMLDialogElement>(null);
    // Native modal dialog: focus moves in and stays there, Escape closes it.
    useEffect(() => ref.current?.showModal(), []);
    return (
        <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
            className="shell m-auto w-full max-w-3xl max-h-[90vh] p-0 bg-transparent font-ui text-body text-ink backdrop:bg-black/60">
            <div className="max-h-[90vh] flex flex-col rounded-lg border border-line bg-surface shadow-2xl">
                <div className="flex items-center justify-between px-5 py-4 border-b border-line">
                    <h3 className="text-lg font-bold text-ink">{title}</h3>
                    <button onClick={onClose} aria-label={t('common.close', 'Close')} title={t('common.close', 'Close')} className="p-1 rounded hover:bg-raised text-ink-dim"><X aria-hidden className="w-5 h-5" /></button>
                </div>
                <div className="flex-1 overflow-y-auto p-5 space-y-5">{children}</div>
                <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-line">
                    <p role="alert" className="mr-auto text-small text-state-err">{error}</p>
                    {footer}
                </div>
            </div>
        </dialog>
    );
}

function DayPicker({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
    const { t } = useTranslation();
    return (
        <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map(d => (
                <button
                    key={d}
                    type="button"
                    onClick={() => onChange(days.includes(d) ? days.filter(x => x !== d) : [...days, d])}
                    className={cn("min-w-11 px-2 h-8 rounded-md text-small font-semibold border", days.includes(d) ? "bg-accent border-accent text-canvas" : "bg-raised border-line text-ink-dim")}
                >
                    {t(`routines.days.${d}`, DAY_DEFAULTS[d])}
                </button>
            ))}
        </div>
    );
}

function ScheduleEditor({ schedule, onChange }: { schedule: RoutineSchedule; onChange: (s: RoutineSchedule) => void }) {
    const { t } = useTranslation();
    const kinds: { kind: RoutineSchedule['kind']; label: string }[] = [
        { kind: 'weekly', label: t('routines.schedule.weekly', 'Days of week') },
        { kind: 'date', label: t('routines.schedule.date', 'Specific date') },
        { kind: 'manual', label: t('routines.schedule.manual', 'Manual') },
        { kind: 'cron', label: t('routines.schedule.cron', 'Cron (advanced)') },
    ];
    const switchKind = (kind: RoutineSchedule['kind']) => {
        const time = 'time' in schedule ? schedule.time : '18:00';
        if (kind === 'weekly') onChange({ kind, days: [0, 1, 2, 3, 4, 5, 6], time });
        if (kind === 'date') onChange({ kind, date: new Date().toISOString().slice(0, 10), time });
        if (kind === 'manual') onChange({ kind });
        if (kind === 'cron') onChange({ kind, expression: scheduleToCron(schedule).cronExpression.replace('@manual', '0 18 * * *') });
    };
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
                {kinds.map(k => (
                    <button key={k.kind} type="button" onClick={() => switchKind(k.kind)} className={cn("px-3 py-1.5 rounded-lg text-small font-semibold border", schedule.kind === k.kind ? "bg-accent border-accent text-canvas" : "bg-raised border-line text-ink-dim")}>
                        {k.label}
                    </button>
                ))}
            </div>
            {schedule.kind === 'weekly' && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <DayPicker days={schedule.days} onChange={days => onChange({ ...schedule, days })} />
                    <input type="time" value={schedule.time} onChange={e => onChange({ ...schedule, time: e.target.value })} className={cn(inputCls, "sm:w-32")} />
                </div>
            )}
            {schedule.kind === 'date' && (
                <div className="flex gap-3">
                    <input type="date" value={schedule.date} onChange={e => onChange({ ...schedule, date: e.target.value })} className={cn(inputCls, "w-44")} />
                    <input type="time" value={schedule.time} onChange={e => onChange({ ...schedule, time: e.target.value })} className={cn(inputCls, "w-32")} />
                </div>
            )}
            {schedule.kind === 'cron' && (
                <div>
                    <input value={schedule.expression} onChange={e => onChange({ ...schedule, expression: e.target.value })} className={cn(inputCls, "font-code")} placeholder="0 18 * * 1-5" />
                    <p className="text-tiny text-ink-dim mt-1">{t('routines.schedule.cronHelp', 'minute hour day month weekday (0 = Sunday). E.g. "30 3 * * 1,4" = Mon and Thu at 03:30.')}</p>
                </div>
            )}
            {schedule.kind === 'manual' && (
                <p className="text-small text-ink-dim">{t('routines.schedule.manualHelp', 'Runs only when you click "Run now".')}</p>
            )}
        </div>
    );
}

/** INI keys known to the config editor, for autocomplete in "Change config value" steps */
function useConfigKeys() {
    return useMemo(() => {
        const keys: { key: string; section: string; file: 'GameUserSettings' | 'Game'; label: string }[] = [];
        for (const cat of getAllCategories()) {
            for (const group of cat.groups) {
                for (const f of group.fields) {
                    if (['boolean', 'slider', 'number', 'text', 'dropdown'].includes(f.type) && !keys.some(k => k.key === f.key)) {
                        keys.push({ key: f.key, section: f.section, file: group.source === 'Game' ? 'Game' : 'GameUserSettings', label: f.label });
                    }
                }
            }
        }
        return keys;
    }, []);
}

function StepFields({ step, onChange }: { step: RoutineStep; onChange: (s: RoutineStep) => void }) {
    const { t } = useTranslation();
    const configKeys = useConfigKeys();
    switch (step.type) {
        case 'broadcast':
            return <input value={step.message} onChange={e => onChange({ ...step, message: e.target.value })} className={inputCls} placeholder={t('routines.fields.message', 'Message shown to players')} />;
        case 'countdown':
            return (
                <div className="space-y-2">
                    <input
                        defaultValue={step.minutes.join(', ')}
                        onBlur={e => onChange({ ...step, minutes: parseMinuteList(e.target.value) })}
                        className={cn(inputCls, "font-code")}
                        placeholder="15, 10, 5, 1"
                    />
                    <input value={step.message} onChange={e => onChange({ ...step, message: e.target.value })} className={inputCls} placeholder={t('routines.fields.countdownMessage', 'Message — {minutes} is replaced by the minutes left')} />
                    <p className="text-tiny text-ink-dim">{t('routines.fields.countdownHelp', 'Warns at each minute mark (e.g. 15, 10, 5, 1) and continues when the time is up. Use {minutes} in the message.')}</p>
                </div>
            );
        case 'wait':
            return (
                <div className="flex items-center gap-2">
                    <NumberInput integer min={1} value={step.minutes} onValueChange={n => onChange({ ...step, minutes: n })} className={cn(inputCls, "w-24 text-center font-code")} />
                    <span className="text-small text-ink-dim">{t('routines.fields.minutes', 'minutes')}</span>
                </div>
            );
        case 'rcon':
            return <input value={step.command} onChange={e => onChange({ ...step, command: e.target.value })} className={cn(inputCls, "font-code")} placeholder="SetTimeOfDay 12:00" />;
        case 'setConfig':
            return (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2">
                    <input
                        list="routine-config-keys"
                        value={step.key}
                        onChange={e => {
                            const known = configKeys.find(k => k.key.toLowerCase() === e.target.value.toLowerCase());
                            onChange(known ? { ...step, key: known.key, section: known.section, file: known.file } : { ...step, key: e.target.value });
                        }}
                        className={cn(inputCls, "font-code")}
                        placeholder={t('routines.fields.key', 'INI key (e.g. XPMultiplier)')}
                    />
                    <datalist id="routine-config-keys">
                        {configKeys.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
                    </datalist>
                    <input value={step.value} onChange={e => onChange({ ...step, value: e.target.value })} className={cn(inputCls, "sm:w-32 font-code")} placeholder={t('routines.fields.value', 'Value')} />
                    <select value={step.file} onChange={e => onChange({ ...step, file: e.target.value as 'GameUserSettings' | 'Game' })} className={cn(inputCls, "sm:w-44")}>
                        <option value="GameUserSettings">GameUserSettings.ini</option>
                        <option value="Game">Game.ini</option>
                    </select>
                    <input value={step.section} onChange={e => onChange({ ...step, section: e.target.value })} className={cn(inputCls, "sm:col-span-3 font-code text-small")} placeholder={t('routines.fields.section', 'Section (e.g. ServerSettings)')} />
                </div>
            );
        default:
            return null;
    }
}

function StepsEditor({ steps, onChange }: { steps: RoutineStep[]; onChange: (steps: RoutineStep[]) => void }) {
    const { t } = useTranslation();
    const move = (i: number, d: number) => {
        const next = [...steps];
        [next[i], next[i + d]] = [next[i + d], next[i]];
        onChange(next);
    };
    const hasConfigWhileRunning = steps.some((s, i) => s.type === 'setConfig' && !steps.slice(0, i).some(p => p.type === 'stop' || p.type === 'updateServer'));
    return (
        <div className="space-y-2">
            {steps.map((step, i) => {
                const meta = STEP_TYPES.find(m => m.type === step.type)!;
                const Icon = meta.icon;
                return (
                    <div key={i} className="flex gap-2 p-3 rounded-lg border border-line bg-raised">
                        <div className="flex flex-col items-center gap-1 pt-0.5">
                            <span className="w-6 h-6 flex items-center justify-center rounded-full bg-raised text-accent text-tiny font-bold">{i + 1}</span>
                            <button disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('routines.moveUp', 'Move up')} title={t('routines.moveUp', 'Move up')} className="text-ink-dim hover:text-ink disabled:opacity-20"><ChevronUp aria-hidden className="w-4 h-4" /></button>
                            <button disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={t('routines.moveDown', 'Move down')} title={t('routines.moveDown', 'Move down')} className="text-ink-dim hover:text-ink disabled:opacity-20"><ChevronDown aria-hidden className="w-4 h-4" /></button>
                        </div>
                        <div className="flex-1 min-w-0 space-y-2">
                            <div className="flex items-center gap-2 text-body font-semibold text-ink">
                                <Icon className="w-4 h-4 text-accent" /> {t(`routines.steps.${step.type}`, meta.label)}
                            </div>
                            <StepFields step={step} onChange={s => onChange(steps.map((x, j) => (j === i ? s : x)))} />
                        </div>
                        <button onClick={() => onChange(steps.filter((_, j) => j !== i))} aria-label={t('routines.removeStep', 'Remove step')} title={t('routines.removeStep', 'Remove step')} className="self-start p-1 rounded-md text-ink-dim hover:text-state-err hover:bg-raised"><Trash2 aria-hidden className="w-4 h-4" /></button>
                    </div>
                );
            })}
            {hasConfigWhileRunning && (
                <p className="text-tiny text-accent px-1">
                    {t('routines.warnConfigRunning', 'Tip: config changes only take effect after a restart. Put "Stop server" before and "Start server" after "Change config value".')}
                </p>
            )}
            <div className="flex flex-wrap gap-1.5 pt-1">
                {STEP_TYPES.map(m => {
                    const Icon = m.icon;
                    return (
                        <button key={m.type} type="button" onClick={() => onChange([...steps, newStep(m.type, t)])} className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-tiny font-medium bg-raised hover:bg-line border border-line text-ink-dim">
                            <Plus className="w-3 h-3" /><Icon className="w-3 h-3" /> {t(`routines.steps.${m.type}`, m.label)}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export function RoutineEditor({ initial, onCancel, onSave }: { initial: Routine; onCancel: () => void; onSave: (r: Routine) => Promise<void> }) {
    const { t } = useTranslation();
    const [name, setName] = useState(initial.name);
    const [schedule, setSchedule] = useState<RoutineSchedule>(() => cronToSchedule(initial.cronExpression, initial.runOnce));
    const [steps, setSteps] = useState<RoutineStep[]>(initial.steps);
    const [error, setError] = useState('');

    const submit = () => {
        if (!name.trim()) return setError(t('routines.validation.name', 'Give the routine a name'));
        if (steps.length === 0) return setError(t('routines.validation.steps', 'Add at least one step'));
        if (schedule.kind === 'weekly' && schedule.days.length === 0) return setError(t('routines.validation.days', 'Pick at least one day'));
        if (steps.some(s => s.type === 'setConfig' && (!s.key.trim() || !s.section.trim()))) return setError(t('routines.validation.configKey', 'Fill in the key and section of every config change'));
        onSave({ ...initial, name: name.trim(), steps, ...scheduleToCron(schedule) }).catch(err => setError(String(err)));
    };

    return (
        <Modal
            title={initial.id ? t('routines.editTitle', 'Edit routine') : t('routines.newTitle', 'New routine')}
            onClose={onCancel}
            error={error}
            footer={<>
                <button onClick={onCancel} className="px-4 py-2 rounded-lg text-body text-ink-dim hover:bg-raised">{t('common.cancel', 'Cancel')}</button>
                <button onClick={submit} className="px-4 py-2 rounded-lg text-body font-semibold bg-accent hover:brightness-110 text-canvas">{t('common.save', 'Save')}</button>
            </>}
        >
            <div>
                <label className="text-small font-semibold text-ink-dim">{t('routines.fields.name', 'Name')}</label>
                <input value={name} onChange={e => setName(e.target.value)} className={cn(inputCls, "mt-1")} placeholder={t('routines.fields.namePlaceholder', 'e.g. Weekend 3x XP event')} />
            </div>
            <div>
                <label className="text-small font-semibold text-ink-dim flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" /> {t('routines.fields.when', 'When')}</label>
                <div className="mt-2"><ScheduleEditor schedule={schedule} onChange={setSchedule} /></div>
            </div>
            <div>
                <label className="text-small font-semibold text-ink-dim flex items-center gap-1.5"><ListOrdered className="w-3.5 h-3.5" /> {t('routines.fields.steps', 'Steps (run in order)')}</label>
                <div className="mt-2"><StepsEditor steps={steps} onChange={setSteps} /></div>
            </div>
        </Modal>
    );
}

// ────────────────────────────────────────────────────────────────────────────────
// Templates: generate one or two ready-made routines from a few questions

type TemplateKind = 'hours' | 'maintenance' | 'event';

interface ConfigChange { key: string; section: string; file: 'GameUserSettings' | 'Game'; eventValue: string; normalValue: string }

export function TemplateWizard({ serverId, onCancel, onCreate }: { serverId: number; onCancel: () => void; onCreate: (r: Routine[]) => Promise<void> }) {
    const { t } = useTranslation();
    const configKeys = useConfigKeys();
    const [kind, setKind] = useState<TemplateKind>('hours');
    const [error, setError] = useState('');
    const [days, setDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
    const [openTime, setOpenTime] = useState('18:00');
    const [closeTime, setCloseTime] = useState('23:00');
    const [warnings, setWarnings] = useState('15, 10, 5, 1');
    const [withBackup, setWithBackup] = useState(true);
    const [withUpdate, setWithUpdate] = useState(true);
    const [eventName, setEventName] = useState('');
    const [eventMode, setEventMode] = useState<'weekly' | 'date'>('weekly');
    const [startDays, setStartDays] = useState<number[]>([5]);
    const [endDays, setEndDays] = useState<number[]>([1]);
    const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [endDate, setEndDate] = useState(() => new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));
    const [changes, setChanges] = useState<ConfigChange[]>([
        { key: 'XPMultiplier', section: 'ServerSettings', file: 'GameUserSettings', eventValue: '3', normalValue: '1' },
    ]);

    const warnList = parseMinuteList(warnings);
    const lead = warnList[0] ?? 0;
    const countdown = (message: string): RoutineStep[] => warnList.length ? [{ type: 'countdown', minutes: warnList, message }] : [];

    // Start the countdown early so the action happens exactly at the chosen time
    const weeklyAt = (d: number[], time: string, back: number) => {
        const s = shiftWeeklyBack(d, time, back);
        return scheduleToCron({ kind: 'weekly', days: s.days, time: s.time });
    };
    const dateAt = (date: string, time: string, back: number) => {
        const dt = new Date(`${date}T${time}:00`);
        dt.setMinutes(dt.getMinutes() - back);
        const pad = (n: number) => String(n).padStart(2, '0');
        return scheduleToCron({ kind: 'date', date: `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`, time: `${pad(dt.getHours())}:${pad(dt.getMinutes())}` });
    };
    const base = (name: string, cron: { cronExpression: string; runOnce: boolean }, steps: RoutineStep[]): Routine =>
        ({ id: 0, serverId, name, enabled: true, steps, ...cron });

    const build = (): Routine[] | string => {
        if (kind === 'hours') {
            if (!days.length) return t('routines.validation.days', 'Pick at least one day');
            return [
                base(t('routines.templates.openName', { time: openTime, defaultValue: 'Open server ({{time}})' }), weeklyAt(days, openTime, 0), [{ type: 'start' }]),
                base(t('routines.templates.closeName', { time: closeTime, defaultValue: 'Close server ({{time}})' }), weeklyAt(days, closeTime, lead), [
                    ...countdown(t('routines.templates.closeMessage', 'The server closes in {minutes} minute(s)! Find a safe place.')),
                    { type: 'saveWorld' }, { type: 'stop' },
                ]),
            ];
        }
        if (kind === 'maintenance') {
            if (!days.length) return t('routines.validation.days', 'Pick at least one day');
            return [base(t('routines.templates.maintenanceName', { time: closeTime, defaultValue: 'Maintenance ({{time}})' }), weeklyAt(days, closeTime, lead), [
                ...countdown(t('routines.templates.maintenanceMessage', 'Maintenance in {minutes} minute(s). The server will be back shortly.')),
                { type: 'saveWorld' }, { type: 'stop' },
                ...(withBackup ? [{ type: 'backup' } as RoutineStep] : []),
                ...(withUpdate ? [{ type: 'updateServer' } as RoutineStep] : []),
                { type: 'start' },
            ])];
        }
        // event
        const name = eventName.trim() || t('routines.templates.eventDefaultName', 'Event');
        const valid = changes.filter(c => c.key.trim());
        if (!valid.length) return t('routines.validation.eventChanges', 'Add at least one config change for the event');
        if (eventMode === 'weekly' && (!startDays.length || !endDays.length)) return t('routines.validation.days', 'Pick at least one day');
        const setAll = (field: 'eventValue' | 'normalValue'): RoutineStep[] =>
            valid.map(c => ({ type: 'setConfig', file: c.file, section: c.section, key: c.key, value: c[field] }));
        const startCron = eventMode === 'weekly' ? weeklyAt(startDays, openTime, lead) : dateAt(startDate, openTime, lead);
        const endCron = eventMode === 'weekly' ? weeklyAt(endDays, closeTime, lead) : dateAt(endDate, closeTime, lead);
        return [
            base(t('routines.templates.eventStartName', { name, defaultValue: '{{name}} — start' }), startCron, [
                ...countdown(t('routines.templates.eventStartMessage', { name, defaultValue: 'Restarting in {minutes} minute(s) to start {{name}}!' })),
                { type: 'saveWorld' }, { type: 'stop' }, ...setAll('eventValue'), { type: 'start' },
            ]),
            base(t('routines.templates.eventEndName', { name, defaultValue: '{{name}} — end' }), endCron, [
                ...countdown(t('routines.templates.eventEndMessage', { name, defaultValue: '{{name}} ends in {minutes} minute(s). Restarting with normal rates.' })),
                { type: 'saveWorld' }, { type: 'stop' }, ...setAll('normalValue'), { type: 'start' },
            ]),
        ];
    };

    const submit = () => {
        const result = build();
        if (typeof result === 'string') return setError(result);
        onCreate(result).catch(err => setError(String(err)));
    };

    const kinds: { kind: TemplateKind; icon: typeof Play; title: string; desc: string }[] = [
        { kind: 'hours', icon: Clock, title: t('routines.templates.hours', 'Opening hours'), desc: t('routines.templates.hoursDesc', 'Server online only between two times.') },
        { kind: 'maintenance', icon: Wrench, title: t('routines.templates.maintenance', 'Maintenance'), desc: t('routines.templates.maintenanceDesc', 'Warn, save, stop, backup, update and start again.') },
        { kind: 'event', icon: Sparkles, title: t('routines.templates.event', 'Event'), desc: t('routines.templates.eventDesc', 'Change config values for a period, then restore them.') },
    ];

    const timeInput = (value: string, set: (v: string) => void) => (
        <input type="time" value={value} onChange={e => set(e.target.value)} className={cn(inputCls, "w-32")} />
    );

    return (
        <Modal
            title={t('routines.templates.title', 'Create from template')}
            onClose={onCancel}
            error={error}
            footer={<>
                <button onClick={onCancel} className="px-4 py-2 rounded-lg text-body text-ink-dim hover:bg-raised">{t('common.cancel', 'Cancel')}</button>
                <button onClick={submit} className="px-4 py-2 rounded-lg text-body font-semibold bg-accent hover:brightness-110 text-canvas">{t('routines.templates.create', 'Create routines')}</button>
            </>}
        >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {kinds.map(k => {
                    const Icon = k.icon;
                    return (
                        <button key={k.kind} onClick={() => setKind(k.kind)} className={cn("text-left p-3 rounded-lg border", kind === k.kind ? "border-accent bg-raised" : "border-line bg-raised")}>
                            <div className="flex items-center gap-2 text-body font-bold text-ink"><Icon className="w-4 h-4 text-accent" /> {k.title}</div>
                            <p className="text-tiny text-ink-dim mt-1 leading-snug">{k.desc}</p>
                        </button>
                    );
                })}
            </div>

            {kind !== 'event' && (
                <div className="space-y-3">
                    <DayPicker days={days} onChange={setDays} />
                    <div className="flex flex-wrap items-center gap-3 text-body text-ink-dim">
                        {kind === 'hours' && <>{t('routines.templates.opensAt', 'Opens at')} {timeInput(openTime, setOpenTime)}</>}
                        {kind === 'hours' ? t('routines.templates.closesAt', 'closes at') : t('routines.templates.stopsAt', 'Stops at')} {timeInput(closeTime, setCloseTime)}
                    </div>
                    {kind === 'maintenance' && (
                        <div className="flex gap-4 text-body text-ink-dim">
                            <label className="flex items-center gap-2"><input type="checkbox" checked={withBackup} onChange={e => setWithBackup(e.target.checked)} className="" /> {t('routines.steps.backup', 'Backup')}</label>
                            <label className="flex items-center gap-2"><input type="checkbox" checked={withUpdate} onChange={e => setWithUpdate(e.target.checked)} className="" /> {t('routines.steps.updateServer', 'Update server (SteamCMD)')}</label>
                        </div>
                    )}
                </div>
            )}

            {kind === 'event' && (
                <div className="space-y-4">
                    <input value={eventName} onChange={e => setEventName(e.target.value)} className={inputCls} placeholder={t('routines.templates.eventNamePlaceholder', 'Event name (e.g. Weekend 3x)')} />
                    <div className="flex gap-1.5">
                        {(['weekly', 'date'] as const).map(m => (
                            <button key={m} onClick={() => setEventMode(m)} className={cn("px-3 py-1.5 rounded-lg text-small font-semibold border", eventMode === m ? "bg-accent border-accent text-canvas" : "bg-raised border-line text-ink-dim")}>
                                {m === 'weekly' ? t('routines.templates.everyWeek', 'Every week') : t('routines.templates.onceDates', 'Once (specific dates)')}
                            </button>
                        ))}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <div className="text-small font-semibold text-ink-dim">{t('routines.templates.starts', 'Starts')}</div>
                            {eventMode === 'weekly' ? <DayPicker days={startDays} onChange={setStartDays} /> : <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className={cn(inputCls, "w-44")} />}
                            {timeInput(openTime, setOpenTime)}
                        </div>
                        <div className="space-y-2">
                            <div className="text-small font-semibold text-ink-dim">{t('routines.templates.ends', 'Ends')}</div>
                            {eventMode === 'weekly' ? <DayPicker days={endDays} onChange={setEndDays} /> : <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className={cn(inputCls, "w-44")} />}
                            {timeInput(closeTime, setCloseTime)}
                        </div>
                    </div>
                    <div className="space-y-2">
                        <div className="grid grid-cols-[1fr_6rem_6rem_2rem] gap-2 text-tiny font-bold text-ink-dim">
                            <span>{t('routines.fields.key', 'INI key (e.g. XPMultiplier)')}</span>
                            <span>{t('routines.templates.duringEvent', 'During')}</span>
                            <span>{t('routines.templates.afterEvent', 'After')}</span>
                            <span />
                        </div>
                        {changes.map((c, i) => (
                            <div key={i} className="grid grid-cols-[1fr_6rem_6rem_2rem] gap-2">
                                <input
                                    list="routine-config-keys-tpl"
                                    value={c.key}
                                    onChange={e => {
                                        const known = configKeys.find(k => k.key.toLowerCase() === e.target.value.toLowerCase());
                                        setChanges(changes.map((x, j) => j !== i ? x : known ? { ...x, key: known.key, section: known.section, file: known.file } : { ...x, key: e.target.value }));
                                    }}
                                    className={cn(inputCls, "font-code")}
                                />
                                <input value={c.eventValue} onChange={e => setChanges(changes.map((x, j) => j === i ? { ...x, eventValue: e.target.value } : x))} className={cn(inputCls, "font-code")} />
                                <input value={c.normalValue} onChange={e => setChanges(changes.map((x, j) => j === i ? { ...x, normalValue: e.target.value } : x))} className={cn(inputCls, "font-code")} />
                                <button onClick={() => setChanges(changes.filter((_, j) => j !== i))} className="text-ink-dim hover:text-state-err"><Trash2 className="w-4 h-4" /></button>
                            </div>
                        ))}
                        <datalist id="routine-config-keys-tpl">
                            {configKeys.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}
                        </datalist>
                        <button onClick={() => setChanges([...changes, { key: '', section: 'ServerSettings', file: 'GameUserSettings', eventValue: '', normalValue: '' }])} className="text-small text-accent hover:underline flex items-center gap-1">
                            <Plus className="w-3.5 h-3.5" /> {t('routines.templates.addChange', 'Add value')}
                        </button>
                    </div>
                </div>
            )}

            <div>
                <label className="text-small font-semibold text-ink-dim">{t('routines.templates.warnings', 'Player warnings (minutes before)')}</label>
                <input value={warnings} onChange={e => setWarnings(e.target.value)} className={cn(inputCls, "mt-1 font-code")} placeholder="15, 10, 5, 1" />
                <p className="text-tiny text-ink-dim mt-1">
                    {t('routines.templates.warningsHelp', { minutes: lead, defaultValue: 'Warnings start {{minutes}} min earlier so the stop happens exactly at the chosen time.' })}
                </p>
            </div>
        </Modal>
    );
}
