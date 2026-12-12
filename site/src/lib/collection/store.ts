// The Collection (docs/site/gallery.md#gallery "Collection and set actions"): the entries a reader has gathered
// to print or download, in the order they were added. It lives in the browser's local storage,
// keyed by `<ruleset>/<type>/<id>`, so it survives page changes and reloads. Every read and write
// is wrapped: with storage blocked, the Collection lasts only for the page. It isn't in the URL.

/** The local storage key the Collection is kept under. */
export const COLLECTION_STORAGE_KEY = 'ttrpg-library:cart';
/** Dispatched on `window` whenever this page changes the Collection. */
export const COLLECTION_EVENT = 'ttrpg-library:cart';

/** The part of storage the Collection uses; `window.localStorage` in the browser. */
export interface CollectionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** An entry's Collection key: `<ruleset>/<type>/<id>`. */
export const collectionKey = (entry: { ruleset: string; type: string; id: string }): string => `${entry.ruleset}/${entry.type}/${entry.id}`;

// The page's own copy, which is the whole collection while storage is blocked.
let pageCollection: string[] = [];

function browserStore(): CollectionStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function parse(raw: string | null): string[] {
  if (raw === null) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key): key is string => typeof key === 'string'))];
}

/** The Collection's keys, in the order they were added. */
export function readCollection(store: CollectionStore | null = browserStore()): string[] {
  if (store) {
    try {
      pageCollection = parse(store.getItem(COLLECTION_STORAGE_KEY));
    } catch {
      // Storage is blocked or holds something unreadable: keep the page's copy.
    }
  }
  return [...pageCollection];
}

/** Replaces the Collection, and tells this page's listeners. */
export function writeCollection(keys: string[], store: CollectionStore | null = browserStore()): string[] {
  pageCollection = [...new Set(keys)];
  try {
    store?.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(pageCollection));
  } catch {
    // Storage is blocked: the Collection lasts only for the page.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(COLLECTION_EVENT));
  return [...pageCollection];
}

/** Adds an entry to the end of the Collection, or removes it. */
export function setCollected(key: string, on: boolean, store: CollectionStore | null = browserStore()): string[] {
  const keys = readCollection(store).filter((k) => k !== key);
  return writeCollection(on ? [...keys, key] : keys, store);
}

/** Adds entries to the end of the Collection in the order given, skipping those already in it. Returns how many it added. */
export function collectAll(keys: readonly string[], store: CollectionStore | null = browserStore()): number {
  const current = readCollection(store);
  const have = new Set(current);
  const added = [...new Set(keys)].filter((key) => !have.has(key));
  if (added.length > 0) writeCollection([...current, ...added], store);
  return added.length;
}

/** Drops entries the library no longer has. Writes only when something dropped out. */
export function pruneCollection(known: ReadonlySet<string>, store: CollectionStore | null = browserStore()): string[] {
  const keys = readCollection(store);
  const kept = keys.filter((key) => known.has(key));
  return kept.length === keys.length ? keys : writeCollection(kept, store);
}

/**
 * Calls `listener` whenever the Collection changes, in this page or another tab. Returns the
 * unsubscribe function.
 */
export function onCollectionChange(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === COLLECTION_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener(COLLECTION_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(COLLECTION_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Resets the page's copy; for tests. */
export function resetPageCollection(): void {
  pageCollection = [];
}
