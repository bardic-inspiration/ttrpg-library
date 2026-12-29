// @vitest-environment happy-dom
// The page header's search, Collection, and Export (docs/site/shell.md#page-header): off the Library,
// search opens the Library with the query when submitted; on the Library, the gallery's own search,
// which heads its menu, filters as the reader types. The Collection's drawer groups, removes, and
// closes, and its foot exports and clears the Collection alone, on every page.
import { h, render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Gallery from '#site/components/gallery/Gallery.tsx';
import HeaderActions, { resetHeaderLibrary } from '#site/components/header/HeaderActions.tsx';
import SetActions from '#site/components/export/SetActions.tsx';
import { modules, type ExportOptions, type Exporter } from '#site/exporters/index.ts';
import { collectionTarget } from '#site/lib/collection/selection.ts';
import { collectionKey, readCollection, resetPageCollection, writeCollection } from '#site/lib/collection/store.ts';
import { publishView, resetView } from '#site/lib/data/library-view.ts';
import { fixtureRecords, whole } from './gallery/helpers.ts';

const BASE = '/ttrpg-library/';
const records = await fixtureRecords();
const key = (name: string) => collectionKey(records.find((r) => r.name === name)!);

let root: HTMLElement;
beforeEach(() => {
  resetPageCollection();
  resetView();
  resetHeaderLibrary();
  window.localStorage.clear();
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  render(null, root);
  root.remove();
  vi.restoreAllMocks();
});

const search = () => root.querySelector<HTMLInputElement>('#gallery-q')!;
const title = () => root.querySelector('.set-actions__title')?.textContent;
const formats = () => [...root.querySelectorAll<HTMLButtonElement>('.set-actions__formats > button')];
const format = (text: string) => formats().find((b) => b.textContent === text)!;
const collectionButton = () => root.querySelector<HTMLButtonElement>('.collection-button > button')!;
const type = async (input: HTMLInputElement, value: string) => {
  input.value = value;
  await act(() => void input.dispatchEvent(new Event('input', { bubbles: true })));
};

describe('the header search', () => {
  const SEARCH = `${BASE}dnd-5e-2024/creature/`;

  it('is a labeled form that opens the defaultType page with the query, so it works without JavaScript', () => {
    const html = renderToString(h(HeaderActions, { base: BASE, search: SEARCH }));
    expect(html).toContain('<form action="/ttrpg-library/dnd-5e-2024/creature/" method="get" class="site-search header-search" role="search">');
    expect(html).toMatch(/<input type="search"[^>]*aria-label="Search"[^>]*name="q"/);
  });

  it('draws the Collection and Sign in before the island hydrates, with the count still to be read', () => {
    const html = renderToString(h(HeaderActions, { base: BASE }));
    expect(html).toContain('<div class="header-actions__collection" data-pending>');
    expect(html).toContain('collection-button');
    expect(html).toContain('header-actions__account');
    expect(html).not.toContain('set-actions');
  });

  it('becomes a search field with a / hint once hydrated, opening no modal when clicked', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('[]', { headers: { 'Content-Type': 'application/json' } }));
    await act(() => render(h(HeaderActions, { base: BASE, search: SEARCH }), root));
    const field = root.querySelector<HTMLInputElement>('.header-search [role="combobox"]');
    expect(field).not.toBeNull();
    expect(root.querySelector('.header-search kbd')?.textContent).toBe('/');
    await act(() => field!.focus());
    expect(root.querySelector('dialog[open]')).toBeNull();
    expect(field!.getAttribute('aria-expanded')).toBe('true');
  });

  it('leaves search out when the page gives it no target (the landing page)', () => {
    expect(renderToString(h(HeaderActions, { base: BASE }))).not.toContain('header-search');
  });
});

describe('the Library search', () => {
  const library = (query: string) =>
    render(
      h('div', null, h(HeaderActions, { base: BASE, library: true }), h(Gallery, { indexUrl: '', base: BASE, records, initialQuery: whole(query) })),
      root,
    );

  it('filters the gallery as the reader types', async () => {
    await act(() => library('?f.type=class'));
    const before = root.querySelectorAll('.card-grid > li').length;
    await type(search(), 'wiz');
    const names = [...root.querySelectorAll('.card-grid article h3, .card-grid article h2')].map((n) => n.textContent);
    expect(root.querySelectorAll('.card-grid > li').length).toBeLessThan(before);
    expect(names.join(' ')).toMatch(/Wizard/);
    expect(root.querySelectorAll('[role="search"]')).toHaveLength(1);
  });

  it('shows the query from the Library’s URL', async () => {
    await act(() => library('?q=frost'));
    expect(search().value).toBe('frost');
  });
});

