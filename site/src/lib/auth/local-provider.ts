// Local, unencrypted authentication scaffold backed by browser localStorage.
// Designed for testing multi-profile access partitioning before a hosted auth provider is connected.
// Passwords are stored in plain JSON in localStorage and must never be used for real secrets.
import { AUTH_EVENT, type AuthProvider } from './provider.ts';
import { browserStorage, clearUserPartition } from './scoped-storage.ts';
import {
  USER_ROLES,
  type AuthResult,
  type AuthSession,
  type ProfileUpdateInput,
  type SignInInput,
  type SignUpInput,
  type StorageBackend,
  type UserProfile,
  type UserRole,
} from './types.ts';

/** Local storage key holding the list of local scaffold accounts. */
export const AUTH_ACCOUNTS_KEY = 'ttrpg-library:auth:accounts';
/** Local storage key holding the active signed-in user id, or absent when browsing as guest. */
export const AUTH_SESSION_KEY = 'ttrpg-library:auth:session';

const USERNAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,31}$/;
/** Usernames no account may take, in any casing: they are `author` values the content model already gives a meaning (docs/content-model.md#source-and-author). */
export const RESERVED_USERNAMES: readonly string[] = ['homebrew', 'publisher'];
const MIN_PASSWORD_LENGTH = 3;

interface StoredAccount extends UserProfile {
  /** Unencrypted password for the local preview scaffold. */
  password: string;
}

/** Seeded local test profiles covering every role tier. */
export const DEMO_ACCOUNTS: readonly StoredAccount[] = [
  {
    id: 'demo-user',
    username: 'pip',
    displayName: 'Pip Goodbarrel',
    role: 'user',
    bio: 'Spell collector',
    createdAt: '2026-01-01T00:00:00.000Z',
    password: 'demo',
  },
  {
    id: 'demo-moderator',
    username: 'sable',
    displayName: 'Sable Vance',
    role: 'moderator',
    bio: 'Rules moderator',
    createdAt: '2026-01-01T00:00:00.000Z',
    password: 'demo',
  },
  {
    id: 'demo-admin',
    username: 'archivist',
    displayName: 'The Archivist',
    role: 'admin',
    bio: 'Library keeper',
    createdAt: '2026-01-01T00:00:00.000Z',
    password: 'demo',
  },
];

function isValidRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

function toProfile(account: StoredAccount): UserProfile {
  return {
    id: account.id,
    username: account.username,
    displayName: account.displayName,
    role: account.role,
    bio: account.bio,
    createdAt: account.createdAt,
  };
}

function parseAccounts(raw: string | null): StoredAccount[] | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const accounts: StoredAccount[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      if (
        typeof record.id === 'string' &&
        typeof record.username === 'string' &&
        typeof record.displayName === 'string' &&
        isValidRole(record.role) &&
        typeof record.password === 'string'
      ) {
        accounts.push({
          id: record.id,
          username: record.username,
          displayName: record.displayName,
          role: record.role,
          bio: typeof record.bio === 'string' ? record.bio : '',
          createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
          password: record.password,
        });
      }
    }
    return accounts;
  } catch {
    return null;
  }
}

function generateUserId(username: string, existing: readonly StoredAccount[]): string {
  const slug = username.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const base = `user-${slug || 'member'}`;
  const used = new Set(existing.map((a) => a.id));
  if (!used.has(base)) return base;
  let suffix = 2;
  while (used.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function dispatchAuthEvent(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_EVENT));
}

/**
 * Creates a local, unencrypted AuthProvider backed by the given storage (defaults to
 * `window.localStorage`). When storage is unavailable or throws, state falls back to memory
 * for the life of the page.
 */
