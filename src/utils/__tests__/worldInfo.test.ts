import { describe, it, expect } from 'vitest';
import { addTrails, parsePluginReply, type WorldPlayer } from '../worldInfo';

describe('parsePluginReply', () => {
    it('reads the plugin JSON', () => {
        expect(parsePluginReply('{"players":[],"wild":3,"tamed":1}\n')).toEqual({ kind: 'ok', data: { players: [], wild: 3, tamed: 1 } });
    });

    it('passes the plugin error on', () => {
        expect(parsePluginReply('{"error":"offset missing"}')).toEqual({ kind: 'error', message: 'offset missing' });
    });

    it('treats ARK text replies and empty answers as no plugin', () => {
        expect(parsePluginReply('Server received, But no response!! ')).toEqual({ kind: 'missing' });
        expect(parsePluginReply(null)).toEqual({ kind: 'missing' });
        expect(parsePluginReply('{broken')).toEqual({ kind: 'missing' });
    });
});

const at = (eosId: string, lat?: number, lon?: number, dead = false): WorldPlayer => ({ name: eosId, eosId, tribeId: 0, dead, lat, lon });

describe('addTrails', () => {
    it('appends new positions, skips repeats and keeps the last N', () => {
        let trails = addTrails({}, [at('a', 10, 20)], 2);
        trails = addTrails(trails, [at('a', 10, 20)], 2);
        expect(trails.a).toEqual([[10, 20]]);
        trails = addTrails(trails, [at('a', 11, 20)], 2);
        trails = addTrails(trails, [at('a', 12, 20)], 2);
        expect(trails.a).toEqual([[11, 20], [12, 20]]);
    });

    it('drops players who left, died or have no position', () => {
        const trails = addTrails({ a: [[1, 1]], b: [[2, 2]], c: [[3, 3]] }, [at('b', 2, 2, true), at('c')]);
        expect(trails).toEqual({});
    });
});
