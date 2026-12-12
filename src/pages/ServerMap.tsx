import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { ImagePlus, Trash2 } from 'lucide-react';
import type { Server } from '../types';
import { getServerHealth, getSystemInfo, rconCommand } from '../utils/tauri';
import { getMapImage, parsePluginReply, removeMapImage, setMapImage, type SpeciesCount, type WorldInfo, type WorldPlayer } from '../utils/worldInfo';
import { Button } from '../ui/Button';
import { Meter } from '../ui/Meter';

const LIVE = new Set(['running', 'online', 'restarting']);
const GRID = [10, 20, 30, 40, 50, 60, 70, 80, 90];

const plugin = async <T,>(serverId: number, command: string) => parsePluginReply<T>((await rconCommand(serverId, command)).data);

/** Live map of a server: players on the in-game map, load and creatures. Positions come from the WorldInfo plugin. */
export default function ServerMap({ server }: { server: Server }) {
    const { t } = useTranslation();
    const live = LIVE.has(server.status);
    const world = useQuery({ queryKey: ['world-info', server.id], queryFn: () => plugin<WorldInfo>(server.id, 'worldinfo'), enabled: live, refetchInterval: 5000 });
    const species = useQuery({ queryKey: ['world-species', server.id], queryFn: () => plugin<{ species: SpeciesCount[] }>(server.id, 'worldinfo.species'), enabled: live && world.data?.kind === 'ok', refetchInterval: 30000 });
    const health = useQuery({ queryKey: ['server-health', server.id], queryFn: () => getServerHealth(server.id), enabled: live, refetchInterval: 5000 });
    const system = useQuery({ queryKey: ['system-info'], queryFn: getSystemInfo, staleTime: 60000 });

    const info = world.data?.kind === 'ok' ? world.data.data : null;
    const players = info?.players ?? [];
    const memoryGb = (health.data?.memoryMb ?? 0) / 1024;

    return (
        <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <section aria-label={t('mapView.map', 'Map')} className="rounded-lg border border-line bg-surface p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold">{server.config.mapName}</h2>
                    <MapImagePicker map={server.config.mapName} />
                </div>
                <GameMap map={server.config.mapName} players={players} />
                {!live && <p className="mt-3 text-ink-dim">{t('mapView.stopped', 'Start the server to see players on the map.')}</p>}
                {live && world.data?.kind === 'missing' && (
                    <p className="mt-3 text-ink-dim">
                        {t('mapView.noPlugin', 'The server does not answer the worldinfo command. Install the WorldInfo plugin (AsaApi) to see players and creatures; CPU and RAM work without it.')}
                    </p>
                )}
                {live && world.data?.kind === 'error' && (
                    <p className="mt-3 text-state-err">{t('mapView.pluginError', { message: world.data.message, defaultValue: 'The WorldInfo plugin failed: {{message}}' })}</p>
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
                                <li key={p.eosId} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                                    <span className="min-w-0 truncate">{p.name || p.eosId}</span>
                                    <span className="shrink-0 tabular-nums text-ink-dim">
                                        {p.dead ? t('mapView.dead', 'Dead') : p.lat !== undefined ? `${p.lat.toFixed(1)}, ${p.lon?.toFixed(1)}` : '–'}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    ) : <p className="text-small text-ink-dim">{t('mapView.nobody', 'Nobody online.')}</p>}
                </section>

                {species.data?.kind === 'ok' && species.data.data.species.length > 0 && (
                    <section className="rounded-lg border border-line bg-surface p-4">
                        <h2 className="mb-2 font-semibold">{t('mapView.species', 'Most common creatures')}</h2>
                        <table className="w-full text-small">
                            <thead className="text-ink-dim">
                                <tr>
                                    <th className="py-1 text-left font-normal">{t('mapView.speciesName', 'Species')}</th>
                                    <th className="py-1 text-right font-normal">{t('mapView.speciesWild', 'Wild')}</th>
                                    <th className="py-1 text-right font-normal">{t('mapView.speciesTamed', 'Tamed')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {species.data.data.species.slice(0, 15).map((s) => (
                                    <tr key={s.name} className="border-t border-line">
                                        <td className="py-1">{s.name}</td>
                                        <td className="py-1 text-right tabular-nums">{s.wild.toLocaleString()}</td>
                                        <td className="py-1 text-right tabular-nums">{s.tamed.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}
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

function useMapImage(map: string) {
    return useQuery({ queryKey: ['map-image', map], queryFn: async () => (await getMapImage(map)) ?? null, staleTime: Infinity });
}

/** The in-game map (lat/lon 0–100) with the players on it. The picture is optional: without it a grid stands in. */
function GameMap({ map, players }: { map: string; players: WorldPlayer[] }) {
    const { t } = useTranslation();
    const image = useMapImage(map).data;
    const url = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
    useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

    const placed = players.filter((p) => !p.dead && p.lat !== undefined && p.lon !== undefined);
    return (
        <div className="relative mx-auto aspect-square w-full max-w-[44rem] overflow-hidden rounded border border-line bg-canvas">
            {url && <img src={url} alt="" className="absolute inset-0 size-full object-fill" />}
            <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" role="img"
                aria-label={t('mapView.mapLabel', { count: placed.length, defaultValue: 'Map with {{count}} players' })}>
                {!url && GRID.map((v) => (
                    <g key={v} className="text-line" stroke="currentColor" strokeWidth={0.15}>
                        <line x1={v} y1={0} x2={v} y2={100} />
                        <line x1={0} y1={v} x2={100} y2={v} />
                        <text x={v + 0.6} y={2.6} fontSize={2} fill="var(--c-ink-dim)" stroke="none">{v}</text>
                        <text x={0.6} y={v - 0.6} fontSize={2} fill="var(--c-ink-dim)" stroke="none">{v}</text>
                    </g>
                ))}
                {placed.map((p) => (
                    <g key={p.eosId} transform={`translate(${p.lon} ${p.lat})`}>
                        <title>{`${p.name}: ${p.lat!.toFixed(1)}, ${p.lon!.toFixed(1)}`}</title>
                        <circle r={1.1} fill="var(--c-accent)" stroke="var(--c-canvas)" strokeWidth={0.4} />
                        <text x={1.8} y={0.7} fontSize={2.2} fill="var(--c-ink)" stroke="var(--c-canvas)" strokeWidth={0.5} paintOrder="stroke">{p.name}</text>
                    </g>
                ))}
            </svg>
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
