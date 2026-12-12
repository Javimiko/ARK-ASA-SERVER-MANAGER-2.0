import { describe, it, expect } from 'vitest';
import { parseStartupLog } from '../startupLog';

const open = '[2026.12.11-17.05.19:826][  0]Log file open, 12/11/26 18:05:19\n';
const installed = (name: string) => `[2026.12.11-17.05.35:380][400]LogCFCore: Successfully installed mod '${name}' (modId=1, fileId=2)\n`;

describe('parseStartupLog', () => {
    it('starts in the process phase with the log open time', () => {
        expect(parseStartupLog(open)).toEqual({ phase: 'process', downloaded: 0, loading: null, startedAt: Date.UTC(2026, 11, 11, 17, 5, 19) });
    });

    it('counts mod downloads', () => {
        const log = open + '[..]LogCFCore: Warning: Couldn\'t load mods library from disk\n' + installed('A') + installed('B');
        expect(parseStartupLog(log)).toMatchObject({ phase: 'mods', downloaded: 2 });
    });

    it('follows mod loading, world loading and ready', () => {
        let log = open + installed('A') + '[..]UShooterEngine::LoadGameMods with 45 mods\n';
        expect(parseStartupLog(log)).toMatchObject({ phase: 'loadMods', loading: 45, downloaded: 1 });
        log += '[..]Server: "Sabidu" has successfully started!\n';
        expect(parseStartupLog(log).phase).toBe('world');
        log += '[..]Server has completed startup and is now advertising for join. (22.31GB Mem)\n';
        expect(parseStartupLog(log).phase).toBe('ready');
    });

    it('handles an empty log', () => {
        expect(parseStartupLog('')).toEqual({ phase: 'process', downloaded: 0, loading: null, startedAt: null });
    });
});
