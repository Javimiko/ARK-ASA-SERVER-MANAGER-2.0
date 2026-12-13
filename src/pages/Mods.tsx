import { useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import type { ModInfo } from '../types';
import { useServerStore } from '../stores/serverStore';
import { getInstalledMods, installMod, searchMods } from '../utils/tauri';
import { bestMatch, parseModLines, type ModLine } from '../utils/mods';
import { Button } from '../ui/Button';
import ModBrowser from '../components/mods/ModBrowser';
import { cn } from '../utils/helpers';

interface Row {
    line: ModLine;
    status: 'id' | 'searching' | 'found' | 'notFound' | 'error';
    results: ModInfo[];
    /** ID of the mod to add; empty skips the line. */
    pick: string;
    error?: string;
}

interface Summary { added: number; skipped: number; failed: string[] }

const SELECT = 'h-8 w-full rounded border border-line-strong bg-canvas px-2 text-ink';

// Mods: browse CurseForge, or add many at once by name or ID, to one or more servers.
export default function Mods() {
    const { t } = useTranslation();
    const uid = useId();
    const qc = useQueryClient();
    const servers = useServerStore((s) => s.servers);
    const [params] = useSearchParams();
    const [text, setText] = useState('');
    const [rows, setRows] = useState<Row[]>([]);
    const [targets, setTargets] = useState(() => new Set(params.get('server') ? [Number(params.get('server'))] : []));
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [summary, setSummary] = useState<Summary | null>(null);
    const search = useRef(0);
    const [tab, setTab] = useState<'browse' | 'bulk'>(params.get('tab') === 'bulk' ? 'bulk' : 'browse');

    const searching = rows.some((r) => r.status === 'searching');
    // One entry per mod (a name and an ID can point to the same one); the first line wins.
    const chosen = rows.filter((r, i) => r.pick && rows.findIndex((x) => x.pick === r.pick) === i);

    const setRow = (i: number, patch: Partial<Row>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));

    const find = async () => {
        const run = ++search.current;
        const lines = parseModLines(text);
        setSummary(null);
        setRows(lines.map((line) => (line.id
            ? { line, status: 'id', results: [], pick: line.id }
            : { line, status: 'searching', results: [], pick: '' })));
        // One search at a time keeps CurseForge from rate limiting us.
        for (const [i, line] of lines.entries()) {
            if (line.id) continue;
            try {
                const results = (await searchMods(line.text, 'ASA')).slice(0, 8);
                if (run !== search.current) return;
                setRow(i, { results, pick: bestMatch(line.text, results)?.id ?? '', status: results.length ? 'found' : 'notFound' });
            } catch (err) {
                if (run !== search.current) return;
                setRow(i, { status: 'error', error: String(err) });
            }
        }
    };

    const add = async () => {
        const mods = chosen.map((r) => r.results.find((m) => m.id === r.pick) ?? { id: r.pick, name: `Mod ${r.pick}` });
        const picked = servers.filter((s) => targets.has(s.id));
        const result: Summary = { added: 0, skipped: 0, failed: [] };
        setSummary(null);
        setProgress({ done: 0, total: mods.length * picked.length });
        let done = 0;
        for (const server of picked) {
            // Reinstalling would reset the mod's on/off state and load order, so skip mods the server has.
            const have = new Set((await getInstalledMods(server.id).catch(() => [])).map((m) => m.id));
            for (const mod of mods) {
                if (have.has(mod.id)) {
                    result.skipped++;
                } else {
                    try {
                        await installMod(server.id, mod);
                        result.added++;
                    } catch (err) {
                        result.failed.push(`${server.name}: ${mod.name}: ${err}`);
                    }
                }
                setProgress({ done: ++done, total: mods.length * picked.length });
            }
        }
        qc.invalidateQueries({ queryKey: ['installed-mods'] });
        setProgress(null);
        setSummary(result);
    };

    const toggle = (id: number, on: boolean) => setTargets((prev) => {
        const next = new Set(prev);
        if (on) next.add(id); else next.delete(id);
        return next;
    });

    const status = (r: Row) => {
        if (r.pick && !chosen.includes(r)) return t('modsView.duplicate', { line: rows.findIndex((x) => x.pick === r.pick) + 1, defaultValue: 'Same mod as line {{line}}' });
        if (r.status === 'searching') return t('modsView.searching', 'Searching…');
        if (r.status === 'notFound') return t('modsView.notFound', 'Not found on CurseForge');
        if (r.status === 'error') return r.error;
        if (r.status === 'id') return t('modsView.byId', 'Added by ID; the name comes from CurseForge');
        const pick = r.results.find((m) => m.id === r.pick);
        if (!pick) return t('modsView.skipped', 'Skipped');
        return pick.name.trim().toLowerCase() === r.line.text.toLowerCase() ? t('modsView.exact', 'Exact match') : t('modsView.check', 'Closest match, check it');
    };

    return (
        <div className="shell font-ui text-body text-ink">
            <h1 className="text-2xl font-semibold">{t('modsView.pageTitle', 'Mods')}</h1>
            <div role="group" aria-label={t('modsView.mode', 'Mode')} className="mt-4 flex gap-1">
                <Button variant={tab === 'browse' ? 'secondary' : 'ghost'} aria-pressed={tab === 'browse'} onClick={() => setTab('browse')}>{t('modsView.browse', 'Browse CurseForge')}</Button>
                <Button variant={tab === 'bulk' ? 'secondary' : 'ghost'} aria-pressed={tab === 'bulk'} onClick={() => setTab('bulk')}>{t('modsView.bulk', 'Add a list')}</Button>
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
                {tab === 'browse' ? <ModBrowser targets={servers.filter((s) => targets.has(s.id))} /> : (
                <section className="rounded-lg border border-line bg-surface p-4">
                    <p className="mb-3 max-w-prose text-ink-dim">
                        {t('modsView.intro', 'Paste mod names, CurseForge IDs or links, one per line. Names are looked up on CurseForge; check each match, pick the servers and add them all at once.')}
                    </p>
                    <label htmlFor={`${uid}-list`} className="font-semibold">{t('modsView.list', 'Mods')}</label>
                    <textarea id={`${uid}-list`} rows={8} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
                        placeholder={'Super Structures\n929420\nhttps://www.curseforge.com/ark-survival-ascended/mods/…'}
                        className="mt-2 block w-full rounded border border-line-strong bg-canvas p-2 font-code text-small text-ink placeholder:text-ink-dim" />
                    <Button className="mt-3" icon={<Search aria-hidden className="size-4" />} loading={searching} disabled={!text.trim()} onClick={find}>
                        {t('modsView.find', 'Find mods')}
                    </Button>
                </section>
                )}

                <fieldset className="self-start rounded-lg border border-line bg-surface p-4">
                    <legend className="float-left mb-2 font-semibold">{t('modsView.targets', 'Add to')}</legend>
                    <div className="clear-left">
                        {servers.map((s) => (
                            <label key={s.id} className="flex min-h-8 items-center gap-2">
                                <input type="checkbox" checked={targets.has(s.id)} onChange={(e) => toggle(s.id, e.target.checked)} />
                                {s.name}
                            </label>
                        ))}
                        {servers.length > 1 && (
                            <Button variant="ghost" className="mt-2 -ml-3" onClick={() => setTargets(new Set(targets.size === servers.length ? [] : servers.map((s) => s.id)))}>
                                {targets.size === servers.length ? t('modsView.clearServers', 'Clear') : t('modsView.allServers', 'All servers')}
                            </Button>
                        )}
                    </div>
                </fieldset>
            </div>

            {tab === 'bulk' && rows.length > 0 && (
                <section aria-labelledby={`${uid}-found`} className="mt-4 rounded-lg border border-line bg-surface">
                    <h2 id={`${uid}-found`} className="border-b border-line px-4 py-3 font-semibold">{t('modsView.found', 'Matches')}</h2>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[40rem] text-left">
                            <thead className="text-small text-ink-dim">
                                <tr className="border-b border-line">
                                    <th scope="col" className="w-1/4 px-4 py-2 font-normal">{t('modsView.typed', 'You wrote')}</th>
                                    <th scope="col" className="px-4 py-2 font-normal">{t('modsView.mod', 'Mod to add')}</th>
                                    <th scope="col" className="w-1/4 px-4 py-2 font-normal">{t('modsView.result', 'Result')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((r, i) => (
                                    <tr key={r.line.text} className="border-b border-line last:border-0">
                                        <td className="max-w-0 truncate px-4 py-2 font-code text-small" title={r.line.text}>{r.line.text}</td>
                                        <td className="px-4 py-2">
                                            {r.status === 'id' ? (
                                                <span className="font-code">{r.line.id}</span>
                                            ) : r.results.length ? (
                                                <select className={SELECT} value={r.pick} aria-label={t('modsView.pickFor', { text: r.line.text, defaultValue: 'Mod for {{text}}' })}
                                                    onChange={(e) => setRow(i, { pick: e.target.value })}>
                                                    {r.results.map((m) => (
                                                        <option key={m.id} value={m.id}>{m.name}{m.author ? ` (${m.author})` : ''}, {m.id}</option>
                                                    ))}
                                                    <option value="">{t('modsView.dontAdd', 'Do not add')}</option>
                                                </select>
                                            ) : '–'}
                                        </td>
                                        <td className={cn('px-4 py-2 text-small', r.status === 'error' || r.status === 'notFound' ? 'text-state-err' : 'text-ink-dim')}>{status(r)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
                        <Button variant="primary" loading={!!progress} disabled={searching || !chosen.length || !targets.size} onClick={add}>
                            {t('modsView.addTo', { count: chosen.length, defaultValue: 'Add {{count}} mods' })}
                        </Button>
                        {!targets.size && <span className="text-small text-ink-dim">{t('modsView.pickServers', 'Pick at least one server.')}</span>}
                        {progress && <span className="text-small tabular-nums text-ink-dim">{progress.done}/{progress.total}</span>}
                    </div>
                </section>
            )}

            {tab === 'bulk' && summary && (
                <section aria-live="polite" className="mt-4 rounded-lg border border-line bg-surface p-4">
                    <p>{t('modsView.summary', { added: summary.added, skipped: summary.skipped, defaultValue: 'Added {{added}}. Already installed: {{skipped}}.' })}</p>
                    {summary.failed.length > 0 && (
                        <ul className="mt-2 list-disc pl-5 text-small text-state-err">
                            {summary.failed.map((f) => <li key={f}>{f}</li>)}
                        </ul>
                    )}
                    <p className="mt-2 text-small text-ink-dim">{t('modsView.restartHint', 'Running servers load new mods on their next restart.')}</p>
                    <p className="mt-2 flex flex-wrap gap-x-4 text-small">
                        {servers.filter((s) => targets.has(s.id)).map((s) => (
                            <Link key={s.id} to={`/servers/${s.id}/mods`} className="text-accent underline">{t('modsView.seeServer', { name: s.name, defaultValue: 'Mods of {{name}}' })}</Link>
                        ))}
                    </p>
                </section>
            )}
        </div>
    );
}
