// @vitest-environment happy-dom
// The detail page's set, pager, set line, outside-the-set Reset, breadcrumb, swipe, and keys
// (docs/site/detail.md#detail-page, docs/site/shell.md#breadcrumbs).
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import registryJson from '#config/types.json' with { type: 'json' };
import EntrySetNav from '#site/components/detail/EntrySetNav.tsx';
import { isDetailPage } from '#site/lib/shell/breadcrumb.ts';
import {
  detailBreadcrumb,
  hasOpenOverlay,
  inSideScroller,
  isEditableTarget,
  pagerKeyDirection,
  resetDetailFilters,
  resolveDetailSet,
  summarizeFilters,
  swipeDirection,
  type DetailEntry,
} from '#site/lib/detail/set.ts';
import type { FacetData, LibraryRecord, Registry } from '#site/lib/gallery/config.ts';
import { typeFacetData } from '#site/lib/gallery/facet-data.ts';
import {
  SET_STORAGE_KEY,
  clearSet,
  listSet,
  queryStorageKey,
  readQuery,
  readSet,
  saveQuery,
  saveSet,
  sourceSet,
  type SessionStore,
} from '#site/lib/gallery/preview.ts';
import { TOAST_ID, TOAST_SHOWN } from '#site/lib/shared/toast.ts';
import { record } from './gallery/helpers.ts';
import { fixtureLibrary } from '#tests/support/library-fixtures.ts';

const registry = registryJson as unknown as Registry;
const BASE = '/ttrpg-library/';
const facetData: FacetData = { names: {}, groups: {}, publishers: {}, chips: {} };

const memoryStore = (): SessionStore & { items: Map<string, string> } => {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
};

const creature = (id: string, name: string, over: Partial<LibraryRecord> = {}): LibraryRecord =>
  record({
    id,
    name,
    type: 'creature',
    url: `${BASE}dnd-5e-2024/creature/${id}/`,
    author: 'publisher',
    source: 'SRD 5.2',
    facets: { 'stats.cr': 1, 'stats.creatureType': 'beast' },
    ...over,
  });

const detailOf = (r: LibraryRecord): DetailEntry => ({
  ruleset: r.ruleset,
  type: r.type,
  id: r.id,
  name: r.name,
  source: r.source,
  author: r.author,
});

const RECORDS: LibraryRecord[] = [
  creature('aboleth', 'Aboleth', { facets: { 'stats.cr': 10, 'stats.creatureType': 'aberration' } }),
  creature('adult-black-dragon', 'Adult Black Dragon', { facets: { 'stats.cr': 14, 'stats.creatureType': 'dragon' } }),
  creature('ancient-gold-dragon', 'Ancient Gold Dragon', { facets: { 'stats.cr': 24, 'stats.creatureType': 'dragon' } }),
  creature('goblin', 'Goblin', { facets: { 'stats.cr': 0.25, 'stats.creatureType': 'humanoid' } }),
  creature('ash-fox', 'Ash Fox', { author: 'bardic-inspiration', source: "Bardic's Compendium of Test Fixtures", facets: { 'stats.cr': 0.5, 'stats.creatureType': 'beast' } }),
  creature('blindclaw-crayfish', 'Blindclaw Crayfish', { author: 'bardic-inspiration', source: "Bardic's Compendium of Test Fixtures", facets: { 'stats.cr': 3, 'stats.creatureType': 'beast' } }),
  creature('cinder-hound', 'Cinder Hound', { author: 'bardic-inspiration', source: "Bardic's Compendium of Test Fixtures", facets: { 'stats.cr': 2, 'stats.creatureType': 'monstrosity' } }),
  creature('scree-pika', 'Scree Pika', { author: 'bardic-inspiration', source: "Bardic's Compendium of Test Fixtures", facets: { 'stats.cr': 0.125, 'stats.creatureType': 'beast' } }),
  creature('stray-imp', 'Stray Imp', { author: 'bardic-inspiration', source: null, facets: { 'stats.cr': 1, 'stats.creatureType': 'fiend' } }),
];