describe('the search field’s dropdown (docs/site/search.md#search)', () => {
  const SEARCH = `${BASE}dnd-5e-2024/creature/`;
  const library = (query: string) =>
    render(
      h(
        'div',
        null,
        h(HeaderActions, { base: BASE, search: SEARCH, library: true }),
        h(Gallery, { indexUrl: '', base: BASE, records, initialQuery: whole(query) }),
      ),
      root,
    );
  const field = () => root.querySelector<HTMLInputElement>('.header-search [role="combobox"]')!;
  const options = () => [...root.querySelectorAll<HTMLElement>('.header-search [role="option"]')];
  const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('[]', { headers: { 'Content-Type': 'application/json' } }));
  });

  it('suggests entries matching its text within the list’s filters, ending with Recent Searches', async () => {
    await act(() => library('?f.type=class'));
    await act(() => field().focus());
    await type(field(), 'wiz');
    await settle();
    const names = options().map((o) => o.querySelector('.entry-row__name')?.textContent ?? o.textContent);
    expect(names.at(-1)).toBe('Recent Searches');
    const suggested = names.slice(0, -1);
    expect(suggested).toContain('Wizard');
    const classes = new Set(records.filter((r) => r.type === 'class').map((r) => r.name));
    expect(suggested.every((n) => classes.has(n!))).toBe(true);
  });

  it('keeps a gallery scoped while its first view loads and when filters match nothing', async () => {
    const fetch = vi.mocked(globalThis.fetch);
    await act(() => render(h(HeaderActions, { base: BASE, search: SEARCH, library: true, galleryType: 'class' }), root));
    await act(() => field().focus());
    await type(field(), 'wiz');
    await settle();
    expect(field().getAttribute('aria-label')?.toLowerCase()).toContain('classes');
    expect(fetch).not.toHaveBeenCalled();
    await act(() => publishView({ records, filtered: [] }));
    await settle();
    expect(options()).toHaveLength(1);
    await act(() => publishView({ records, filtered: records.filter((r) => r.type === 'class') }));
    await settle();
    expect(options().some((o) => o.textContent?.includes('Wizard'))).toBe(true);
  });

  it('offers only Recent Searches before any text', async () => {
    await act(() => library('?f.type=class'));
    await act(() => field().focus());
    await settle();
    expect(options().map((o) => o.textContent)).toEqual(['Recent Searches']);
  });

  it('returns from Recent Searches with suggestions closed until the next interaction', async () => {
    await act(() => library('?f.type=class'));
    await act(() => field().focus());
    await settle();
    await act(() => options().at(-1)!.click());
    await settle();
    const dialog = root.querySelector<HTMLDialogElement>('dialog#recent-searches')!;
    await act(() => void dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(document.activeElement).toBe(field());
    expect(field().getAttribute('aria-expanded')).toBe('false');
    await act(() => field().click());
    expect(field().getAttribute('aria-expanded')).toBe('true');
  });

  it('opens the Recent Searches modal from its last row', async () => {
    await act(() => library('?f.type=class'));
    await act(() => field().focus());
    await settle();
    await act(() => options().at(-1)!.click());
    const dialog = root.querySelector<HTMLDialogElement>('dialog#recent-searches');
    expect(dialog?.open).toBe(true);
    expect(dialog?.getAttribute('aria-label')).toBe('Recent Searches');
  });
});

