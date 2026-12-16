// Partitioned browser storage helpers: resolve a namespace to the active user's partition
// or the signed-out guest partition, and clean up or copy partitions on account changes.
import { getAuthProvider } from './provider.ts';
import type { AuthSession, StorageBackend } from './types.ts';

/** Prefix for signed-out guest namespaces (when no legacy key is given). */
export const GUEST_KEY_PREFIX = 'ttrpg-library:guest:';
/** Prefix for signed-in user namespaces: `ttrpg-library:user:<userId>:<namespace>`. */
export const USER_KEY_PREFIX = 'ttrpg-library:user:';

/** Storage partition owner. */
export type PartitionScope = { kind: 'guest' } | { kind: 'user'; userId: string };

/** Safely returns `window.localStorage`, or `null` when unavailable or blocked. */
export function browserStorage(): StorageBackend | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Returns the partition scope for a given session, or for the active auth session when omitted. */
export function currentScope(session: AuthSession | undefined = getAuthProvider().getSessionSync()): PartitionScope {
  return session?.user ? { kind: 'user', userId: session.user.id } : { kind: 'guest' };
}

/** Prefix shared by every storage key belonging to `userId`. */
export function userPartitionPrefix(userId: string): string {
  return `${USER_KEY_PREFIX}${userId}:`;
}

/**
 * Resolves a feature namespace (such as `'cart'` or `'drafts'`) to its storage key for the
 * given partition. Pass `guestKey` to preserve a legacy key for signed-out readers.
 */
export function scopedKey(
  namespace: string,
  options: { scope?: PartitionScope; guestKey?: string } = {},
): string {
  const scope = options.scope ?? currentScope();
  if (scope.kind === 'user') return `${userPartitionPrefix(scope.userId)}${namespace}`;
  return options.guestKey ?? `${GUEST_KEY_PREFIX}${namespace}`;
}

/** Lists all keys currently stored under `userId`'s partition. */
export function listUserPartitionKeys(userId: string, store: StorageBackend | null = browserStorage()): string[] {
  if (!store || typeof store.key !== 'function' || typeof store.length !== 'number') return [];
  const prefix = userPartitionPrefix(userId);
  const found: string[] = [];
  try {
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k !== null && k.startsWith(prefix)) found.push(k);
    }
  } catch {
    return [];
  }
  return found;
}

/** Removes every storage key belonging to `userId`. Returns how many keys were removed. */
export function clearUserPartition(userId: string, store: StorageBackend | null = browserStorage()): number {
  if (!store) return 0;
  const keys = listUserPartitionKeys(userId, store);
  let removed = 0;
  for (const key of keys) {
    try {
      store.removeItem(key);
      removed += 1;
    } catch {
      // Storage blocked: skip remaining writes.
    }
  }
  return removed;
}

/**
 * Copies a single namespaced value from one partition to another (for example, copying a
 * guest's Collection into a newly created account). Returns true when a value was copied.
 */
export function copyScopedItem(
  namespace: string,
  from: PartitionScope,
  to: PartitionScope,
  options: { guestKey?: string; store?: StorageBackend | null } = {},
): boolean {
  const store = options.store === undefined ? browserStorage() : options.store;
  if (!store) return false;
  const fromKey = scopedKey(namespace, { scope: from, guestKey: options.guestKey });
  const toKey = scopedKey(namespace, { scope: to, guestKey: options.guestKey });
  if (fromKey === toKey) return false;
  try {
    const raw = store.getItem(fromKey);
    if (raw === null) return false;
    store.setItem(toKey, raw);
    return true;
  } catch {
    return false;
  }
}
