// @vitest-environment happy-dom
// Authentication core, role capabilities, local scaffold provider, and partitioned storage.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_ACCOUNTS_KEY,
  AUTH_SESSION_KEY,
  DEMO_ACCOUNTS,
  createLocalAuthProvider,
} from '#site/lib/auth/local-provider.ts';
import { can, roleLabel } from '#site/lib/auth/permissions.ts';
import { AUTH_EVENT, getAuthProvider, resetAuthProvider, setAuthProvider } from '#site/lib/auth/provider.ts';
import {
  GUEST_KEY_PREFIX,
  USER_KEY_PREFIX,
  clearUserPartition,
  copyScopedItem,
  currentScope,
  listUserPartitionKeys,
  scopedKey,
} from '#site/lib/auth/scoped-storage.ts';
import { profileInitials, type StorageBackend } from '#site/lib/auth/types.ts';

function memoryStore(): StorageBackend & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const blockedStore: StorageBackend = {
  get length(): number {
    throw new Error('SecurityError');
  },
  key: () => {
    throw new Error('SecurityError');
  },
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

beforeEach(() => {
  window.localStorage.clear();
  resetAuthProvider();
});

describe('LocalAuthProvider', () => {
  it('seeds demo profiles covering all roles and starts signed out as guest', async () => {
    const store = memoryStore();
    const auth = createLocalAuthProvider(store);

    expect(await auth.getSession()).toBeNull();
    const profiles = await auth.listProfiles();
    expect(profiles.map((p) => p.role)).toEqual(['user', 'moderator', 'admin']);
    expect(profiles.length).toBe(DEMO_ACCOUNTS.length);
  });

  it.each(['Homebrew', ' PUBLISHER '])('keeps %s reserved without starting a session', async (username) => {
    const auth = createLocalAuthProvider(memoryStore());
    expect(await auth.signUp({ username, password: 'demo' })).toEqual({ ok: false, code: 'INVALID_USERNAME' });
    expect(await auth.getSession()).toBeNull();
  });

  it('signs up a new account, persists it, and rejects invalid or duplicate inputs', async () => {
    const store = memoryStore();
    const auth = createLocalAuthProvider(store);

    const badUser = await auth.signUp({ username: 'a', password: 'secret' });
    expect(badUser.ok).toBe(false);
    if (!badUser.ok) expect(badUser.code).toBe('INVALID_USERNAME');

    const badPass = await auth.signUp({ username: 'mira', password: '12' });
    expect(badPass.ok).toBe(false);
    if (!badPass.ok) expect(badPass.code).toBe('INVALID_PASSWORD');

    const created = await auth.signUp({
      username: 'mira',
      password: 'secret',
      displayName: 'Mira Thorn',
      bio: 'Dungeon master',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.value.username).toBe('mira');
    expect(created.value.displayName).toBe('Mira Thorn');
    expect(created.value.role).toBe('user');
    expect((await auth.getSession())?.user.id).toBe(created.value.id);

    const duplicate = await auth.signUp({ username: 'MIRA', password: 'other' });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) expect(duplicate.code).toBe('USERNAME_TAKEN');
  });

  it('signs in with case-insensitive username, rejects bad credentials, and signs out', async () => {
    const store = memoryStore();
    const auth = createLocalAuthProvider(store);

    const wrong = await auth.signIn({ username: 'pip', password: 'wrong' });
    expect(wrong.ok).toBe(false);
    if (!wrong.ok) expect(wrong.code).toBe('INVALID_CREDENTIALS');

    const signedIn = await auth.signIn({ username: 'PIP', password: 'demo' });
    expect(signedIn.ok).toBe(true);
    expect(auth.getSessionSync()?.user.username).toBe('pip');
    expect(store.data.get(AUTH_SESSION_KEY)).toBe('demo-user');

    await auth.signOut();
    expect(auth.getSessionSync()).toBeNull();
    expect(store.data.has(AUTH_SESSION_KEY)).toBe(false);
  });

  it('supports quick profile switching and profile updates', async () => {
    const store = memoryStore();
    const auth = createLocalAuthProvider(store);

    const switched = await auth.switchProfile!('demo-moderator');
    expect(switched.ok).toBe(true);
    expect(auth.getSessionSync()?.user.role).toBe('moderator');

    const missing = await auth.switchProfile!('does-not-exist');
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe('USER_NOT_FOUND');

    const updated = await auth.updateProfile({
      displayName: 'Sable the Wise',
      bio: 'Curator of homebrew',
      role: 'admin',
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.value.displayName).toBe('Sable the Wise');
    expect(updated.value.bio).toBe('Curator of homebrew');
    expect(updated.value.role).toBe('admin');

    // Blank displayName falls back to username.
    const cleared = await auth.updateProfile({ displayName: '   ' });
    expect(cleared.ok).toBe(true);
    if (cleared.ok) expect(cleared.value.displayName).toBe('sable');
  });

  it('deletes the signed-in account and wipes only its partitioned storage', async () => {
    const store = memoryStore();
    const auth = createLocalAuthProvider(store);

    const created = await auth.signUp({ username: 'tempuser', password: 'abc' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const uid = created.value.id;

    store.setItem(`${USER_KEY_PREFIX}${uid}:cart`, '["dnd-5e-2024/spell/fireball"]');
    store.setItem(`${USER_KEY_PREFIX}${uid}:drafts`, '{}');
    store.setItem(`${USER_KEY_PREFIX}demo-user:cart`, '["dnd-5e-2024/creature/goblin"]');
    store.setItem('ttrpg-library:cart', '["dnd-5e-2024/item/rope"]');

    const deleted = await auth.deleteAccount();
    expect(deleted.ok).toBe(true);
    expect(auth.getSessionSync()).toBeNull();
    expect(listUserPartitionKeys(uid, store)).toEqual([]);
    expect(store.getItem(`${USER_KEY_PREFIX}demo-user:cart`)).toBe('["dnd-5e-2024/creature/goblin"]');
    expect(store.getItem('ttrpg-library:cart')).toBe('["dnd-5e-2024/item/rope"]');
  });

  it('restores demo profiles while keeping custom accounts intact', async () => {
    const store = memoryStore();
    const auth = createLocalAuthProvider(store);

    await auth.signUp({ username: 'custom', password: 'abc' });
    await auth.switchProfile!('demo-user');
    await auth.deleteAccount();

    expect((await auth.listProfiles()).some((p) => p.id === 'demo-user')).toBe(false);

    const restored = await auth.resetDemoProfiles!();
    expect(restored.some((p) => p.id === 'demo-user')).toBe(true);
    expect(restored.some((p) => p.username === 'custom')).toBe(true);
  });

  it('works in memory when browser storage is blocked', async () => {
    const auth = createLocalAuthProvider(blockedStore);
    const created = await auth.signUp({ username: 'inmem', password: 'abc' });
    expect(created.ok).toBe(true);
    expect(auth.getSessionSync()?.user.username).toBe('inmem');
    await auth.signOut();
    expect(auth.getSessionSync()).toBeNull();
  });

  it('notifies subscribers once per change and reacts to cross-tab storage events', async () => {
    const auth = createLocalAuthProvider();
    setAuthProvider(auth);
    const spy = vi.fn();
    const unsub = auth.onAuthChange(spy);

    await auth.switchProfile!('demo-user');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]?.user.id).toBe('demo-user');

    // Simulate another tab signing out via localStorage.
    window.localStorage.removeItem(AUTH_SESSION_KEY);
    window.dispatchEvent(new StorageEvent('storage', { key: AUTH_SESSION_KEY, newValue: null }));
    expect(spy).toHaveBeenCalledTimes(2);
    expect(spy.mock.calls[1]?.[0]).toBeNull();

    // Direct AUTH_EVENT notifications also work.
    window.dispatchEvent(new Event(AUTH_EVENT));
    expect(spy).toHaveBeenCalledTimes(3);

    unsub();
    await auth.switchProfile!('demo-admin');
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('recovers cleanly if stored accounts JSON is corrupted', async () => {
    const store = memoryStore();
    store.setItem(AUTH_ACCOUNTS_KEY, '{not-json');
    const auth = createLocalAuthProvider(store);
    const profiles = await auth.listProfiles();
    expect(profiles.length).toBe(DEMO_ACCOUNTS.length);
  });
});

describe('permissions', () => {
  it('evaluates capabilities by role tier and denies guests', () => {
    expect(can(null, 'author')).toBe(false);
    expect(can({ role: 'user' }, 'author')).toBe(true);
    expect(can({ role: 'user' }, 'review')).toBe(true);
    expect(can({ role: 'user' }, 'moderate')).toBe(false);
    expect(can({ role: 'user' }, 'admin')).toBe(false);

    expect(can({ role: 'moderator' }, 'moderate')).toBe(true);
    expect(can({ role: 'moderator' }, 'admin')).toBe(false);

    expect(can({ role: 'admin' }, 'moderate')).toBe(true);
    expect(can({ role: 'admin' }, 'admin')).toBe(true);
  });

  it('provides labels for every role', () => {
    expect(roleLabel('user')).toBe('User');
    expect(roleLabel('moderator')).toBe('Moderator');
    expect(roleLabel('admin')).toBe('Admin');
  });
});

describe('scoped storage', () => {
  it('resolves guest keys with optional legacy override and user keys by userId', async () => {
    const auth = getAuthProvider();
    expect(currentScope()).toEqual({ kind: 'guest' });
    expect(scopedKey('drafts')).toBe(`${GUEST_KEY_PREFIX}drafts`);
    expect(scopedKey('cart', { guestKey: 'ttrpg-library:cart' })).toBe('ttrpg-library:cart');

    await auth.switchProfile!('demo-user');
    expect(currentScope()).toEqual({ kind: 'user', userId: 'demo-user' });
    expect(scopedKey('cart', { guestKey: 'ttrpg-library:cart' })).toBe(`${USER_KEY_PREFIX}demo-user:cart`);
    expect(scopedKey('drafts')).toBe(`${USER_KEY_PREFIX}demo-user:drafts`);
  });

  it('copies a scoped item between partitions and clears a user partition', () => {
    const store = memoryStore();
    store.setItem('ttrpg-library:cart', '["dnd-5e-2024/spell/shield"]');

    const copied = copyScopedItem(
      'cart',
      { kind: 'guest' },
      { kind: 'user', userId: 'demo-user' },
      { guestKey: 'ttrpg-library:cart', store },
    );
    expect(copied).toBe(true);
    expect(store.getItem(`${USER_KEY_PREFIX}demo-user:cart`)).toBe('["dnd-5e-2024/spell/shield"]');

    expect(clearUserPartition('demo-user', store)).toBe(1);
    expect(store.getItem(`${USER_KEY_PREFIX}demo-user:cart`)).toBeNull();
    expect(store.getItem('ttrpg-library:cart')).toBe('["dnd-5e-2024/spell/shield"]');
  });
});

describe('profileInitials', () => {
  it('derives initials from multi-word names, single words, and username fallback', () => {
    expect(profileInitials({ displayName: 'Pip Goodbarrel', username: 'pip' })).toBe('PG');
    expect(profileInitials({ displayName: 'Archivist', username: 'archivist' })).toBe('AR');
    expect(profileInitials({ displayName: '', username: 'sable' })).toBe('SA');
  });
});
