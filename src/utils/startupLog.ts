/** Where an ASA server is in its startup, read from ShooterGame.log. */
export type StartupPhase = 'process' | 'mods' | 'loadMods' | 'world' | 'ready';

export interface StartupState {
    phase: StartupPhase;
    /** Mods CurseForge downloaded and installed in this start. */
    downloaded: number;
    /** Mods the server loads, once it says so. */
    loading: number | null;
    /** When the log was opened (ms since epoch, from its first UTC timestamp). */
    startedAt: number | null;
}

const STAMP = /^\[(\d{4})\.(\d{2})\.(\d{2})-(\d{2})\.(\d{2})\.(\d{2})/;

export function parseStartupLog(log: string): StartupState {
    const m = STAMP.exec(log);
    const startedAt = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
    const downloaded = log.match(/LogCFCore: Successfully installed mod/g)?.length ?? 0;
    const loadMatch = /LoadGameMods with (\d+) mods/.exec(log);
    const loading = loadMatch ? Number(loadMatch[1]) : null;
    const phase: StartupPhase = /advertising for join/i.test(log) ? 'ready'
        : /has successfully started!/.test(log) ? 'world'
            : loadMatch ? 'loadMods'
                : /LogCFCore/.test(log) ? 'mods'
                    : 'process';
    return { phase, downloaded, loading, startedAt };
}
