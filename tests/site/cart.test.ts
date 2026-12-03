// @vitest-environment happy-dom
// The cart behind the Collection (docs/site.md#the-collection): adding and removing entries,
// keeping them across pages and reloads in local storage, working with storage blocked, dropping
// entries the library no longer has, the bookmark, and the set actions on the Collection.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EntryCart from '../../site/src/components/cart/EntryCart.tsx';
import Gallery from '../../site/src/components/gallery/Gallery.tsx';
import HeaderActions from '../../site/src/components/header/HeaderActions.tsx';
import {
  CART_EVENT,
  CART_STORAGE_KEY,
  cartKey,
  pruneCart,
  readCart,
  resetPageCart,
  setInCart,
  writeCart,
  type CartStore,
} from '../../site/src/lib/cart.ts';
import { resetView } from '../../site/src/lib/library-view.ts';
import { fixtureRecords } from './gallery/helpers.ts';
import { fixtureLibrary } from './library-fixtures.ts';

const BASE = '/ttrpg-library/';
const lib = await fixtureLibrary();
const records = await fixtureRecords();

/** A store backed by a plain map, as local storage would be. */
function memoryStore(): CartStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

/** A store that throws on every read and write, as blocked storage does. */
const blocked: CartStore = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
};

beforeEach(() => {
  resetPageCart();
  resetView();
  window.localStorage.clear();
});

describe('the cart (docs/site.md#the-collection)', () => {
  it('keys an entry by its ruleset, type, and id', () => {
    expect(cartKey({ ruleset: 'dnd-5e-2024', type: 'item', id: 'ring-of-protection' })).toBe('dnd-5e-2024/item/ring-of-protection');
  });

  it('adds entries in order and removes them', () => {
    const store = memoryStore();
    setInCart('r/spell/a', true, store);
    setInCart('r/spell/b', true, store);
    setInCart('r/spell/a', true, store);
    expect(readCart(store)).toEqual(['r/spell/b', 'r/spell/a']);
    setInCart('r/spell/b', false, store);
    expect(readCart(store)).toEqual(['r/spell/a']);
  });

  it('keeps the cart in storage, so it survives a new page or a reload', () => {
    const store = memoryStore();
    setInCart('r/spell/a', true, store);
    resetPageCart(); // a new page starts with no copy of its own
    expect(readCart(store)).toEqual(['r/spell/a']);
    expect(JSON.parse(store.data.get(CART_STORAGE_KEY)!)).toEqual(['r/spell/a']);
  });

  it('lasts only for the page when storage is blocked', () => {
    expect(readCart(blocked)).toEqual([]);
    setInCart('r/spell/a', true, blocked);
    setInCart('r/spell/b', true, blocked);
    expect(readCart(blocked)).toEqual(['r/spell/a', 'r/spell/b']);
    resetPageCart();
    expect(readCart(blocked)).toEqual([]);
  });

  it('reads unreadable storage as an empty cart', () => {
    const store = memoryStore();
    store.data.set(CART_STORAGE_KEY, '{"not":"a list"}');
    expect(readCart(store)).toEqual([]);
    store.data.set(CART_STORAGE_KEY, 'not json');
    expect(readCart(store)).toEqual([]);
  });

  it('drops entries the library no longer has, writing only when something dropped', () => {
    const store = memoryStore();
    writeCart(['r/spell/a', 'r/spell/gone', 'r/spell/b'], store);
    expect(pruneCart(new Set(['r/spell/a', 'r/spell/b']), store)).toEqual(['r/spell/a', 'r/spell/b']);
    expect(readCart(store)).toEqual(['r/spell/a', 'r/spell/b']);
    const write = vi.spyOn(store, 'setItem');
    pruneCart(new Set(['r/spell/a', 'r/spell/b']), store);
    expect(write).not.toHaveBeenCalled();
  });

  it('tells the page when it changes', () => {
    const heard = vi.fn();
    window.addEventListener(CART_EVENT, heard);
    setInCart('r/spell/a', true, memoryStore());
    window.removeEventListener(CART_EVENT, heard);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('the bookmark and a detail page’s Collection button (docs/site.md#the-collection)', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);
  });
  afterEach(() => {
    render(null, root);
    root.remove();
  });

  /** The Library: the gallery, and the page header's set export beside it (docs/site.md#page-header). */
  const library = (query: string) =>
    h('div', null, h(HeaderActions, { base: BASE, library: true }), h(Gallery, { indexUrl: '', base: BASE, records, initialQuery: query }));
  const bookmark = (name: string) =>
    root.querySelector<HTMLButtonElement>(`.bookmark[aria-label="Add ${name} to collection"], .bookmark[aria-label="Remove ${name} from collection"]`)!;
  const pressed = (name: string) => bookmark(name).getAttribute('aria-pressed') === 'true';

  it('adds an entry from its detail page, and the Library shows it in the Collection', async () => {
    const { entry } = lib.byId('frost-lance');
    await act(() => render(h(EntryCart, { entry, ready: true }), root));
    const add = () => root.querySelector<HTMLButtonElement>('.entry-cart')!;
    expect(add().textContent).toBe('Add to collection');
    expect(add().getAttribute('aria-pressed')).toBe('false');
    expect(add().classList.contains('button--primary')).toBe(true);
    await act(() => add().click());
    expect(add().textContent).toBe('In collection');
    expect(add().getAttribute('aria-pressed')).toBe('true');
    expect(readCart()).toEqual([cartKey(entry)]);

    // A new page: the Library reads the Collection back from local storage.
    render(null, root);
    resetPageCart();
    await act(() => render(library('?f.ruleset=dnd-5e-2024&f.type=spell'), root));
    expect(pressed('Frost Lance')).toBe(true);
    expect(root.querySelector('.collection-button > button')?.textContent).toBe('Collection, 1 entry');
    expect(root.querySelector('.set-actions')?.textContent).toContain('Export 1 in collection');
  });

  it('adds and removes entries from cards, and Export targets the Collection in the order they were added', async () => {
    await act(() => render(library('?f.ruleset=dnd-5e-2024&f.type=class'), root));
    expect(root.querySelector('.set-actions')?.textContent).toContain('Export 0 in collection');
    await act(() => bookmark('Wizard').click());
    await act(() => bookmark('Sorcerer').click());
    expect(readCart()).toEqual(['Wizard', 'Sorcerer'].map((name) => cartKey(records.find((r) => r.name === name)!)));
    expect(root.querySelector('.set-actions')?.textContent).toContain('Export 2 in collection');
    await act(() => bookmark('Sorcerer').click());
    expect(pressed('Sorcerer')).toBe(false);
    expect(root.querySelector('.set-actions')?.textContent).toContain('Export 1 in collection');
  });

  it('loads a Collection saved under ttrpg-library:cart unchanged', async () => {
    const saved = ['Wizard', 'Cinder Hound', 'Frost Lance'].map((name) => cartKey(records.find((r) => r.name === name)!));
    window.localStorage.setItem('ttrpg-library:cart', JSON.stringify(saved));
    await act(() => render(library('?f.ruleset=dnd-5e-2024&f.type=class'), root));
    expect(readCart()).toEqual(saved);
    expect(window.localStorage.getItem(CART_STORAGE_KEY)).toBe(JSON.stringify(saved));
    expect(pressed('Wizard')).toBe(true);
    expect(root.querySelector('.collection-button > button')?.textContent).toBe('Collection, 3 entries');
  });
});