describe('isDetailPage', () => {
  it('is true only for a registered type detail route', () => {
    expect(isDetailPage(registry, 'dnd-5e-2024/creature/aboleth/')).toBe(true);
    expect(isDetailPage(registry, 'dnd-5e-2024/item/arrow-catching-shield/')).toBe(true);
    expect(isDetailPage(registry, 'dnd-5e-2024/creature/')).toBe(false);
    expect(isDetailPage(registry, 'dnd-5e-2024/sources/srd-5-2/')).toBe(false);
    expect(isDetailPage(registry, 'dnd-5e-2024/rules/glossary/')).toBe(false);
    expect(isDetailPage(registry, 'dnd-5e-2024/')).toBe(false);
    expect(isDetailPage(registry, '')).toBe(false);
    expect(isDetailPage(registry, 'dnd-5e-2024/unknown/foo/')).toBe(false);
  });
});

describe('session storage helpers', () => {
  it('reads, saves, and clears the set and query, tolerating blocked or malformed storage', () => {
    const s = memoryStore();
    expect(readSet(s)).toBeUndefined();
    const set = sourceSet(['dnd-5e-2024/creature/ash-fox'], `${BASE}dnd-5e-2024/sources/compendium/`, 'Compendium');
    saveSet(set, s);
    expect(readSet(s)).toEqual(set);
    clearSet(s);
    expect(readSet(s)).toBeUndefined();

    s.items.set(SET_STORAGE_KEY, '{not json');
    expect(readSet(s)).toBeUndefined();
    s.items.set(SET_STORAGE_KEY, JSON.stringify({ keys: 'bad' }));
    expect(readSet(s)).toBeUndefined();

    saveQuery('dnd-5e-2024', 'creature', '?f.stats.cr=2..8', s);
    expect(readQuery('dnd-5e-2024', 'creature', s)).toBe('?f.stats.cr=2..8');
    expect(readQuery('dnd-5e-2024', 'spell', s)).toBe('');

    const blocked: SessionStore = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    expect(readSet(blocked)).toBeUndefined();
    expect(readQuery('dnd-5e-2024', 'creature', blocked)).toBe('');
    expect(() => clearSet(blocked)).not.toThrow();
  });
});

