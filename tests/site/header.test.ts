// @vitest-environment happy-dom
// The page header's search, cart menu, and Export (docs/site.md#page-header): off the Library,
// search opens the Library with the query when submitted; on the Library, the gallery's own search,
// which heads its menu, filters as the reader types. Export acts on the cart alone, on every page,
// and its accessible name says so. The cart menu removes, clears, and closes.
import { h, render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Gallery from '../../site/src/components/gallery/Gallery.tsx';
import HeaderActions, { resetHeaderLibrary } from '../../site/src/components/header/HeaderActions.tsx';
import SetActions from '../../site/src/components/export/SetActions.tsx';
import { modules, type ExportOptions, type Exporter } from '../../site/src/exporters/index.ts';
import { cartTarget } from '../../site/src/lib/gallery/selection.ts';
import { cartKey, readCart, resetPageCart, writeCart } from '../../site/src/lib/cart.ts';
import { resetView } from '../../site/src/lib/library-view.ts';
import { fixtureRecords, whole } from './gallery/helpers.ts';

const BASE = '/ttrpg-library/';
const records = await fixtureRecords();
const key = (name: string) => cartKey(records.find((r) => r.name === name)!);

let root: HTMLElement;
beforeEach(() => {
  resetPageCart();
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
const actions = () => root.querySelector('.set-actions')?.textContent ?? '';
const button = (text: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.startsWith(text))!;
const menuItem = (text: string) => [...root.querySelectorAll<HTMLButtonElement>('.menu-button__item')].find((b) => b.textContent === text)!;
const cartButton = () => root.querySelector<HTMLButtonElement>('.cart-menu > button')!;
const listed = () => [...root.querySelectorAll('.cart-menu__entry')].map((li) => [li.querySelector('.cart-menu__name')?.textContent, li.hasAttribute('data-removed')]);
const type = async (input: HTMLInputElement, value: string) => {
  input.value = value;
  await act(() => void input.dispatchEvent(new Event('input', { bubbles: true })));
};

describe('the header search', () => {
  const SEARCH = `${BASE}dnd-5e-2024/creature/`;

  it('is a labeled form that opens the defaultType page with the query, so it works without JavaScript', () => {
    const html = renderToString(h(HeaderActions, { base: BASE, search: SEARCH }));
    expect(html).toContain('<form class="header-search" role="search" action="/ttrpg-library/dnd-5e-2024/creature/" method="get">');
    expect(html).toMatch(/<label for="site-q">.*Search<\/label><input id="site-q" name="q" type="search" placeholder="Name"/);
  });

  it('renders no cart or Export until the island hydrates', () => {
    const html = renderToString(h(HeaderActions, { base: BASE }));
    expect(html).not.toContain('set-actions');
    expect(html).not.toContain('cart-menu');
  });

  it('submits to the type’s page from any other page', async () => {
    await act(() => render(h(HeaderActions, { base: BASE, search: SEARCH }), root));
    const submit = new Event('submit', { cancelable: true });
    root.querySelector('form')!.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(false);
  });

  it('leaves search out when the page gives it no target: a landing page or a type’s page, which have their own', () => {
    expect(renderToString(h(HeaderActions, { base: BASE, library: true }))).not.toContain('header-search');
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
    const before = root.querySelectorAll('.gallery__grid > li').length;
    await type(search(), 'wiz');
    const names = [...root.querySelectorAll('.gallery__grid article h3, .gallery__grid article h2')].map((n) => n.textContent);
    expect(root.querySelectorAll('.gallery__grid > li').length).toBeLessThan(before);
    expect(names.join(' ')).toMatch(/Wizard/);
    expect(root.querySelectorAll('[role="search"]')).toHaveLength(1);
  });

  it('shows the query from the Library’s URL', async () => {
    await act(() => library('?q=frost'));
    expect(search().value).toBe('frost');
  });
});

describe('Export (docs/export.md#controls)', () => {
  it('acts on the cart alone on the Library, and is disabled while it’s empty, whatever the filters show', async () => {
    await act(() =>
      render(
        h('div', null, h(HeaderActions, { base: BASE, library: true }), h(Gallery, { indexUrl: '', base: BASE, records, initialQuery: whole('?f.type=class') })),
        root,
      ),
    );
    expect(actions()).toContain('Export 0 in cart');
    expect(button('Export').disabled).toBe(true);
    await act(() => void writeCart([key('Cinder Hound'), key('Frost Lance')]));
    expect(actions()).toContain('Export 2 in cart');
    expect(button('Export').disabled).toBe(false);
  });

  it('acts on the cart on every other page, as on a detail page or a rules page', async () => {
    await act(() => render(h(HeaderActions, { base: BASE }), root));
    expect(actions()).toContain('Export 0 in cart');
    expect(button('Export').disabled).toBe(true);
    await act(() => void writeCart([key('Frost Lance')]));
    expect(actions()).toContain('Export 1 in cart');
    expect(button('Export').disabled).toBe(false);
  });

  it('prints the cart from another page in the order it was added, dropping what the library no longer has', async () => {
    const gone = 'dnd-5e-2024/creature/gone';
    writeCart([key('Cinder Hound'), gone, key('Frost Lance')]);
    const fetched: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      fetched.push(String(url));
      return new Response(JSON.stringify(records));
    });
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    await act(() => render(h(HeaderActions, { base: BASE }), root));
    expect(actions()).toContain('Export 3 in cart');
    await act(async () => button('Export').click());
    await act(async () => menuItem('Print').click());
    await vi.waitFor(() => expect(open).toHaveBeenCalled());
    expect(fetched).toEqual(['/ttrpg-library/library.json']);
    expect(open.mock.calls[0]![0]).toBe('/ttrpg-library/print/?ids=creature/cinder-hound,spell/frost-lance');
    expect(readCart()).toEqual([key('Cinder Hound'), key('Frost Lance')]);
  });

  it('skips a page type in PNG and lists it in the report', async () => {
    writeCart([key('Wizard'), key('Cinder Hound')]);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => new Response(String(url).endsWith('library.json') ? JSON.stringify(records) : '<div class="capture"></div>'));
    const capture = vi.fn(async () => new Blob(['png'], { type: 'image/png' }));
    const download = vi.fn();
    const png = { ...modules.png!, run: (items: never, options: ExportOptions) => modules.png!.run(items, { ...options, io: { capture, download } }) } as Exporter;
    await act(() => render(h(SetActions, { target: cartTarget(readCart()), base: BASE, pageTypes: ['dnd-5e-2024/class'], choices: [png], resolve: async (r) => r.map((e) => ({ ...e, name: records.find((x) => x.id === e.id)?.name })) }), root));
    await act(async () => button('Export').click());
    await act(async () => menuItem('PNG').click());
    await vi.waitFor(() => expect(download).toHaveBeenCalled());
    expect(capture).toHaveBeenCalledTimes(1);
    expect(download.mock.calls[0]![0]).toMatchObject({ name: 'cinder-hound.png' });
    expect(root.querySelector('.set-actions__status')?.textContent).toBe("Downloaded PNG. 1 thing didn't carry over.");
    expect(root.querySelector('.export-report')?.textContent).toContain('Wizard');
    expect(root.querySelector('.export-report')?.textContent).toContain('A page type has no image.');
  });

  it('says which entry a failed capture was, and downloads nothing', async () => {
    writeCart([key('Frost Lance'), key('Cinder Hound')]);
    const download = vi.fn();
    const capture = vi.fn(async (r: { url: string }) => (r.url.includes('cinder-hound') ? Promise.reject(new Error('404')) : new Blob(['png'])));
    const png = { ...modules.png!, run: (items: never, options: ExportOptions) => modules.png!.run(items, { ...options, io: { capture, download } }) } as Exporter;
    const named = async (r: { ruleset: string; type: string; id: string }[]) => r.map((e) => ({ ...e, name: records.find((x) => x.id === e.id)?.name }));
    await act(() => render(h(SetActions, { target: cartTarget(readCart()), base: BASE, choices: [png], resolve: named }), root));
    await act(async () => button('Export').click());
    await act(async () => menuItem('PNG').click());
    await vi.waitFor(() => expect(root.querySelector('.set-actions__status')?.textContent).toBe('PNG failed on Cinder Hound. Nothing downloaded.'));
    expect(download).not.toHaveBeenCalled();
  });

  it('says so when the library can’t be loaded, and runs nothing', async () => {
    writeCart([key('Frost Lance')]);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 500 }));
    const open = vi.spyOn(window, 'open');
    await act(() => render(h(HeaderActions, { base: BASE }), root));
    await act(async () => button('Export').click());
    await act(async () => menuItem('Print').click());
    await vi.waitFor(() => expect(root.querySelector('.set-actions__status')?.textContent).toBe('Print failed. Try again.'));
    expect(open).not.toHaveBeenCalled();
  });
});

