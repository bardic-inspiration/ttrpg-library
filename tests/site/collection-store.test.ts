// @vitest-environment happy-dom
// The Collection store (docs/site/collection.md#the-collection): adding and removing entries,
// keeping them across pages and reloads in local storage, working with storage blocked, dropping
// entries the library no longer has, the bookmark, and the set actions on the Collection.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CollectButton from '#site/components/collection/CollectButton.tsx';
import Gallery from '#site/components/gallery/Gallery.tsx';
import HeaderActions from '#site/components/header/HeaderActions.tsx';
import {
  COLLECTION_EVENT,
  COLLECTION_STORAGE_KEY,
  collectionKey,
  pruneCollection,
  readCollection,
  resetPageCollection,
  setCollected,
  writeCollection,
  type CollectionStore,
} from '#site/lib/collection/store.ts';
import { resetView } from '#site/lib/data/library-view.ts';
import { fixtureRecords } from './gallery/helpers.ts';
import { fixtureLibrary } from '#tests/support/library-fixtures.ts';

const BASE = '/ttrpg-library/';
const lib = await fixtureLibrary();
const records = await fixtureRecords();

/** A store backed by a plain map, as local storage would be. */
function memoryStore(): CollectionStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

/** A store that throws on every read and write, as blocked storage does. */
const blocked: CollectionStore = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
};

beforeEach(() => {
  resetPageCollection();
  resetView();
  window.localStorage.clear();
});

describe('the Collection (docs/site/collection.md#the-collection)', () => {
  it('keys an entry by its ruleset, type, and id', () => {
    expect(collectionKey({ ruleset: 'dnd-5e-2024', type: 'item', id: 'ring-of-protection' })).toBe('dnd-5e-2024/item/ring-of-protection');
  });

  it('adds entries in order and removes them', () => {
    const store = memoryStore();
    setCollected('r/spell/a', true, store);
    setCollected('r/spell/b', true, store);
    setCollected('r/spell/a', true, store);
    expect(readCollection(store)).toEqual(['r/spell/b', 'r/spell/a']);
    setCollected('r/spell/b', false, store);
    expect(readCollection(store)).toEqual(['r/spell/a']);
  });

  it('keeps the Collection in storage, so it survives a new page or a reload', () => {
    const store = memoryStore();
    setCollected('r/spell/a', true, store);
    resetPageCollection(); // a new page starts with no copy of its own
    expect(readCollection(store)).toEqual(['r/spell/a']);
    expect(JSON.parse(store.data.get(COLLECTION_STORAGE_KEY)!)).toEqual(['r/spell/a']);
  });

  it('lasts only for the page when storage is blocked', () => {
    expect(readCollection(blocked)).toEqual([]);
    setCollected('r/spell/a', true, blocked);
    setCollected('r/spell/b', true, blocked);
    expect(readCollection(blocked)).toEqual(['r/spell/a', 'r/spell/b']);
    resetPageCollection();
    expect(readCollection(blocked)).toEqual([]);
  });

  it('reads unreadable storage as an empty Collection', () => {
    const store = memoryStore();
    store.data.set(COLLECTION_STORAGE_KEY, '{"not":"a list"}');
    expect(readCollection(store)).toEqual([]);
    store.data.set(COLLECTION_STORAGE_KEY, 'not json');
    expect(readCollection(store)).toEqual([]);
  });

  it('drops entries the library no longer has, writing only when something dropped', () => {
    const store = memoryStore();
    writeCollection(['r/spell/a', 'r/spell/gone', 'r/spell/b'], store);
    expect(pruneCollection(new Set(['r/spell/a', 'r/spell/b']), store)).toEqual(['r/spell/a', 'r/spell/b']);
    expect(readCollection(store)).toEqual(['r/spell/a', 'r/spell/b']);
    const write = vi.spyOn(store, 'setItem');
    pruneCollection(new Set(['r/spell/a', 'r/spell/b']), store);
    expect(write).not.toHaveBeenCalled();
  });

  it('tells the page when it changes', () => {
    const heard = vi.fn();
    window.addEventListener(COLLECTION_EVENT, heard);
    setCollected('r/spell/a', true, memoryStore());
    window.removeEventListener(COLLECTION_EVENT, heard);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('the bookmark and a detail page’s Collection button (docs/site/collection.md#the-collection)', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);
  });
  afterEach(() => {
    render(null, root);
    root.remove();
  });

  /** The Library: the gallery, and the page header's Collection beside it (docs/site/shell.md#page-header). */
  const library = (query: string) =>
    h('div', null, h(HeaderActions, { base: BASE, library: true }), h(Gallery, { indexUrl: '', base: BASE, records, initialQuery: query }));
  const bookmark = (name: string) =>
    root.querySelector<HTMLButtonElement>(`.bookmark[aria-label="Add ${name} to collection"], .bookmark[aria-label="Remove ${name} from collection"]`)!;
  const pressed = (name: string) => bookmark(name).getAttribute('aria-pressed') === 'true';

  it('adds an entry from its detail page, and the Library shows it in the Collection', async () => {
    const { entry } = lib.byId('frost-lance');
    await act(() => render(h(CollectButton, { entry, ready: true }), root));
    const add = () => root.querySelector<HTMLButtonElement>('.collect-button')!;
    expect(add().textContent).toBe('Add to collection');
    expect(add().getAttribute('aria-pressed')).toBe('false');
    expect(add().classList.contains('button--primary')).toBe(true);
    await act(() => add().click());
    expect(add().textContent).toBe('In collection');
    expect(add().getAttribute('aria-pressed')).toBe('true');
    expect(readCollection()).toEqual([collectionKey(entry)]);

    // A new page: the Library reads the Collection back from local storage.
    render(null, root);
    resetPageCollection();
    await act(() => render(library('?f.ruleset=dnd-5e-2024&f.type=spell'), root));
    expect(pressed('Frost Lance')).toBe(true);
    expect(root.querySelector('.collection-button > button')?.textContent).toBe('Collection, 1 entry');
    expect(root.querySelector('.set-actions__title')?.textContent).toBe('Export 1 entry');
  });

  it('adds and removes entries from cards, and Export targets the Collection in the order they were added', async () => {
    await act(() => render(library('?f.ruleset=dnd-5e-2024&f.type=class'), root));
    expect(root.querySelector('.set-actions')).toBeNull();
    await act(() => bookmark('Wizard').click());
    await act(() => bookmark('Sorcerer').click());
    expect(readCollection()).toEqual(['Wizard', 'Sorcerer'].map((name) => collectionKey(records.find((r) => r.name === name)!)));
    expect(root.querySelector('.set-actions__title')?.textContent).toBe('Export 2 entries');
    await act(() => bookmark('Sorcerer').click());
    expect(pressed('Sorcerer')).toBe(false);
    expect(root.querySelector('.set-actions__title')?.textContent).toBe('Export 1 entry');
  });

  it('loads a Collection saved under ttrpg-library:cart unchanged', async () => {
    const saved = ['Wizard', 'Cinder Hound', 'Frost Lance'].map((name) => collectionKey(records.find((r) => r.name === name)!));
    window.localStorage.setItem('ttrpg-library:cart', JSON.stringify(saved));
    await act(() => render(library('?f.ruleset=dnd-5e-2024&f.type=class'), root));
    expect(readCollection()).toEqual(saved);
    expect(window.localStorage.getItem(COLLECTION_STORAGE_KEY)).toBe(JSON.stringify(saved));
    expect(pressed('Wizard')).toBe(true);
    expect(root.querySelector('.collection-button > button')?.textContent).toBe('Collection, 3 entries');
  });
});
