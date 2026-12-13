import { describe, it, expect } from 'vitest';
import { diffIni } from '../iniDiff';

describe('diffIni', () => {
    it('reports changed, added and removed lines per section', () => {
        const before = '[ServerSettings]\r\nXPMultiplier=1\r\nServerPVE=True\r\n\r\n[Other]\r\nA=1\r\n';
        const after = '[ServerSettings]\nServerPVE=True\nXPMultiplier=2\nNew=1\n';
        expect(diffIni(before, after)).toEqual([
            { section: '[Other]', line: 'A=1', kind: 'removed' },
            { section: '[ServerSettings]', line: 'New=1', kind: 'added' },
            { section: '[ServerSettings]', line: 'XPMultiplier=1', kind: 'removed' },
            { section: '[ServerSettings]', line: 'XPMultiplier=2', kind: 'added' },
        ]);
    });

    it('ignores order, blank lines and comments but counts repeated keys', () => {
        expect(diffIni('[S]\nB=1\nA=1\n', '; note\n[S]\n\nA=1\nB=1\n')).toEqual([]);
        expect(diffIni('[S]\nP=1\n', '[S]\nP=1\nP=1\n')).toEqual([{ section: '[S]', line: 'P=1', kind: 'added' }]);
    });
});