describe('resolveDetailSet', () => {
  it('uses and keeps a stored list set when the entry is in it, formatting active filters with +n after two', () => {
    const s = memoryStore();
    const dragons = [RECORDS[1]!, RECORDS[2]!];
    const href = `${BASE}dnd-5e-2024/creature/?f.stats.creatureType=dragon`;
    saveSet(listSet(dragons, href, 'Creatures'), s);

    const resolved = resolveDetailSet(detailOf(RECORDS[1]!), RECORDS, registry, facetData, BASE, s);
    expect(resolved.kind).toBe('in');
    if (resolved.kind !== 'in') return;
    expect(resolved.source).toBe(false);
    expect(resolved.index).toBe(0);
    expect(resolved.total).toBe(2);
    expect(resolved.prev).toBeUndefined();
    expect(resolved.next).toEqual({ name: 'Ancient Gold Dragon', url: RECORDS[2]!.url });
    expect(resolved.href).toBe(href);
    expect(resolved.setLine).toBe('1 of 2 creatures · Dragon');
    // Moving between detail pages keeps the set in storage.
    expect(readSet(s)?.keys).toEqual(dragons.map((r) => `dnd-5e-2024/creature/${r.id}`));
  });

  it('summarizes more than two active filters with +n', () => {
    expect(summarizeFilters([])).toBe('');
    expect(summarizeFilters(['Official'])).toBe('Official');
    expect(summarizeFilters(['Official', 'Dragon'])).toBe('Official, Dragon');
    expect(summarizeFilters(['Official', 'Dragon', 'CR 5–10', '“black”'])).toBe('Official, Dragon, +2');
  });

  it('uses a stored source set, naming the source and stepping by name', () => {
    const s = memoryStore();
    const compendium = RECORDS.filter((r) => r.source === "Bardic's Compendium of Test Fixtures");
    const href = `${BASE}dnd-5e-2024/sources/bardic-s-compendium-of-test-fixtures/`;
    saveSet(sourceSet(compendium.map((r) => `dnd-5e-2024/creature/${r.id}`), href, "Bardic's Compendium of Test Fixtures"), s);

    const resolved = resolveDetailSet(detailOf(RECORDS[5]!), RECORDS, registry, facetData, BASE, s);
    expect(resolved.kind).toBe('in');
    if (resolved.kind !== 'in') return;
    expect(resolved.source).toBe(true);
    expect(resolved.index).toBe(1);
    expect(resolved.total).toBe(4);
    expect(resolved.prev).toEqual({ name: 'Ash Fox', url: RECORDS[4]!.url });
    expect(resolved.next).toEqual({ name: 'Cinder Hound', url: RECORDS[6]!.url });
    expect(resolved.setLine).toBe("2 of 4 creatures in Bardic's Compendium of Test Fixtures");
  });

  it('clears a stored set that does not contain the entry and falls back to the type’s saved query or defaults', () => {
    const s = memoryStore();
    saveSet(listSet([RECORDS[4]!], `${BASE}dnd-5e-2024/creature/?f.source=Bardic`, 'Creatures'), s);
    saveQuery('dnd-5e-2024', 'creature', '?f.stats.creatureType=dragon', s);

    const resolved = resolveDetailSet(detailOf(RECORDS[2]!), RECORDS, registry, facetData, BASE, s);
    expect(readSet(s)).toBeUndefined();
    expect(resolved.kind).toBe('in');
    if (resolved.kind !== 'in') return;
    expect(resolved.index).toBe(1);
    expect(resolved.total).toBe(2);
    expect(resolved.prev?.name).toBe('Adult Black Dragon');
    expect(resolved.next).toBeUndefined();
    expect(resolved.setLine).toBe('2 of 2 creatures · Dragon');
  });

  it('falls back to the type’s defaults when neither set nor query is saved', () => {
    const s = memoryStore();
    const resolved = resolveDetailSet(detailOf(RECORDS[0]!), RECORDS, registry, facetData, BASE, s);
    expect(resolved.kind).toBe('in');
    if (resolved.kind !== 'in') return;
    // Every creature, homebrew included, in creature defaultSort (stats.cr:asc): Aboleth (10) is seventh of nine.
    expect(resolved.total).toBe(9);
    expect(resolved.index).toBe(6);
    expect(resolved.setLine).toBe('7 of 9 creatures');
  });

  it('marks a homebrew entry as outside the set when the type is on Official only', () => {
    const s = memoryStore();
    saveQuery('dnd-5e-2024', 'creature', '?f.author=publisher', s);
    const resolved = resolveDetailSet(detailOf(RECORDS[7]!), RECORDS, registry, facetData, BASE, s);
    expect(resolved.kind).toBe('out');
    if (resolved.kind !== 'out') return;
    expect(resolved.filters).toBe('Official');
  });
});

