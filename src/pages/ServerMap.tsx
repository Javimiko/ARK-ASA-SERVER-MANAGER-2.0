import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { ImagePlus, Maximize, Minus, Plus, Trash2 } from 'lucide-react';
import type { Server } from '../types';
import { getServerHealth, getSystemInfo, rconCommand } from '../utils/tauri';
import { addTrails, getMapImage, parsePluginReply, removeMapImage, setMapImage, type PluginReply, type SpeciesCount, type Trails, type WorldInfo, type WorldPlayer } from '../utils/worldInfo';
import { Button, IconButton } from '../ui/Button';
import { Meter } from '../ui/Meter';
import { cn } from '../utils/helpers';

const LIVE = new Set(['running', 'online', 'restarting']);
const GRID = [10, 20, 30, 40, 50, 60, 70, 80, 90];
const MAX_ZOOM = 8;

const plugin = async <T,>(serverId: number, command: string) => parsePluginReply<T>((await rconCommand(serverId, command)).data);

/** Live map of a server: players on the in-game map, load and creatures. Positions come from the WorldInfo plugin. */
export default function ServerMap({ server }: { server: Server }) {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const live = LIVE.has(server.status);
    const worldKey = ['world-info', server.id];
    // Each poll also extends the players' trails, kept with the reply in the query cache.
    const world = useQuery({
        queryKey: worldKey,
        queryFn: async (): Promise<{ reply: PluginReply<WorldInfo>; trails: Trails }> => {
            const reply = await plugin<WorldInfo>(server.id, 'worldinfo');
            const prev = qc.getQueryData<{ trails: Trails }>(worldKey)?.trails ?? {};
            return { reply, trails: reply.kind === 'ok' ? addTrails(prev, reply.data.players) : prev };
        },
        enabled: live,
        refetchInterval: 5000,
    });
    const reply = world.data?.reply;
    const species = useQuery({ queryKey: ['world-species', server.id], queryFn: () => plugin<{ species: SpeciesCount[] }>(server.id, 'worldinfo.species'), enabled: live && reply?.kind === 'ok', refetchInterval: 30000 });
    const health = useQuery({ queryKey: ['server-health', server.id], queryFn: () => getServerHealth(server.id), enabled: live, refetchInterval: 5000 });
    const system = useQuery({ queryKey: ['system-info'], queryFn: getSystemInfo, staleTime: 60000 });
    const [selected, setSelected] = useState<string | null>(null);

    const info = reply?.kind === 'ok' ? reply.data : null;
    const players = info?.players ?? [];
    const memoryGb = (health.data?.memoryMb ?? 0) / 1024;

    return (
        <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <section aria-label={t('mapView.map', 'Map')} className="rounded-lg border border-line bg-surface p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold">{server.config.mapName}</h2>
                    <MapImagePicker map={server.config.mapName} />
                </div>
                <GameMap map={server.config.mapName} players={players} trails={world.data?.trails ?? {}} selected={selected} onSelect={setSelected} />
                {!live && <p className="mt-3 text-ink-dim">{t('mapView.stopped', 'Start the server to see players on the map.')}</p>}
                {live && reply?.kind === 'missing' && (
                    <p className="mt-3 text-ink-dim">
                        {t('mapView.noPlugin', 'The server does not answer the worldinfo command. Install the WorldInfo plugin (AsaApi) to see players and creatures; CPU and RAM work without it.')}
                    </p>
                )}
                {live && reply?.kind === 'error' && (
                    <p className="mt-3 text-state-err">{t('mapView.pluginError', { message: reply.message, defaultValue: 'The WorldInfo plugin failed: {{message}}' })}</p>
                )}
                {live && world.isError && <p className="mt-3 text-state-err">{t('mapView.rconError', { message: String(world.error), defaultValue: 'No answer over RCON: {{message}}' })}</p>}
            </section>

            <div className="flex flex-col gap-4">
                <section className="rounded-lg border border-line bg-surface p-4">
                    <h2 className="mb-3 font-semibold">{t('mapView.load', 'Load')}</h2>
                    <div className="flex flex-col gap-3">
                        <Meter label="CPU" ratio={live ? (health.data?.cpuPercent ?? 0) / 100 : 0} value={live && health.data ? `${health.data.cpuPercent.toFixed(0)} %` : '–'} />
                        <Meter label="RAM" ratio={system.data?.ramTotal ? memoryGb / system.data.ramTotal : 0}
                            value={live && health.data ? `${memoryGb.toFixed(1)} GB` : '–'} />
                    </div>
                    <dl className="mt-3 text-small">
                        <Stat label={t('mapView.players', 'Players')} value={info ? players.length : '–'} />
                        <Stat label={t('mapView.wild', 'Wild creatures')} value={info ? info.wild.toLocaleString() : '–'} />
                        <Stat label={t('mapView.tamed', 'Tamed creatures')} value={info ? info.tamed.toLocaleString() : '–'} />
                    </dl>
                </section>

                <section className="rounded-lg border border-line bg-surface p-4">
                    <h2 className="mb-2 font-semibold">{t('mapView.playerList', 'Players')}</h2>
                    {players.length ? (
                        <ul className="text-small">
                            {players.map((p) => (
                                <li key={p.eosId} className="border-b border-line last:border-0">
                                    <button aria-pressed={selected === p.eosId} onClick={() => setSelected(selected === p.eosId ? null : p.eosId)}
                                        className={cn('-mx-2 flex w-[calc(100%+1rem)] justify-between gap-3 rounded px-2 py-1.5 text-left hover:bg-raised', selected === p.eosId && 'bg-raised text-accent')}>
                                        <span className="min-w-0 truncate">{p.name || p.eosId}</span>
                                        <span className="shrink-0 tabular-nums text-ink-dim">
                                            {p.dead ? t('mapView.dead', 'Dead') : p.lat !== undefined ? `${p.lat.toFixed(1)}, ${p.lon?.toFixed(1)}` : '–'}
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : <p className="text-small text-ink-dim">{t('mapView.nobody', 'Nobody online.')}</p>}
                    {players.length > 0 && <p className="mt-2 text-tiny text-ink-dim">{t('mapView.selectHint', 'Pick a player to mark them on the map.')}</p>}
                </section>

                {species.data?.kind === 'ok' && species.data.data.species.length > 0 && <SpeciesTable species={species.data.data.species} />}
            </div>
        </div>
    );
}

function Stat({ label, value }: { label: string; value: string | number }) {
    return (
        <div className="flex justify-between border-b border-line py-1.5 last:border-0">
            <dt className="text-ink-dim">{label}</dt>
            <dd className="tabular-nums">{value}</dd>
        </div>
    );
}

function SpeciesTable({ species }: { species: SpeciesCount[] }) {
    const { t } = useTranslation();
    const [filter, setFilter] = useState('');
    const shown = species.filter((s) => s.name.toLowerCase().includes(filter.toLowerCase()));
    return (
        <section className="rounded-lg border border-line bg-surface p-4">
            <h2 className="mb-2 font-semibold">{t('mapView.species', 'Creatures')}</h2>
            <input type="search" aria-label={t('mapView.speciesFilter', 'Find a species')} placeholder={t('mapView.speciesFilter', 'Find a species')} value={filter} onChange={(e) => setFilter(e.target.value)}
                className="mb-2 h-8 w-full rounded border border-line-strong bg-canvas px-2 text-small text-ink placeholder:text-ink-dim" />
            <div className="max-h-80 overflow-y-auto">
                <table className="w-full text-small">
                    <thead className="sticky top-0 bg-surface text-ink-dim">
                        <tr>
                            <th className="py-1 text-left font-normal">{t('mapView.speciesName', 'Species')}</th>
                            <th className="py-1 text-right font-normal">{t('mapView.speciesWild', 'Wild')}</th>
                            <th className="py-1 text-right font-normal">{t('mapView.speciesTamed', 'Tamed')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((s) => (
                            <tr key={s.name} className={`border-t border-line ${s.wild + s.tamed === 0 ? 'text-ink-dim' : ''}`}>
                                <td className="py-1">{s.name}</td>
                                <td className="py-1 text-right tabular-nums">{s.wild.toLocaleString()}</td>
                                <td className="py-1 text-right tabular-nums">{s.tamed.toLocaleString()}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {!shown.length && <p className="py-2 text-small text-ink-dim">{t('mapView.speciesNone', 'No species match.')}</p>}
            </div>
        </section>
    );
}

function useMapImage(map: string) {
    return useQuery({ queryKey: ['map-image', map], queryFn: async () => (await getMapImage(map)) ?? null, staleTime: Infinity });
}

/** Zoom and offset of the map, as fractions of its size. The offset keeps the map covering the frame. */
type View = { z: number; x: number; y: number };
const clampView = ({ z, x, y }: View): View => {
    const zoom = Math.min(MAX_ZOOM, Math.max(1, z));
    const fit = (v: number) => Math.min(0, Math.max(1 - zoom, v));
    return { z: zoom, x: fit(x), y: fit(y) };
};
/** Zooms by `factor` keeping the point (cx, cy) of the frame, in 0–1, still. */
const zoomAt = (v: View, factor: number, cx = 0.5, cy = 0.5): View => {
    const z = Math.min(MAX_ZOOM, Math.max(1, v.z * factor));
    return clampView({ z, x: cx - ((cx - v.x) * z) / v.z, y: cy - ((cy - v.y) * z) / v.z });
};

/** The in-game map (lat/lon 0–100) with the players on it. The picture is optional: without it a grid stands in. */
function GameMap({ map, players, trails, selected, onSelect }: {
    map: string; players: WorldPlayer[]; trails: Trails; selected: string | null; onSelect: (id: string | null) => void;
}) {
    const { t } = useTranslation();
    const image = useMapImage(map).data;
    const url = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
    useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
    const frame = useRef<HTMLDivElement>(null);
    const drag = useRef<{ px: number; py: number; v: View } | null>(null);
    const [view, setView] = useState<View>({ z: 1, x: 0, y: 0 });

    // React's wheel listener is passive, so it cannot stop the page from scrolling.
    useEffect(() => {
        const el = frame.current;
        if (!el) return;
        const wheel = (e: WheelEvent) => {
            e.preventDefault();
            const r = el.getBoundingClientRect();
            setView((v) => zoomAt(v, e.deltaY < 0 ? 1.25 : 0.8, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
        };
        el.addEventListener('wheel', wheel, { passive: false });
        return () => el.removeEventListener('wheel', wheel);
    }, []);

    const down = (e: ReactPointerEvent) => {
        if (view.z > 1) drag.current = { px: e.clientX, py: e.clientY, v: view };
    };
    const move = (e: ReactPointerEvent) => {
        const d = drag.current;
        if (!d || !frame.current) return;
        // Capture only once it is a drag, so a plain click still reaches the player markers.
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
            if (Math.hypot(e.clientX - d.px, e.clientY - d.py) < 4) return;
            e.currentTarget.setPointerCapture(e.pointerId);
        }
        const r = frame.current.getBoundingClientRect();
        setView(clampView({ ...d.v, x: d.v.x + (e.clientX - d.px) / r.width, y: d.v.y + (e.clientY - d.py) / r.height }));
    };

    const placed = players.filter((p) => !p.dead && p.lat !== undefined && p.lon !== undefined);
    const k = 1 / view.z; // keeps markers and labels the same size on screen
    return (
        <div className="relative mx-auto w-full max-w-[44rem]">
            <div ref={frame} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }}
                className={cn('relative aspect-square w-full touch-none overflow-hidden rounded border border-line bg-canvas', view.z > 1 && 'cursor-grab active:cursor-grabbing')}>
                <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.z})` }}>
                    {url && <img src={url} alt="" draggable={false} className="absolute inset-0 size-full select-none object-fill" />}
                    <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" role="img"
                        aria-label={t('mapView.mapLabel', { count: placed.length, defaultValue: 'Map with {{count}} players' })}>
                        {!url && GRID.map((v) => (
                            <g key={v} className="text-line" stroke="currentColor" strokeWidth={0.15 * k}>
                                <line x1={v} y1={0} x2={v} y2={100} />
                                <line x1={0} y1={v} x2={100} y2={v} />
                                <text x={v + 0.6 * k} y={2.6 * k} fontSize={2 * k} fill="var(--c-ink-dim)" stroke="none">{v}</text>
                                <text x={0.6 * k} y={v - 0.6 * k} fontSize={2 * k} fill="var(--c-ink-dim)" stroke="none">{v}</text>
                            </g>
                        ))}
                        {Object.entries(trails).map(([id, points]) => points.length > 1 && (
                            <polyline key={id} points={points.map(([lat, lon]) => `${lon},${lat}`).join(' ')} fill="none" stroke="var(--c-accent)"
                                strokeWidth={0.35 * k} strokeLinejoin="round" opacity={selected === null || selected === id ? 0.6 : 0.15} />
                        ))}
                        {placed.map((p) => {
                            const on = selected === p.eosId;
                            const faded = selected !== null && !on;
                            return (
                                <g key={p.eosId} transform={`translate(${p.lon} ${p.lat})`} opacity={faded ? 0.4 : 1} className="cursor-pointer"
                                    onClick={() => onSelect(on ? null : p.eosId)}>
                                    <title>{`${p.name}: ${p.lat!.toFixed(1)}, ${p.lon!.toFixed(1)}`}</title>
                                    {on && <circle r={2.6 * k} fill="none" stroke="var(--c-accent)" strokeWidth={0.4 * k} />}
                                    <circle r={(on ? 1.5 : 1.1) * k} fill="var(--c-accent)" stroke="var(--c-canvas)" strokeWidth={0.4 * k} />
                                    <text x={1.8 * k} y={0.7 * k} fontSize={(on ? 2.6 : 2.2) * k} fontWeight={on ? 600 : undefined} fill="var(--c-ink)"
                                        stroke="var(--c-canvas)" strokeWidth={0.5 * k} paintOrder="stroke">{p.name}</text>
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>
            <div className="absolute right-2 top-2 flex flex-col rounded border border-line bg-surface/90">
                <IconButton label={t('mapView.zoomIn', 'Zoom in')} disabled={view.z >= MAX_ZOOM} onClick={() => setView((v) => zoomAt(v, 1.5))}><Plus aria-hidden className="size-4" /></IconButton>
                <IconButton label={t('mapView.zoomOut', 'Zoom out')} disabled={view.z <= 1} onClick={() => setView((v) => zoomAt(v, 1 / 1.5))}><Minus aria-hidden className="size-4" /></IconButton>
                <IconButton label={t('mapView.zoomReset', 'Whole map')} disabled={view.z <= 1} onClick={() => setView({ z: 1, x: 0, y: 0 })}><Maximize aria-hidden className="size-4" /></IconButton>
            </div>
        </div>
    );
}

function MapImagePicker({ map }: { map: string }) {
    const { t } = useTranslation();
    const input = useRef<HTMLInputElement>(null);
    const qc = useQueryClient();
    const has = !!useMapImage(map).data;
    const save = (run: Promise<unknown>) => run.then(() => qc.invalidateQueries({ queryKey: ['map-image', map] })).catch((err) => toast.error(String(err)));

    return (
        <div className="flex gap-2">
            <input ref={input} type="file" accept="image/*" hidden
                onChange={(e) => { const file = e.target.files?.[0]; if (file) save(setMapImage(map, file)); e.target.value = ''; }} />
            <Button icon={<ImagePlus aria-hidden className="size-4" />} onClick={() => input.current?.click()} title={t('mapView.imageHint', 'A picture of the in-game map, from edge to edge (lat and lon 0 to 100)')}>
                {has ? t('mapView.changeImage', 'Change map picture') : t('mapView.addImage', 'Add map picture')}
            </Button>
            {has && (
                <Button variant="ghost" icon={<Trash2 aria-hidden className="size-4" />} onClick={() => save(removeMapImage(map))}>
                    {t('mapView.removeImage', 'Remove picture')}
                </Button>
            )}
        </div>
    );
}
