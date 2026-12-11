// Line-level changes between two INI texts, per section, ignoring order, blank lines and comments.
// INI order rarely matters, so a multiset compare reads better than a positional diff here.
export interface IniChange {
    section: string;
    line: string;
    kind: 'added' | 'removed';
}

function lines(text: string): Map<string, number> {
    const counts = new Map<string, number>();
    let section = '';
    for (const raw of text.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line || line.startsWith(';') || line.startsWith('#')) continue;
        if (line.startsWith('[') && line.endsWith(']')) {
            section = line;
            continue;
        }
        const id = `${section}\u0000${line}`;
        counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
}

export function diffIni(before: string, after: string): IniChange[] {
    const a = lines(before);
    const b = lines(after);
    const changes: IniChange[] = [];
    const add = (from: Map<string, number>, to: Map<string, number>, kind: IniChange['kind']) => {
        for (const [id, n] of to) {
            const [section, line] = id.split('\u0000');
            for (let i = from.get(id) ?? 0; i < n; i++) changes.push({ section, line, kind });
        }
    };
    add(a, b, 'added');
    add(b, a, 'removed');
    return changes.sort((x, y) => x.section.localeCompare(y.section) || x.line.localeCompare(y.line));
}