describe('the cart menu (docs/site.md#gallery "Cart and set actions")', () => {
  const library = () =>
    render(
      h('div', null, h(HeaderActions, { base: BASE, library: true }), h(Gallery, { indexUrl: '', base: BASE, records, initialQuery: whole('?f.type=spell') })),
      root,
    );
  const inCart = (name: string) => root.querySelector<HTMLInputElement>(`input#${[...root.querySelectorAll('label')].find((l) => l.textContent === `In cart: ${name}`)!.htmlFor}`)!;

  it('is a menu button named for the cart’s count, beside Export, listing the entries by name and type', async () => {
    writeCart([key('Frost Lance'), key('Cinder Hound')]);
    await act(() => library());
    expect(cartButton().getAttribute('aria-label')).toBe('Cart, 2 entries');
    expect(cartButton().getAttribute('aria-expanded')).toBe('false');
    expect(cartButton().closest('.header-actions__cart')?.lastElementChild?.classList.contains('set-actions')).toBe(true);
    await act(async () => cartButton().click());
    expect(cartButton().getAttribute('aria-expanded')).toBe('true');
    await vi.waitFor(() => expect(listed()).toEqual([['Frost Lance Spell', false], ['Cinder Hound Creature', false]]));
  });

  it('marks a removed entry until it closes, then drops it, and its card’s "In cart" unchecks', async () => {
    writeCart([key('Frost Lance'), key('Cinder Hound')]);
    await act(() => library());
    expect(inCart('Frost Lance').checked).toBe(true);
    await act(async () => cartButton().click());
    await act(async () => button('Remove').click());
    expect(listed()).toEqual([['Frost Lance Spell', true], ['Cinder Hound Creature', false]]);
    expect(readCart()).toEqual([key('Frost Lance'), key('Cinder Hound')]);
    expect(inCart('Frost Lance').checked).toBe(true);
    await act(async () => button('Close').click());
    expect(readCart()).toEqual([key('Cinder Hound')]);
    expect(inCart('Frost Lance').checked).toBe(false);
    expect(cartButton().getAttribute('aria-label')).toBe('Cart, 1 entry');
    expect(document.activeElement).toBe(cartButton());
  });

  it('clears every entry, applied on Escape', async () => {
    writeCart([key('Frost Lance'), key('Cinder Hound')]);
    await act(() => library());
    await act(async () => cartButton().click());
    await act(async () => button('Clear').click());
    expect(listed().every(([, removed]) => removed)).toBe(true);
    await act(async () => void root.querySelector('.cart-menu')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(readCart()).toEqual([]);
    expect(cartButton().getAttribute('aria-expanded')).toBe('false');
  });

  it('closes when focus moves out of it', async () => {
    writeCart([key('Frost Lance')]);
    await act(() => library());
    await act(async () => cartButton().click());
    await act(async () => button('Remove').click());
    await act(async () => void root.querySelector('.cart-menu')!.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: search() })));
    expect(cartButton().getAttribute('aria-expanded')).toBe('false');
    expect(readCart()).toEqual([]);
  });

  it('loads names from library.json off the Library', async () => {
    writeCart([key('Wizard')]);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(records)));
    await act(() => render(h(HeaderActions, { base: BASE }), root));
    await act(async () => cartButton().click());
    await vi.waitFor(() => expect(listed()).toEqual([['Wizard Class', false]]));
  });
});
