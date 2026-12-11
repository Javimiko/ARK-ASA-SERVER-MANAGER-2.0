import type { ModInfo } from '../types';

export interface ModLine {
    text: string;
    /** CurseForge project ID when the line is an ID or a link that holds one. */
    id?: string;
}

// One entry per non-empty line, duplicates removed. Same ID rule as install_mod:
// all digits, or the first run of 4+ digits (links like ".../mods/927084" or "Mod 927084").
export function parseModLines(text: string): ModLine[] {
    const seen = new Set<string>();
    const out: ModLine[] = [];
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) continue;
        const id = /^\d+$/.test(line) ? line : /^(https?:\/\/|mod\s)/i.test(line) ? line.match(/\d{4,}/)?.[0] : undefined;
        const key = id ?? line.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(id ? { text: line, id } : { text: line });
    }
    return out;
}

// Best search result for a typed name: exact name (case-insensitive), else the first result.
export function bestMatch(name: string, results: ModInfo[]): ModInfo | undefined {
    const n = name.trim().toLowerCase();
    return results.find((m) => m.name.trim().toLowerCase() === n) ?? results[0];
}
