// The Collection (docs/site/collection.md#the-collection): the entries a reader has gathered
// to print or download, in the order they were added. It lives in the browser's local storage,
// keyed by `<ruleset>/<type>/<id>`, partitioned per signed-in profile with the signed-out guest
// partition kept under `ttrpg-library:cart` so existing Collections survive. Every read and write
// is wrapped: with storage blocked, the Collection lasts only for the page. It isn't in the URL.
import { AUTH_SESSION_KEY } from '#site/lib/auth/local-provider.ts';
import { AUTH_EVENT } from '#site/lib/auth/provider.ts';
import { scopedKey, type PartitionScope } from '#site/lib/auth/scoped-storage.ts';

/** The local storage key the signed-out guest Collection is kept under. */
export const COLLECTION_STORAGE_KEY = 'ttrpg-library:cart';
/** Storage namespace used for user-partitioned Collections. */
export const COLLECTION_NAMESPACE = 'cart';
/** Dispatched on `window` whenever this page changes the Collection. */
export const COLLECTION_EVENT = 'ttrpg-library:cart';

/** The part of storage the Collection uses; `window.localStorage` in the browser. */
export interface CollectionStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** An entry's Collection key: `<ruleset>/<type>/<id>`. */
export const collectionKey = (entry: { ruleset: string; type: string; id: string }): string => `${entry.ruleset}/${entry.type}/${entry.id}`;

/** Storage key for the active profile's Collection (or the guest Collection when signed out). */
export function collectionStorageKey(scope?: PartitionScope): string {
  return scopedKey(COLLECTION_NAMESPACE, { scope, guestKey: COLLECTION_STORAGE_KEY });
}

// Per-partition in-memory copies, which hold the Collection while storage is blocked.
const pageCollections = new Map<string, string[]>();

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

function readKey(storageKey: string, store: CollectionStore | null): string[] {
  if (store) {
    try {
      const parsed = parse(store.getItem(storageKey));
      pageCollections.set(storageKey, parsed);
      return [...parsed];
    } catch {
      // Storage is blocked or holds something unreadable: keep the page's copy.
    }
  }
  return [...(pageCollections.get(storageKey) ?? [])];
}

function writeKey(storageKey: string, keys: string[], store: CollectionStore | null): string[] {
  const unique = [...new Set(keys)];
  pageCollections.set(storageKey, unique);
  try {
    store?.setItem(storageKey, JSON.stringify(unique));
  } catch {
    // Storage is blocked: the Collection lasts only for the page.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(COLLECTION_EVENT));
  return [...unique];
}

/** The active partition's Collection keys, in the order they were added. */
export function readCollection(store: CollectionStore | null = browserStore()): string[] {
  return readKey(collectionStorageKey(), store);
}

/** Replaces the active partition's Collection, and tells this page's listeners. */
export function writeCollection(keys: string[], store: CollectionStore | null = browserStore()): string[] {
  return writeKey(collectionStorageKey(), keys, store);
}

/** Reads the signed-out guest Collection regardless of who is currently signed in. */
export function readGuestCollection(store: CollectionStore | null = browserStore()): string[] {
  return readKey(COLLECTION_STORAGE_KEY, store);
}

/**
 * Copies the guest Collection's entries into `userId`'s Collection, preserving any entries
 * already in that user's Collection. Returns how many entries were added.
 */
export function copyGuestCollectionToUser(userId: string, store: CollectionStore | null = browserStore()): number {
  const guestKeys = readKey(COLLECTION_STORAGE_KEY, store);
  if (guestKeys.length === 0) return 0;
  const targetKey = collectionStorageKey({ kind: 'user', userId });
  const existing = readKey(targetKey, store);
  const have = new Set(existing);
  const added = guestKeys.filter((key) => !have.has(key));
  if (added.length > 0) writeKey(targetKey, [...existing, ...added], store);
  return added.length;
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
 * Calls `listener` whenever the active Collection changes—in this page, in another tab, or
 * because the signed-in profile changed. Returns the unsubscribe function.
 */
export function onCollectionChange(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === collectionStorageKey() || event.key === AUTH_SESSION_KEY) {
      listener();
    }
  };
  window.addEventListener(COLLECTION_EVENT, listener);
  window.addEventListener(AUTH_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(COLLECTION_EVENT, listener);
    window.removeEventListener(AUTH_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Resets all in-page copies; for tests. */
export function resetPageCollection(): void {
  pageCollections.clear();
}