describe('the drawer’s foot (docs/export.md#controls)', () => {
  const library = (query = '?f.type=class') =>
    render(
      h('div', null, h(HeaderActions, { base: BASE, library: true }), h(Gallery, { indexUrl: '', base: BASE, records, initialQuery: whole(query) })),
      root,
    );

  it('acts on the Collection alone on the Library, whatever the filters show, and shows only while it holds entries', async () => {
    await act(() => library());
    expect(root.querySelector('.dialog__foot')).toBeNull();
    await act(() => void writeCollection([key('Cinder Hound'), key('Frost Lance')]));
    expect(title()).toBe('Export 2 entries');
    expect(root.querySelector('.dialog__foot .set-actions')).not.toBeNull();
    expect(formats().every((b) => !b.disabled)).toBe(true);
  });

  it('acts on the Collection on every other page, as on a detail page or a rules page', async () => {
    await act(() => render(h(HeaderActions, { base: BASE }), root));
    expect(root.querySelector('.set-actions')).toBeNull();
    await act(() => void writeCollection([key('Frost Lance')]));
    expect(title()).toBe('Export 1 entry');
  });

  it('names a group of one button per format: Print first as the primary, then the download formats in config order', async () => {
    writeCollection([key('Cinder Hound')]);
    await act(() => library());
    const group = root.querySelector('.set-actions__formats')!;
    expect(group.getAttribute('role')).toBe('group');
    expect(document.getElementById(group.getAttribute('aria-labelledby')!)).toBe(root.querySelector('.set-actions__title'));
    expect(formats().map((b) => b.textContent)).toEqual(['Print', 'PNG', 'JSON', 'Open5e']);
    expect(formats().map((b) => b.classList.contains('button--primary'))).toEqual([true, false, false, false]);
    expect(formats().slice(1).every((b) => b.classList.contains('button--secondary'))).toBe(true);
    const clear = root.querySelector('.set-actions__clear');
    expect(clear).not.toBeNull();
  });

  it('shows PNG only while the Collection holds a card entry', async () => {
    writeCollection([key('Wizard')]);
    await act(() => render(h(HeaderActions, { base: BASE, library: true, pageTypes: ['dnd-5e-2024/class'] }), root));
    expect(formats().map((b) => b.textContent)).toEqual(['Print', 'JSON', 'Open5e']);
    await act(() => void writeCollection([key('Wizard'), key('Cinder Hound')]));
    expect(formats().map((b) => b.textContent)).toEqual(['Print', 'PNG', 'JSON', 'Open5e']);
  });

  it('clears the Collection, then moves focus to Close as the foot leaves', async () => {
    writeCollection([key('Wizard'), key('Frost Lance')]);
    await act(() => library());
    await act(async () => collectionButton().click());
    await act(async () => root.querySelector<HTMLButtonElement>('.set-actions__clear')!.click());
    expect(readCollection()).toEqual([]);
    expect(root.querySelector<HTMLDialogElement>('dialog.collection')!.open).toBe(true);
    expect(root.querySelector('.dialog__foot')).toBeNull();
    expect(root.querySelector('.collection__empty')).not.toBeNull();
    expect(document.activeElement).toBe(root.querySelector('.panel-head__close'));
    expect(collectionButton().textContent).toBe('Collection, 0 entries');
  });

  it('prints the Collection from another page in the order it was added, dropping what the library no longer has', async () => {
    const gone = 'dnd-5e-2024/creature/gone';
    writeCollection([key('Cinder Hound'), gone, key('Frost Lance')]);
    const fetched: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      fetched.push(String(url));
      return new Response(JSON.stringify(records));
    });
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    await act(() => render(h(HeaderActions, { base: BASE }), root));
    expect(title()).toBe('Export 3 entries');
    await act(async () => format('Print').click());
    await vi.waitFor(() => expect(open).toHaveBeenCalled());
    expect(fetched).toEqual(['/ttrpg-library/library.json']);
    expect(open.mock.calls[0]![0]).toBe('/ttrpg-library/print/?ids=creature/cinder-hound,spell/frost-lance');
    expect(readCollection()).toEqual([key('Cinder Hound'), key('Frost Lance')]);
  });

  it('skips a page type in PNG and lists it in the report', async () => {
    writeCollection([key('Wizard'), key('Cinder Hound')]);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => new Response(String(url).endsWith('library.json') ? JSON.stringify(records) : '<div class="capture"></div>'));
    const capture = vi.fn(async () => new Blob(['png'], { type: 'image/png' }));
    const download = vi.fn();
    const png = { ...modules.png!, run: (items: never, options: ExportOptions) => modules.png!.run(items, { ...options, io: { capture, download } }) } as Exporter;
    await act(() => render(h(SetActions, { target: collectionTarget(readCollection()), base: BASE, pageTypes: ['dnd-5e-2024/class'], choices: [png], resolve: async (r) => r.map((e) => ({ ...e, name: records.find((x) => x.id === e.id)?.name })) }), root));
    await act(async () => format('PNG').click());
    await vi.waitFor(() => expect(download).toHaveBeenCalled());
    expect(capture).toHaveBeenCalledTimes(1);
    expect(download.mock.calls[0]![0]).toMatchObject({ name: 'cinder-hound.png' });
    expect(root.querySelector('.set-actions__status')?.textContent).toBe("Downloaded PNG. 1 thing didn't carry over.");
    expect(root.querySelector('.export-report')?.textContent).toContain('Wizard');
    expect(root.querySelector('.export-report')?.textContent).toContain('A page type has no image.');
  });

  it('says which entry a failed capture was, and downloads nothing', async () => {
    writeCollection([key('Frost Lance'), key('Cinder Hound')]);
    const download = vi.fn();
    const capture = vi.fn(async (r: { url: string }) => (r.url.includes('cinder-hound') ? Promise.reject(new Error('404')) : new Blob(['png'])));
    const png = { ...modules.png!, run: (items: never, options: ExportOptions) => modules.png!.run(items, { ...options, io: { capture, download } }) } as Exporter;
    const named = async (r: { ruleset: string; type: string; id: string }[]) => r.map((e) => ({ ...e, name: records.find((x) => x.id === e.id)?.name }));
    await act(() => render(h(SetActions, { target: collectionTarget(readCollection()), base: BASE, choices: [png], resolve: named }), root));
    await act(async () => format('PNG').click());
    await vi.waitFor(() => expect(root.querySelector('.set-actions__status')?.textContent).toBe('PNG failed on Cinder Hound. Nothing downloaded.'));
    expect(download).not.toHaveBeenCalled();
  });

  it('says so when the library can’t be loaded, and runs nothing', async () => {
    writeCollection([key('Frost Lance')]);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 500 }));
    const open = vi.spyOn(window, 'open');
    await act(() => render(h(HeaderActions, { base: BASE }), root));
    await act(async () => format('Print').click());
    await vi.waitFor(() => expect(root.querySelector('.set-actions__status')?.textContent).toBe('Print failed. Try again.'));
    expect(open).not.toHaveBeenCalled();
  });
});