describe('resetDetailFilters', () => {
  it('resets a homebrew entry outside Official alone to the defaults, which hold every entry', () => {
    const s = memoryStore();
    saveQuery('dnd-5e-2024', 'creature', '?f.author=publisher', s);
    const { resolved, toast } = resetDetailFilters(detailOf(RECORDS[7]!), RECORDS, registry, facetData, BASE, s)!;
    expect(toast).toBe('Creatures filters reset');
    expect(resolved.kind).toBe('in');
    if (resolved.kind !== 'in') return;
    expect(resolved.total).toBe(9);
    expect(resolved.setLine).toBe('1 of 9 creatures');
    expect(readQuery('dnd-5e-2024', 'creature', s)).toBe('');
    expect(readSet(s)?.keys).toContain('dnd-5e-2024/creature/scree-pika');
    expect(readSet(s)?.keys).toContain('dnd-5e-2024/creature/stray-imp');
  });

  it('resets to defaults alone for an official entry excluded by a type filter', () => {
    const s = memoryStore();
    saveQuery('dnd-5e-2024', 'creature', '?f.stats.cr=10..20', s);
    const { resolved, toast } = resetDetailFilters(detailOf(RECORDS[3]!), RECORDS, registry, facetData, BASE, s)!;
    expect(toast).toBe('Creatures filters reset');
    expect(resolved.kind).toBe('in');
    if (resolved.kind !== 'in') return;
    expect(resolved.total).toBe(9);
    // Goblin (CR 0.25) is second under creature defaultSort (stats.cr:asc), after Scree Pika (CR 1/8).
    expect(resolved.setLine).toBe('2 of 9 creatures');
    expect(readQuery('dnd-5e-2024', 'creature', s)).toBe('');
  });
});

describe('resetDetailFilters when the entry is missing from the library', () => {
  it('returns nothing and saves nothing, so the page stays outside the set', () => {
    const s = memoryStore();
    saveQuery('dnd-5e-2024', 'creature', '?f.stats.cr=10..20', s);
    const result = resetDetailFilters(detailOf(creature('missing-wisp', 'Missing Wisp')), RECORDS, registry, facetData, BASE, s);
    expect(result).toBeUndefined();
    expect(readSet(s)).toBeUndefined();
    expect(readQuery('dnd-5e-2024', 'creature', s)).toBe('?f.stats.cr=10..20');
  });
});

describe('detailBreadcrumb', () => {
  const baseTrail = [
    { label: 'Library', path: 'dnd-5e-2024/' },
    { label: 'Creatures', path: 'dnd-5e-2024/creature/' },
    { label: 'Blindclaw Crayfish' },
  ];

  it('updates the type link to the list set href', () => {
    const href = `${BASE}dnd-5e-2024/creature/?f.stats.creatureType=dragon`;
    const crumbs = detailBreadcrumb(baseTrail, {
      kind: 'in',
      source: false,
      index: 0,
      total: 2,
      href,
      label: 'Creatures',
      setLine: '1 of 2 creatures · Official, Dragon',
      place: '1 of 2',
      narrowedBy: 'Official, Dragon',
      set: { keys: [], href, label: 'Creatures' },
    }, BASE);
    expect(crumbs).toEqual([
      { label: 'Library', href: `${BASE}dnd-5e-2024/` },
      { label: 'Creatures', href },
      { label: 'Blindclaw Crayfish' },
    ]);
  });

  it('inserts the source page before the type for a source set', () => {
    const href = `${BASE}dnd-5e-2024/sources/bardic-s-compendium-of-test-fixtures/`;
    const crumbs = detailBreadcrumb(baseTrail, {
      kind: 'in',
      source: true,
      index: 1,
      total: 73,
      href,
      label: "Bardic's Compendium of Test Fixtures",
      setLine: "2 of 73 creatures in Bardic's Compendium of Test Fixtures",
      place: '2 of 73',
      narrowedBy: "Bardic's Compendium of Test Fixtures",
      set: { keys: [], href, label: "Bardic's Compendium of Test Fixtures", kind: 'source' },
    }, BASE);
    expect(crumbs).toEqual([
      { label: 'Library', href: `${BASE}dnd-5e-2024/` },
      { label: "Bardic's Compendium of Test Fixtures", href },
      { label: 'Creatures', href: `${BASE}dnd-5e-2024/creature/` },
      { label: 'Blindclaw Crayfish' },
    ]);
  });
});

