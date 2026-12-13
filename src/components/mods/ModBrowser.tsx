import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { openUrl } from '@tauri-apps/plugin-opener';
import { ChevronLeft, ChevronRight, ExternalLink, Plus, Search, X } from 'lucide-react';
import type { ModInfo, Server } from '../../types';
import { getInstalledMods, getModCategories, getModDescription, getModScreenshots, installMod, searchMods } from '../../utils/tauri';
import { Button, IconButton } from '../../ui/Button';

const FIELD = 'h-8 rounded border border-line-strong bg-canvas px-2 text-ink placeholder:text-ink-dim';
const PAGE_SIZE = 20; // fixed by the backend
// CurseForge sortField values used by search_mods.
const SORTS = [
    { value: 2, key: 'popular' },
    { value: 6, key: 'downloads' },
    { value: 3, key: 'updated' },
    { value: 1, key: 'featured' },
    { value: 4, key: 'name' },
] as const;

const errText = (err: unknown) => (err instanceof Error ? err.message : String(err));

// Which of the chosen servers already have each mod, from the same query the server's Mods tab uses.
function useInstalled(servers: Server[]) {
    const results = useQueries({
        queries: servers.map((s) => ({ queryKey: ['installed-mods', s.id], queryFn: () => getInstalledMods(s.id) })),
    });
    return (modId: string) => servers.filter((_, i) => results[i].data?.some((m) => m.id === modId));
}

// Install a mod on every chosen server that does not have it yet.
function useAddMod(targets: Server[]) {
    const { t } = useTranslation();
    const qc = useQueryClient();
    const [adding, setAdding] = useState<string | null>(null);
    const add = async (mod: ModInfo) => {
        setAdding(mod.id);
        const failed: string[] = [];
        let added = 0;
        for (const s of targets) {
            const have = await getInstalledMods(s.id).catch(() => []);
            if (have.some((m) => m.id === mod.id)) continue;
            try {
                await installMod(s.id, mod);
                added++;
            } catch (err) {
                failed.push(`${s.name}: ${errText(err)}`);
            }
        }
        await qc.invalidateQueries({ queryKey: ['installed-mods'] });
        setAdding(null);
        if (failed.length) toast.error(failed.join('\n'));
        else toast.success(t('modBrowser.added', { name: mod.name, count: added, defaultValue: '{{name}} added to {{count}} servers' }));
    };
    return { add, adding };
}

const compact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });

// Browse CurseForge: search, category, order and pages, with a detail view and add buttons.
export default function ModBrowser({ targets }: { targets: Server[] }) {
    const { t } = useTranslation();
    const uid = useId();
    const [draft, setDraft] = useState('');
    const [query, setQuery] = useState({ text: '', category: 0, sort: 2, page: 0 });
    const [open, setOpen] = useState<ModInfo | null>(null);
    const installedOn = useInstalled(targets);
    const { add, adding } = useAddMod(targets);

    const categories = useQuery({ queryKey: ['mod-categories'], queryFn: getModCategories, staleTime: Infinity });
    const results = useQuery({
        queryKey: ['mod-search', query],
        queryFn: () => searchMods(query.text, 'ASA', query.category || undefined, query.sort, 'desc', query.page),
        staleTime: 5 * 60_000,
    });
    const mods = results.data ?? [];
    const set = (patch: Partial<typeof query>) => setQuery((q) => ({ ...q, page: 0, ...patch }));

    const submit = (e: FormEvent) => {
        e.preventDefault();
        set({ text: draft.trim() });
    };

    return (
        <section aria-labelledby={`${uid}-h`} className="rounded-lg border border-line bg-surface p-4">
            <h2 id={`${uid}-h`} className="sr-only">{t('modBrowser.title', 'Browse CurseForge')}</h2>
            <form role="search" onSubmit={submit} className="flex flex-wrap items-end gap-2">
                <label className="flex min-w-48 flex-1 flex-col gap-1">
                    {t('modBrowser.search', 'Search')}
                    <input type="search" className={FIELD} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t('modBrowser.searchHint', 'Name or CurseForge ID')} />
                </label>
                <Button type="submit" icon={<Search aria-hidden className="size-4" />}>{t('modBrowser.find', 'Search')}</Button>
                <label className="flex flex-col gap-1">
                    {t('modBrowser.category', 'Category')}
                    <select className={FIELD} value={query.category} onChange={(e) => set({ category: Number(e.target.value) })}>
                        <option value={0}>{t('modBrowser.allCategories', 'All')}</option>
                        {[...(categories.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                </label>
                <label className="flex flex-col gap-1">
                    {t('modBrowser.sort', 'Order')}
                    <select className={FIELD} value={query.sort} onChange={(e) => set({ sort: Number(e.target.value) })}>
                        {SORTS.map((s) => <option key={s.value} value={s.value}>{t(`modBrowser.sorts.${s.key}`, s.key)}</option>)}
                    </select>
                </label>
            </form>

            <div aria-live="polite" className="mt-3 text-small text-ink-dim">
                {results.isFetching ? t('modBrowser.loading', 'Searching CurseForge…')
                    : results.error ? <span className="text-state-err">{t('modBrowser.error', { error: errText(results.error), defaultValue: 'CurseForge did not answer: {{error}}. Check the API key in Settings.' })}</span>
                        : !mods.length ? t('modBrowser.none', 'No mods found.') : null}
            </div>

            <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-2">
                {mods.map((m) => {
                    const on = installedOn(m.id);
                    return (
                        <li key={m.id} className="flex gap-3 rounded border border-line p-3">
                            {m.thumbnailUrl
                                ? <img src={m.thumbnailUrl} alt="" loading="lazy" className="size-14 shrink-0 rounded object-cover" />
                                : <div aria-hidden className="size-14 shrink-0 rounded bg-raised" />}
                            <div className="min-w-0 flex-1">
                                <button className="block max-w-full truncate text-left font-medium text-ink hover:text-accent hover:underline" onClick={() => setOpen(m)}>{m.name}</button>
                                <p className="truncate text-tiny text-ink-dim">
                                    {[m.author, m.downloads != null && t('modBrowser.downloads', { n: compact.format(m.downloads), defaultValue: '{{n}} downloads' }), m.id].filter(Boolean).join(', ')}
                                </p>
                                <p className="mt-1 line-clamp-2 text-small text-ink-dim">{m.description}</p>
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                    <AddButton mod={m} targets={targets} installedOn={on} adding={adding} onAdd={add} />
                                </div>
                            </div>
                        </li>
                    );
                })}
            </ul>

            {(query.page > 0 || mods.length === PAGE_SIZE) && (
                <nav aria-label={t('modBrowser.pages', 'Pages')} className="mt-3 flex items-center gap-2">
                    <IconButton label={t('modBrowser.prev', 'Previous page')} disabled={query.page === 0 || results.isFetching} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}>
                        <ChevronLeft aria-hidden className="size-4" />
                    </IconButton>
                    <span className="tabular-nums text-small">{t('modBrowser.page', { n: query.page + 1, defaultValue: 'Page {{n}}' })}</span>
                    <IconButton label={t('modBrowser.next', 'Next page')} disabled={mods.length < PAGE_SIZE || results.isFetching} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}>
                        <ChevronRight aria-hidden className="size-4" />
                    </IconButton>
                </nav>
            )}

            {open && <ModDetail mod={open} targets={targets} installedOn={installedOn(open.id)} adding={adding} onAdd={add} onClose={() => setOpen(null)} />}
        </section>
    );
}

function AddButton({ mod, targets, installedOn, adding, onAdd }: { mod: ModInfo; targets: Server[]; installedOn: Server[]; adding: string | null; onAdd: (m: ModInfo) => void }) {
    const { t } = useTranslation();
    const all = targets.length > 0 && installedOn.length === targets.length;
    return (
        <>
            <Button variant={all ? 'ghost' : 'secondary'} icon={<Plus aria-hidden className="size-4" />} loading={adding === mod.id}
                disabled={!targets.length || all || (!!adding && adding !== mod.id)} onClick={() => onAdd(mod)}>
                {all ? t('modBrowser.installed', 'Installed') : t('modBrowser.add', 'Add')}
            </Button>
            {installedOn.length > 0 && !all && (
                <span className="text-tiny text-ink-dim">{t('modBrowser.alreadyOn', { names: installedOn.map((s) => s.name).join(', '), defaultValue: 'Already on {{names}}' })}</span>
            )}
        </>
    );
}

// What a CurseForge description may keep: text formatting, lists, tables, links and images. No styles or embeds.
const DESCRIPTION_SANITIZER = {
    elements: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'span', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'hr',
        'table', 'thead', 'tbody', 'tr', 'th', 'td', 'figure', 'figcaption', { name: 'a', attributes: ['href'] }, { name: 'img', attributes: ['src', 'alt', 'width', 'height'] }],
    attributes: ['title'],
    replaceWithChildrenElements: ['font', 'center'],
};