export function createLocalAuthProvider(explicitStore?: StorageBackend | null): AuthProvider {
  const resolveStore = (): StorageBackend | null =>
    explicitStore === undefined ? browserStorage() : explicitStore;

  let memoryAccounts: StoredAccount[] = DEMO_ACCOUNTS.map((a) => ({ ...a }));
  let memorySessionId: string | null = null;
  const localListeners = new Set<(session: AuthSession) => void>();

  function readAccounts(): StoredAccount[] {
    const store = resolveStore();
    if (!store) return memoryAccounts.map((a) => ({ ...a }));
    try {
      const raw = store.getItem(AUTH_ACCOUNTS_KEY);
      const parsed = parseAccounts(raw);
      if (parsed !== null) {
        memoryAccounts = parsed;
        return parsed.map((a) => ({ ...a }));
      }
      // First run or corrupted data: seed demo accounts so testing works out of the box.
      const seeded = DEMO_ACCOUNTS.map((a) => ({ ...a }));
      memoryAccounts = seeded;
      store.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(seeded));
      return seeded.map((a) => ({ ...a }));
    } catch {
      return memoryAccounts.map((a) => ({ ...a }));
    }
  }

  function writeAccounts(accounts: StoredAccount[]): void {
    memoryAccounts = accounts.map((a) => ({ ...a }));
    const store = resolveStore();
    if (store) {
      try {
        store.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(memoryAccounts));
      } catch {
        // Storage blocked: keep the in-memory copy for this page.
      }
    }
  }

  function readSessionId(): string | null {
    const store = resolveStore();
    if (!store) return memorySessionId;
    try {
      const raw = store.getItem(AUTH_SESSION_KEY);
      memorySessionId = raw && raw.trim() ? raw : null;
      return memorySessionId;
    } catch {
      return memorySessionId;
    }
  }

  function writeSessionId(userId: string | null): void {
    memorySessionId = userId;
    const store = resolveStore();
    if (store) {
      try {
        if (userId === null) store.removeItem(AUTH_SESSION_KEY);
        else store.setItem(AUTH_SESSION_KEY, userId);
      } catch {
        // Storage blocked: keep the in-memory copy for this page.
      }
    }
  }

  function getSessionSync(): AuthSession {
    const sessionId = readSessionId();
    if (!sessionId) return null;
    const accounts = readAccounts();
    const match = accounts.find((a) => a.id === sessionId);
    return match ? { user: toProfile(match) } : null;
  }

  function listProfilesSync(): UserProfile[] {
    return readAccounts().map(toProfile);
  }

  function notify(): void {
    if (typeof window !== 'undefined') {
      dispatchAuthEvent();
      return;
    }
    const session = getSessionSync();
    for (const listener of localListeners) listener(session);
  }

  return {
    isLocalScaffold: true,

    async getSession(): Promise<AuthSession> {
      return getSessionSync();
    },

    getSessionSync,

    async listProfiles(): Promise<UserProfile[]> {
      return listProfilesSync();
    },

    listProfilesSync,

    async signIn(input: SignInInput): Promise<AuthResult<UserProfile>> {
      const username = input.username.trim();
      const accounts = readAccounts();
      const match = accounts.find((a) => a.username.toLowerCase() === username.toLowerCase());
      if (!match || match.password !== input.password) {
        return { ok: false, code: 'INVALID_CREDENTIALS' };
      }
      writeSessionId(match.id);
      notify();
      return { ok: true, value: toProfile(match) };
    },

    async signUp(input: SignUpInput): Promise<AuthResult<UserProfile>> {
      const username = input.username.trim();
      if (!USERNAME_PATTERN.test(username) || RESERVED_USERNAMES.includes(username.toLowerCase())) {
        return { ok: false, code: 'INVALID_USERNAME' };
      }
      if (input.password.length < MIN_PASSWORD_LENGTH) {
        return { ok: false, code: 'INVALID_PASSWORD' };
      }
      const accounts = readAccounts();
      const taken = accounts.some((a) => a.username.toLowerCase() === username.toLowerCase());
      if (taken) {
        return { ok: false, code: 'USERNAME_TAKEN' };
      }
      const account: StoredAccount = {
        id: generateUserId(username, accounts),
        username,
        displayName: input.displayName?.trim() || username,
        role: input.role && isValidRole(input.role) ? input.role : 'user',
        bio: input.bio?.trim() ?? '',
        createdAt: new Date().toISOString(),
        password: input.password,
      };
      writeAccounts([...accounts, account]);
      writeSessionId(account.id);
      notify();
      return { ok: true, value: toProfile(account) };
    },

    async switchProfile(userId: string): Promise<AuthResult<UserProfile>> {
      const accounts = readAccounts();
      const match = accounts.find((a) => a.id === userId);
      if (!match) {
        return { ok: false, code: 'USER_NOT_FOUND' };
      }
      writeSessionId(match.id);
      notify();
      return { ok: true, value: toProfile(match) };
    },

    async signOut(): Promise<void> {
      writeSessionId(null);
      notify();
    },

    async updateProfile(patch: ProfileUpdateInput): Promise<AuthResult<UserProfile>> {
      const sessionId = readSessionId();
      if (!sessionId) {
        return { ok: false, code: 'NOT_SIGNED_IN' };
      }
      const accounts = readAccounts();
      const index = accounts.findIndex((a) => a.id === sessionId);
      if (index === -1) {
        return { ok: false, code: 'USER_NOT_FOUND' };
      }
      const current = accounts[index];
      if (!current) {
        return { ok: false, code: 'USER_NOT_FOUND' };
      }
      const updated: StoredAccount = {
        ...current,
        displayName: patch.displayName !== undefined ? patch.displayName.trim() || current.username : current.displayName,
        bio: patch.bio !== undefined ? patch.bio.trim() : current.bio,
        role: patch.role !== undefined && isValidRole(patch.role) ? patch.role : current.role,
      };
      const next = accounts.slice();
      next[index] = updated;
      writeAccounts(next);
      notify();
      return { ok: true, value: toProfile(updated) };
    },

    async deleteAccount(): Promise<AuthResult<void>> {
      const sessionId = readSessionId();
      if (!sessionId) {
        return { ok: false, code: 'NOT_SIGNED_IN' };
      }
      const accounts = readAccounts();
      const remaining = accounts.filter((a) => a.id !== sessionId);
      if (remaining.length === accounts.length) {
        return { ok: false, code: 'USER_NOT_FOUND' };
      }
      writeAccounts(remaining);
      writeSessionId(null);
      clearUserPartition(sessionId, resolveStore());
      notify();
      return { ok: true, value: undefined };
    },

    async resetDemoProfiles(): Promise<UserProfile[]> {
      const accounts = readAccounts();
      const byId = new Map(accounts.map((a) => [a.id, a]));
      for (const demo of DEMO_ACCOUNTS) byId.set(demo.id, { ...demo });
      const merged = [...byId.values()];
      writeAccounts(merged);
      notify();
      return merged.map(toProfile);
    },

    onAuthChange(listener: (session: AuthSession) => void): () => void {
      localListeners.add(listener);
      if (typeof window === 'undefined') {
        return () => {
          localListeners.delete(listener);
        };
      }
      const onStorage = (event: StorageEvent) => {
        if (event.key === AUTH_SESSION_KEY || event.key === AUTH_ACCOUNTS_KEY || event.key === null) {
          listener(getSessionSync());
        }
      };
      const onWindowAuth = () => {
        // Only fire when another provider instance in the same window dispatched AUTH_EVENT.
        if (!localListeners.has(listener)) return;
        listener(getSessionSync());
      };
      window.addEventListener('storage', onStorage);
      window.addEventListener(AUTH_EVENT, onWindowAuth);
      return () => {
        localListeners.delete(listener);
        window.removeEventListener('storage', onStorage);
        window.removeEventListener(AUTH_EVENT, onWindowAuth);
      };
    },
  };
}
