import { describe, it, expect } from 'vitest';
import { parsePluginReply } from '../worldInfo';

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
