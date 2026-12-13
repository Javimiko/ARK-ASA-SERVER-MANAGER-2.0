// Replies of the WorldInfo server plugin (AsaApi), read over RCON.

export interface WorldPlayer {
    name: string;
    eosId: string;
    tribeId: number;
    dead: boolean;
    /** In-game map coordinates (0–100); missing for dead players and maps without minimap data. */
    lat?: number;
    lon?: number;
}

export interface WorldInfo {
    players: WorldPlayer[];
    wild: number;
    tamed: number;
}

export interface SpeciesCount {
    name: string;
    wild: number;
    tamed: number;
}

/** Recent positions per player (eosId), oldest first, as [lat, lon]. */
export type Trails = Record<string, [number, number][]>;

/** Adds each living player's position to their trail, keeping the last `keep` points. Players who left are dropped. */
export function addTrails(prev: Trails, players: WorldPlayer[], keep = 60): Trails {
    const next: Trails = {};
    for (const p of players) {
        if (p.dead || p.lat === undefined || p.lon === undefined) continue;
        const trail = prev[p.eosId] ?? [];
        const last = trail[trail.length - 1];
        next[p.eosId] = last && last[0] === p.lat && last[1] === p.lon ? trail : [...trail, [p.lat, p.lon] as [number, number]].slice(-keep);
    }
    return next;
}

/** What a plugin RCON reply means: data, the plugin's own error, or no plugin (ARK answers unknown commands with text). */
export type PluginReply<T> = { kind: 'ok'; data: T } | { kind: 'error'; message: string } | { kind: 'missing' };

export function parsePluginReply<T>(raw: string | null | undefined): PluginReply<T> {
    const text = raw?.trim() ?? '';
    if (!text.startsWith('{')) return { kind: 'missing' };
    try {
        const json = JSON.parse(text);
        return typeof json.error === 'string' ? { kind: 'error', message: json.error } : { kind: 'ok', data: json as T };
    } catch {
        return { kind: 'missing' };
    }
}

// Map pictures the admin picks, kept per map name in IndexedDB (they are too big for localStorage).
const DB = 'map-images';

function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        const open = indexedDB.open(DB, 1);
        open.onupgradeneeded = () => open.result.createObjectStore('images');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
            const req = run(open.result.transaction('images', mode).objectStore('images'));
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        };
    });
}

export const getMapImage = (map: string) => store<Blob | undefined>('readonly', (s) => s.get(map));
export const setMapImage = (map: string, image: Blob) => store('readwrite', (s) => s.put(image, map));
export const removeMapImage = (map: string) => store('readwrite', (s) => s.delete(map));