describe('the Collection button and drawer (docs/site/collection.md#the-collection)', () => {
  const library = (query = '?f.type=class') =>
    render(
      h('div', null, h(HeaderActions, { base: BASE, library: true }), h(Gallery, { indexUrl: '', base: BASE, records, initialQuery: whole(query) })),
      root,
    );
  const bookmark = (name: string) => root.querySelector<HTMLButtonElement>(`.bookmark[aria-label$="${name} to collection"], .bookmark[aria-label$="${name} from collection"]`)!;
  const drawer = () => root.querySelector<HTMLDialogElement>('dialog.collection')!;
  const groups = () =>
    [...root.querySelectorAll('.collection__group')].map((g) => [
      g.querySelector('.collection__group-title')?.textContent,
      [...g.querySelectorAll('.entry-row__name')].map((n) => n.textContent),
    ]);
  const remove = (name: string) => root.querySelector<HTMLButtonElement>(`.collection__remove[aria-label="Remove ${name}"]`)!;

  it('is a secondary button named for the count, opening a dialog, and the header’s only Collection control', async () => {
    writeCollection([key('Frost Lance'), key('Cinder Hound')]);
    await act(() => library());
    expect(collectionButton().textContent).toBe('Collection, 2 entries');
    expect(collectionButton().getAttribute('aria-haspopup')).toBe('dialog');
    expect(collectionButton().querySelector('.count')?.textContent).toBe('2');
    expect(collectionButton().closest('.header-actions__collection')?.querySelectorAll(':scope > *')).toHaveLength(2);
    expect(root.querySelector('.header-actions__collection > .set-actions')).toBeNull();
    expect(drawer().open).toBe(false);
    await act(async () => collectionButton().click());
    expect(drawer().open).toBe(true);
    expect(drawer().getAttribute('aria-labelledby')).toBe(drawer().querySelector('h2')!.id);
  });

  it('groups entries by type in the order the types were first added, each in added order', async () => {
    writeCollection([key('Wizard'), key('Frost Lance'), key('Sorcerer'), key('Cinder Hound')]);
    await act(() => library());
    await act(async () => collectionButton().click());
    await vi.waitFor(() =>
      expect(groups()).toEqual([
        ['Classes · 2', ['Wizard', 'Sorcerer']],
        ['Spells · 1', ['Frost Lance']],
        ['Creatures · 1', ['Cinder Hound']],
      ]),
    );
    expect(root.querySelector('.collection__group')?.getAttribute('data-type')).toBe('class');
  });

  it('lists each entry as an entry row linking to its page, with its key line', async () => {
    writeCollection([key('Cinder Hound')]);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(records)));
    await act(() => render(h(HeaderActions, { base: BASE }), root));
    await act(async () => collectionButton().click());
    await vi.waitFor(() => expect(root.querySelector('.entry-row__key')?.textContent).toBe('CR 2 · Monstrosity'));
    const hound = records.find((r) => r.name === 'Cinder Hound')!;
    expect(root.querySelector('.entry-row a')?.getAttribute('href')).toBe(hound.url);
  });

  it('removes an entry at once, keeps the drawer open, and moves focus to the next row’s Remove, else Close', async () => {
    writeCollection([key('Wizard'), key('Frost Lance'), key('Sorcerer')]);
    await act(() => library());
    await act(async () => collectionButton().click());
    await vi.waitFor(() => expect(groups()).toEqual([['Classes · 2', ['Wizard', 'Sorcerer']], ['Spells · 1', ['Frost Lance']]]));
    // Wizard's next row in the drawer is Sorcerer, in its group, not Frost Lance, added before it.
    await act(async () => remove('Wizard').click());
    expect(readCollection()).toEqual([key('Frost Lance'), key('Sorcerer')]);
    expect(drawer().open).toBe(true);
    expect(document.activeElement).toBe(remove('Sorcerer'));
    expect(bookmark('Wizard').getAttribute('aria-pressed')).toBe('false');
    expect(collectionButton().textContent).toBe('Collection, 2 entries');
    // With Wizard gone, Frost Lance is the first added, so Spells lead; the last row has no next one, and focus moves to Close.
    expect(groups()).toEqual([['Spells · 1', ['Frost Lance']], ['Classes · 1', ['Sorcerer']]]);
    await act(async () => remove('Sorcerer').click());
    expect(document.activeElement).toBe(root.querySelector('.panel-head__close'));
    await act(async () => remove('Frost Lance').click());
    expect(document.activeElement).toBe(root.querySelector('.panel-head__close'));
    expect(root.querySelector('.collection__empty')).not.toBeNull();
  });

  it('closes on Escape, Close, and the scrim, returning focus to the Collection button', async () => {
    writeCollection([key('Wizard')]);
    await act(() => library());
    const closers: [string, () => void][] = [
      ['Escape', () => void drawer().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))],
      ['Close', () => root.querySelector<HTMLButtonElement>('.panel-head__close')!.click()],
      ['the scrim', () => void drawer().dispatchEvent(new MouseEvent('click', { bubbles: true }))],
    ];
    for (const [, close] of closers) {
      await act(async () => collectionButton().click());
      expect(drawer().open).toBe(true);
      await act(async () => close());
      expect(drawer().open).toBe(false);
      expect(document.activeElement).toBe(collectionButton());
    }
  });

  it('stays open on a click inside the sheet', async () => {
    await act(() => library());
    await act(async () => collectionButton().click());
    await act(async () => void root.querySelector('.collection__empty')!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(drawer().open).toBe(true);
  });

  it('adds an entry by its bookmark: the count goes up, the toast confirms it, and the drawer lists it', async () => {
    const toast = document.createElement('div');
    toast.id = 'toast';
    document.body.append(toast);
    await act(() => library('?f.type=creature'));
    expect(bookmark('Cinder Hound').getAttribute('aria-pressed')).toBe('false');
    await act(async () => bookmark('Cinder Hound').click());
    expect(bookmark('Cinder Hound').getAttribute('aria-pressed')).toBe('true');
    expect(collectionButton().querySelector('.count')?.textContent).toBe('1');
    expect(toast.textContent).toContain('Cinder Hound');
    await act(async () => collectionButton().click());
    await vi.waitFor(() => expect(groups()).toEqual([['Creatures · 1', ['Cinder Hound']]]));
    await act(async () => root.querySelector<HTMLButtonElement>('.panel-head__close')!.click());
    await act(async () => bookmark('Cinder Hound').click());
    expect(toast.textContent).toContain('Cinder Hound');
    expect(readCollection()).toEqual([]);
    toast.remove();
  });
});