describe('swipe and keyboard navigation', () => {
  it('recognizes quick horizontal swipes over 70px and at least 2:1 horizontal', () => {
    expect(swipeDirection(-80, 10, 300)).toBe('next');
    expect(swipeDirection(80, -10, 300)).toBe('prev');
    expect(swipeDirection(-70, 0, 300)).toBeUndefined(); // not over 70px
    expect(swipeDirection(-80, 45, 300)).toBeUndefined(); // not twice as far as vertical
    expect(swipeDirection(-80, 0, 701)).toBeUndefined(); // over 0.7s
  });

  it('ignores swipes starting in a horizontally scrollable table', () => {
    const box = document.createElement('div');
    box.className = 'md-table';
    // The markup is <div class="md-table"><table>…<td>: the wrapper scrolls, the table inside never does.
    const table = document.createElement('table');
    const cell = document.createElement('td');
    table.appendChild(cell);
    box.appendChild(table);
    Object.defineProperty(table, 'scrollWidth', { value: 600, configurable: true });
    Object.defineProperty(table, 'clientWidth', { value: 600, configurable: true });
    Object.defineProperty(box, 'scrollWidth', { value: 600, configurable: true });
    Object.defineProperty(box, 'clientWidth', { value: 300, configurable: true });
    expect(inSideScroller(cell)).toBe(true);

    Object.defineProperty(box, 'scrollWidth', { value: 300, configurable: true });
    expect(inSideScroller(cell)).toBe(false);
    expect(inSideScroller(document.createElement('p'))).toBe(false);
  });

  it('keeps horizontal navigation inside an enlarged map, including its SVG zone links', () => {
    const box = document.createElement('div');
    box.className = 'map-diagram__viewport';
    box.innerHTML = '<svg><a href="#zone-dock"><rect /></a></svg>';
    Object.defineProperty(box, 'scrollWidth', { value: 800 });
    Object.defineProperty(box, 'clientWidth', { value: 300, configurable: true });
    expect(inSideScroller(box.querySelector('rect'))).toBe(true);
    expect(inSideScroller(box)).toBe(true);
    Object.defineProperty(box, 'clientWidth', { value: 800 });
    expect(inSideScroller(box)).toBe(false);
  });

  it("ignores swipes starting in a carousel's row that scrolls sideways", () => {
    const track = document.createElement('ul');
    track.className = 'carousel__track';
    const item = document.createElement('li');
    track.appendChild(item);
    Object.defineProperty(track, 'scrollWidth', { value: 900, configurable: true });
    Object.defineProperty(track, 'clientWidth', { value: 300, configurable: true });
    expect(inSideScroller(item)).toBe(true);
    Object.defineProperty(track, 'scrollWidth', { value: 300, configurable: true });
    expect(inSideScroller(item)).toBe(false);
  });

  it("ignores swipes starting in a subclass level track that scrolls sideways", () => {
    const scroll = document.createElement('div');
    scroll.className = 'subclass-track__scroll';
    const cell = document.createElement('a');
    scroll.appendChild(cell);
    Object.defineProperty(scroll, 'scrollWidth', { value: 900, configurable: true });
    Object.defineProperty(scroll, 'clientWidth', { value: 300, configurable: true });
    expect(inSideScroller(cell)).toBe(true);
    Object.defineProperty(scroll, 'scrollWidth', { value: 300, configurable: true });
    expect(inSideScroller(cell)).toBe(false);
  });

  it('reads ArrowLeft and ArrowRight unless focus is in a field or an overlay is open', () => {
    const body = document.body;
    expect(pagerKeyDirection({ key: 'ArrowLeft', target: body }, document)).toBe('prev');
    expect(pagerKeyDirection({ key: 'ArrowRight', target: body }, document)).toBe('next');
    expect(pagerKeyDirection({ key: 'ArrowRight', metaKey: true, target: body }, document)).toBeUndefined();
    expect(pagerKeyDirection({ key: 'ArrowUp', target: body }, document)).toBeUndefined();

    const input = document.createElement('input');
    expect(isEditableTarget(input)).toBe(true);
    expect(pagerKeyDirection({ key: 'ArrowRight', target: input }, document)).toBeUndefined();

    // A focused table that scrolls sideways keeps ←/→ for scrolling.
    const box = document.createElement('div');
    box.className = 'md-table';
    box.tabIndex = 0;
    const table = document.createElement('table');
    box.appendChild(table);
    document.body.appendChild(box);
    Object.defineProperty(box, 'scrollWidth', { value: 600, configurable: true });
    Object.defineProperty(box, 'clientWidth', { value: 300, configurable: true });
    box.focus();
    expect(pagerKeyDirection({ key: 'ArrowRight', target: box }, document)).toBeUndefined();
    expect(pagerKeyDirection({ key: 'ArrowLeft', target: body }, document)).toBeUndefined();
    Object.defineProperty(box, 'scrollWidth', { value: 300, configurable: true });
    expect(pagerKeyDirection({ key: 'ArrowRight', target: box }, document)).toBe('next');
    box.remove();

    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.appendChild(dialog);
    expect(hasOpenOverlay(document)).toBe(true);
    expect(pagerKeyDirection({ key: 'ArrowRight', target: body }, document)).toBeUndefined();
    dialog.remove();
  });
});

