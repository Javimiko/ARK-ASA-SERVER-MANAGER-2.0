import { describe, it, expect } from 'vitest';
import { bestMatch, parseModLines } from '../mods';

describe('parseModLines', () => {
    it('splits names and IDs, skipping blanks and duplicates', () => {
        const text = '927084\n\n  Super Structures \nhttps://www.curseforge.com/ark-survival-ascended/mods/foo/929420\nsuper structures\n927084\nMod 931877';
        expect(parseModLines(text)).toEqual([
            { text: '927084', id: '927084' },
            { text: 'Super Structures' },
            { text: 'https://www.curseforge.com/ark-survival-ascended/mods/foo/929420', id: '929420' },
            { text: 'Mod 931877', id: '931877' },
        ]);
    });

    it('treats names with numbers as names', () => {
        expect(parseModLines('Dino Storage v2 2024')).toEqual([{ text: 'Dino Storage v2 2024' }]);
    });
});

describe('bestMatch', () => {
    const results = [{ id: '1', name: 'Awesome Spyglass Plus' }, { id: '2', name: 'Awesome Spyglass!' }, { id: '3', name: 'awesome spyglass' }];

    it('prefers the exact name', () => {
        expect(bestMatch(' Awesome Spyglass ', results)?.id).toBe('3');
    });

    it('falls back to the first result, or nothing', () => {
        expect(bestMatch('spyglass', results)?.id).toBe('1');
        expect(bestMatch('x', [])).toBeUndefined();
    });
});