// Sanitized CurseForge description. Links open in the system browser instead of inside the app window.
function Description({ html }: { html: string }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const safe = el as HTMLDivElement & { setHTML?: (html: string, options: { sanitizer: typeof DESCRIPTION_SANITIZER }) => void };
        if (safe.setHTML) safe.setHTML(html, { sanitizer: DESCRIPTION_SANITIZER });
        // Without the native sanitizer, show the text only: an inert parsed document runs nothing.
        else el.textContent = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
    }, [html]);
    const click = (e: React.MouseEvent) => {
        const a = (e.target as HTMLElement).closest('a');
        if (!a) return;
        e.preventDefault();
        if (/^https?:/i.test(a.href)) openUrl(a.href).catch(() => {});
    };
    return <div ref={ref} onClick={click} className="mod-description max-w-none break-words text-small leading-relaxed text-ink [&_a]:text-accent [&_a]:underline [&_img]:my-2 [&_img]:h-auto [&_img]:max-w-full [&_li]:ml-5 [&_li]:list-disc [&_p]:my-2" />;
}

function ModDetail({ mod, targets, installedOn, adding, onAdd, onClose }: {
    mod: ModInfo; targets: Server[]; installedOn: Server[]; adding: string | null; onAdd: (m: ModInfo) => void; onClose: () => void;
}) {
    const { t } = useTranslation();
    const ref = useRef<HTMLDialogElement>(null);
    const uid = useId();
    const description = useQuery({ queryKey: ['mod-description', mod.id], queryFn: () => getModDescription(mod.id), staleTime: Infinity });
    const shots = useQuery({ queryKey: ['mod-screenshots', mod.id], queryFn: () => getModScreenshots(mod.id), staleTime: Infinity });
    useEffect(() => { ref.current?.showModal(); }, []);

    return (
        <dialog ref={ref} aria-labelledby={`${uid}-h`} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}
            className="shell m-auto max-h-[90vh] w-[min(56rem,92vw)] rounded-lg border border-line-strong bg-surface p-0 text-ink backdrop:bg-black/60">
            <div className="flex items-start gap-3 border-b border-line p-4">
                {mod.thumbnailUrl && <img src={mod.thumbnailUrl} alt="" className="size-16 rounded object-cover" />}
                <div className="min-w-0 flex-1">
                    <h2 id={`${uid}-h`} className="text-lg font-semibold">{mod.name}</h2>
                    <p className="text-small text-ink-dim">
                        {[mod.author, mod.downloads != null && t('modBrowser.downloads', { n: compact.format(mod.downloads), defaultValue: '{{n}} downloads' }),
                            mod.lastUpdated && t('modBrowser.updatedOn', { date: new Date(mod.lastUpdated).toLocaleDateString(), defaultValue: 'updated {{date}}' }), `ID ${mod.id}`].filter(Boolean).join(', ')}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                        <AddButton mod={mod} targets={targets} installedOn={installedOn} adding={adding} onAdd={onAdd} />
                        {mod.curseforgeUrl && (
                            <Button variant="ghost" icon={<ExternalLink aria-hidden className="size-4" />} onClick={() => openUrl(mod.curseforgeUrl!).catch(() => {})}>
                                {t('modBrowser.openCurseforge', 'Open on CurseForge')}
                            </Button>
                        )}
                    </div>
                    {!targets.length && <p className="mt-1 text-small text-ink-dim">{t('modBrowser.pickServers', 'Pick the servers on the right to add mods.')}</p>}
                </div>
                <IconButton label={t('modBrowser.close', 'Close')} onClick={() => ref.current?.close()}><X aria-hidden className="size-4" /></IconButton>
            </div>
            <div className="max-h-[calc(90vh-9rem)] overflow-y-auto p-4">
                {(shots.data?.length ?? 0) > 0 && (
                    <ul aria-label={t('modBrowser.screenshots', 'Screenshots')} className="mb-4 flex snap-x gap-2 overflow-x-auto pb-2">
                        {shots.data!.map((src) => (
                            <li key={src} className="shrink-0 snap-start">
                                <img src={src} alt="" loading="lazy" className="h-40 rounded border border-line object-cover" />
                            </li>
                        ))}
                    </ul>
                )}
                {description.isLoading ? <p className="text-ink-dim">{t('modBrowser.loadingDetail', 'Loading the description…')}</p>
                    : <Description html={description.data || mod.description || ''} />}
            </div>
        </dialog>
    );
}