describe('EntrySetNav interaction', () => {
  let root: HTMLElement;
  let toast: HTMLElement;
  let nav: HTMLElement;
  let margin: HTMLElement;

  beforeEach(() => {
    sessionStorage.clear();
    document.body.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'detail-nav';
    nav = document.createElement('nav');
    nav.className = 'breadcrumb';
    nav.setAttribute('aria-label', 'Breadcrumb');
    nav.innerHTML = `<ol class="breadcrumb__list">
      <li class="breadcrumb__item"><a href="${BASE}dnd-5e-2024/">Library</a></li>
      <li class="breadcrumb__item"><span class="breadcrumb__separator" aria-hidden="true">/</span><a href="${BASE}dnd-5e-2024/creature/">Creatures</a></li>
      <li class="breadcrumb__item"><span class="breadcrumb__separator" aria-hidden="true">/</span><span aria-current="page">Scree Pika</span></li>
    </ol>`;
    wrapper.appendChild(nav);
    root = document.createElement('div');
    wrapper.appendChild(root);
    document.body.appendChild(wrapper);

    margin = document.createElement('aside');
    margin.className = 'entry-margin';
    margin.innerHTML = `<a href="#section-actions">Actions</a><a href="${BASE}dnd-5e-2024/creature/goblin/">Goblin</a>`;
    document.body.appendChild(margin);

    toast = document.createElement('div');
    toast.id = TOAST_ID;
    document.body.appendChild(toast);
  });

  afterEach(() => {
    act(() => render(null, root));
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('shows Reset filters when outside the set, then updates pager, toast, and focus on click', async () => {
    const entry = detailOf(RECORDS[7]!); // Scree Pika (homebrew)
    saveQuery('dnd-5e-2024', 'creature', '?f.author=publisher');
    await act(() =>
      render(h(EntrySetNav, { base: BASE, entry, records: RECORDS, facetData }), root),
    );
    expect(root.querySelector('.entry-pager')).toBeNull();
    expect(root.querySelector('.entry-set-line')?.textContent).toContain('Not in your current filters (Official)');
    const resetBtn = root.querySelector<HTMLButtonElement>('.entry-set-line__reset')!;
    expect(resetBtn).not.toBeNull();

    await act(() => resetBtn.click());
    expect(root.querySelector('.entry-pager')).not.toBeNull();
    const link = root.querySelector<HTMLAnchorElement>('.entry-pager__place')!;
    expect(link.textContent).toMatch(/^\d of 9$/);
    expect(link.getAttribute('aria-label')).toContain('of 9 creatures');
    expect(toast.textContent).toBe('Creatures filters reset');
    expect(toast.classList.contains(TOAST_SHOWN)).toBe(true);
    expect(document.activeElement).toBe(link);
  });

  it('gives an entry alone in its type’s whole list no pager', async () => {
    const only = [RECORDS[0]!];
    await act(() => render(h(EntrySetNav, { base: BASE, entry: detailOf(only[0]!), records: only, facetData }), root));
    expect(root.querySelector('.entry-pager')).toBeNull();
  });

  it('updates the breadcrumb for a source set, navigates on ←/→, and clears the set on a margin link click', async () => {
    const compendium = RECORDS.filter((r) => r.source === "Bardic's Compendium of Test Fixtures");
    const href = `${BASE}dnd-5e-2024/sources/bardic-s-compendium-of-test-fixtures/`;
    saveSet(sourceSet(compendium.map((r) => `dnd-5e-2024/creature/${r.id}`), href, "Bardic's Compendium of Test Fixtures"));
    const navigate = vi.fn<(url: string) => void>();

    await act(() =>
      render(h(EntrySetNav, { base: BASE, entry: detailOf(RECORDS[5]!), records: RECORDS, facetData, onNavigate: navigate }), root),
    );

    const crumbs = [...nav.querySelectorAll('li')].map((li) => li.textContent?.replace('/', '').trim());
    expect(crumbs).toEqual(['Library', "Bardic's Compendium of Test Fixtures", 'Creatures', 'Blindclaw Crayfish']);

    const prev = root.querySelector<HTMLAnchorElement>('.entry-pager__prev')!;
    const next = root.querySelector<HTMLAnchorElement>('.entry-pager__next')!;
    expect(prev.title).toBe('Previous: Ash Fox');
    expect(next.title).toBe('Next: Cinder Hound');
    // Between them, the entry's place in the set and what the set is.
    expect(root.querySelector('.entry-pager__place')!.textContent).toMatch(/^\d of \d · Bardic's Compendium of Test Fixtures$/);

    await act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(navigate).toHaveBeenCalledWith(RECORDS[6]!.url);

    await act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(navigate).toHaveBeenCalledWith(RECORDS[4]!.url);

    // An "On this page" link stays on the page, so the set is kept.
    const tocLink = margin.querySelector<HTMLAnchorElement>('a[href^="#"]')!;
    tocLink.addEventListener('click', (e) => e.preventDefault());
    await act(() => {
      tocLink.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));
    });
    expect(sessionStorage.getItem(SET_STORAGE_KEY)).not.toBeNull();

    // The document can turn a margin link into an in-place preview. Arrow navigation must keep the source set.
    const marginLink = margin.querySelector<HTMLAnchorElement>('a:not([href^="#"])')!;
    const original = sessionStorage.getItem(SET_STORAGE_KEY);
    document.addEventListener('click', (event) => event.preventDefault(), { once: true });
    await act(() => marginLink.click());
    expect(sessionStorage.getItem(SET_STORAGE_KEY)).toBe(original);

    // If the link would navigate, clear the set before the next detail page resolves its own filters.
    window.addEventListener('click', (event) => event.preventDefault(), { once: true });
    await act(() => {
      marginLink.click();
    });
    expect(sessionStorage.getItem(SET_STORAGE_KEY)).toBeNull();
  });
});

describe('typeFacetData', () => {
  it('keeps only the ref names, groups, and publisher the given type needs for filter labels', async () => {
    const lib = await fixtureLibrary();
    const creatureData = typeFacetData('dnd-5e-2024', 'creature', registry, lib.all, lib.names, [], { 'dnd-5e-2024': 'Official' });
    expect(creatureData).toEqual({ names: {}, groups: {}, publishers: { 'dnd-5e-2024': 'Official' }, chips: {}, reviewable: ['dnd-5e-2024/creature'] });

    const spellData = typeFacetData('dnd-5e-2024', 'spell', registry, lib.all, lib.names, [], { 'dnd-5e-2024': 'Official' });
    expect(spellData.names).toEqual({ 'class/sorcerer': 'Sorcerer', 'class/wizard': 'Wizard' });
    expect(spellData.groups).toEqual({});
    expect(spellData.chips).toEqual({});
  });
});
