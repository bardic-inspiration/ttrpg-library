// The default user-library adapter (docs/site/user-library.md#partitioning-and-migration): the active profile's records
// in local storage under `scopedKey('user-library')`, so each profile and the signed-out guest keep their own. Like the
// Collection's store, every read and write is wrapped: with storage blocked, records last only for the page, and a
// store that can't be read is reset rather than thrown. The create page's old drafts key migrates in on the first read.
import { AUTH_SESSION_KEY } from '#site/lib/auth/local-provider.ts';
import { AUTH_EVENT } from '#site/lib/auth/provider.ts';
import { browserStorage, currentScope, scopedKey, type PartitionScope } from '#site/lib/auth/scoped-storage.ts';
import type { StorageBackend } from '#site/lib/auth/types.ts';
import { assignIds, renameRefs } from '#site/lib/create/components.ts';
import { idFor } from '#site/lib/create/meta.ts';
import { USER_LIBRARY_EVENT, USER_LIBRARY_RENAMED_EVENT, type UserLibraryErrorCode, type UserLibraryProvider, type UserLibraryResult } from './provider.ts';
import { getSubmissionsProvider } from '#site/lib/submissions/provider.ts';
import type { Submission } from '#site/lib/submissions/types.ts';
import { deleteBlock } from './rules.ts';
import { parseSlot, parseUserEntry, SITE_CONTENT_LICENSE, userEntryKey, type Slot, type UserEntry } from './types.ts';

/** The storage namespace of the user library. */
export const USER_LIBRARY_NAMESPACE = 'user-library';
/** The create page's old drafts key, read once to migrate it, then removed. */
export const LEGACY_DRAFTS_KEY = 'ttrpg-library:drafts';

export interface LocalUserLibraryOptions {
  /** Storage to use; `window.localStorage` when omitted, nothing when it is blocked. */
  store?: StorageBackend | null;
  /** Whose partition to use; the active auth session's when omitted. */
  scope?: () => PartitionScope;
  now?: () => Date;
  /** The submissions the delete rule reads; the active submissions provider's when omitted. */
  submissions?: () => readonly Submission[];
}

type Records = Record<string, UserEntry>;

/** The storage key of a partition's records. */
export const userLibraryStorageKey = (scope?: PartitionScope): string => scopedKey(USER_LIBRARY_NAMESPACE, { scope });

const ownerOf = (scope: PartitionScope): string => (scope.kind === 'user' ? scope.userId : 'guest');

/** Splits a key into its ruleset, type, and id, or returns null when it isn't `<ruleset>/<type>/<id>`. */
export function parseKey(key: string): { ruleset: string; type: string; id: string } | null {
  const parts = key.split('/');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) return null;
  const [ruleset, type, id] = parts as [string, string, string];
  return { ruleset, type, id };
}

/** The first of `id`, `<id>-2`, `<id>-3`, … whose key no record in `records` has. */
export function freeEntryId(records: Readonly<Records>, at: { ruleset: string; type: string; id: string }): string {
  let id = at.id;
  for (let n = 2; records[userEntryKey({ ...at, id })]; n++) id = `${at.id}-${n}`;
  return id;
}

/** A slot's copy under a new id: its components' ids and the entry's refs to them follow (docs/site/create.md#saving). */
const withId = (slot: Slot, id: string): Slot => assignIds({ ...slot.entry, id }, slot.components);

/** A record under a new id: its key, `entryId`, and the entry and components in each slot follow it. */
export function renamed(record: UserEntry, id: string): UserEntry {
  const slot = (s: Slot | null): Slot | null => (s ? withId(s, id) : null);
  return { ...record, id: userEntryKey({ ...record, id }), entryId: id, working: slot(record.working), saved: slot(record.saved) };
}

/** `records` with each `forkOf` that names a renamed record's old key following it to its new one. */
const followForks = (records: Readonly<Records>, renames: Readonly<Record<string, string>>): Records =>
  Object.fromEntries(Object.entries(records).map(([key, r]) => [key, r.forkOf !== undefined && renames[r.forkOf] ? { ...r, forkOf: renames[r.forkOf]! } : r]));

/** `records` with the refs that name a renamed record's old id following it, such as a subclass's to its author's own class. */
function followRefs(records: Readonly<Records>, renames: Readonly<Record<string, string>>): Records {
  const at = (key: string) => key.slice(key.indexOf('/') + 1);
  const slot = (s: Slot | null, refs: ReadonlyMap<string, string>): Slot | null => (s ? renameRefs(s, refs) : null);
  return Object.fromEntries(
    Object.entries(records).map(([key, r]) => {
      const refs = new Map(Object.entries(renames).flatMap(([from, to]) => (from.startsWith(`${r.ruleset}/`) ? [[at(from), at(to)] as const] : [])));
      return [key, refs.size > 0 ? { ...r, working: slot(r.working, refs), saved: slot(r.saved, refs) } : r];
    }),
  );
}

function parseRecords(raw: string | null): Records {
  if (raw === null) return {};
  const value: unknown = JSON.parse(raw);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('not a user library');
  const records: Records = {};
  for (const stored of Object.values(value)) {
    const record = parseUserEntry(stored);
    if (record) records[record.id] = record;
  }
  return records;
}

/** Reads the old drafts key as saved records; anything malformed in it is dropped. */
function legacyRecords(raw: string, ownerId: string): UserEntry[] {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  const found: UserEntry[] = [];
  for (const [key, draft] of Object.entries(value)) {
    const where = parseKey(key);
    const d = draft as { entry?: unknown; components?: unknown; updatedAt?: unknown; forkOf?: unknown };
    const slot = parseSlot(d);
    if (!where || !slot || typeof d.updatedAt !== 'string' || (d.forkOf !== undefined && typeof d.forkOf !== 'string')) continue;
    found.push({
      id: key,
      ownerId,
      ruleset: where.ruleset,
      type: where.type,
      entryId: where.id,
      name: slot.entry.name,
      working: null,
      workingAt: null,
      saved: slot,
      savedAt: d.updatedAt,
      ...(typeof d.forkOf === 'string' && { forkOf: d.forkOf }),
      license: SITE_CONTENT_LICENSE,
    });
  }
  return found;
}

/** An open create page keeps writing to its record's key; when the key changes, the page moves to the new one. */
function announceRenames(renames: Record<string, string>): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(USER_LIBRARY_RENAMED_EVENT, { detail: renames }));
}

export function createLocalUserLibraryProvider(options: LocalUserLibraryOptions = {}): UserLibraryProvider {
  const store = (): StorageBackend | null => (options.store !== undefined ? options.store : browserStorage());
  const scope = options.scope ?? (() => currentScope());
  const now = options.now ?? (() => new Date());
  const submissions = options.submissions ?? (() => getSubmissionsProvider().getSnapshot());
  /**
   * Keys `owner`'s submissions still name. A deleted entry's submissions stay in the store, so a new record never takes
   * one of these keys, or it would read as that entry's history.
   */
  const held = (owner: string): Records => {
    const found: Records = {};
    for (const s of submissions()) if (s.ownerId === owner) found[s.userEntryId] = true as unknown as UserEntry;
    return found;
  };
  // Per-partition copies, which hold the records while storage is blocked.
  const pages = new Map<string, Records>();
  const listeners = new Set<() => void>();

  function writeKey(storageKey: string, records: Records, notify = true): void {
    pages.set(storageKey, records);
    try {
      store()?.setItem(storageKey, JSON.stringify(records));
    } catch {
      // Storage is blocked: the records last only for the page.
    }
    if (notify) {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(USER_LIBRARY_EVENT));
      listeners.forEach((l) => l());
    }
  }

  function readKey(storageKey: string, owner: string): Records {
    const s = store();
    if (s) {
      let raw: string | null;
      try {
        raw = s.getItem(storageKey);
      } catch {
        return { ...(pages.get(storageKey) ?? {}) };
      }
      let records: Records;
      try {
        records = parseRecords(raw);
      } catch {
        // Unreadable: start over from none, so the next write leaves a good store.
        records = {};
        writeKey(storageKey, records, false);
      }
      records = migrate(s, storageKey, records, owner);
      pages.set(storageKey, records);
      return { ...records };
    }
    return { ...(pages.get(storageKey) ?? {}) };
  }

  /** `moving` under keys free in `taken`, each fork following its original, and the old key of each that changed. */
  function movedInto(taken: Readonly<Records>, moving: readonly UserEntry[]): { moved: Records; renames: Record<string, string> } {
    const moved: Records = {};
    const renames: Record<string, string> = {};
    for (const record of moving) {
      const id = freeEntryId({ ...taken, ...moved }, { ...record, id: record.entryId });
      const next = id === record.entryId ? record : renamed(record, id);
      if (next.id !== record.id) renames[record.id] = next.id;
      moved[next.id] = next;
    }
    return { moved: followRefs(followForks(moved, renames), renames), renames };
  }

  /** `record` in place of the one under `key`, its forks following; the caller writes the result and announces the rename. */
  const replaced = (records: Readonly<Records>, key: string, record: UserEntry): Records => {
    const { [key]: _old, ...others } = records;
    return { ...followForks(others, { [key]: record.id }), [record.id]: record };
  };

  /** Moves the old drafts key into this partition as saved records, once, and removes it. */
  function migrate(s: StorageBackend, storageKey: string, records: Records, owner: string): Records {
    let raw: string | null;
    try {
      raw = s.getItem(LEGACY_DRAFTS_KEY);
    } catch {
      return records;
    }
    if (raw === null) return records;
    const next = { ...records, ...movedInto(records, legacyRecords(raw, owner)).moved };
    writeKey(storageKey, next, false);
    try {
      s.removeItem(LEGACY_DRAFTS_KEY);
    } catch {
      // Storage is blocked: it migrates again on the next read, onto the same keys.
    }
    return next;
  }

  /**
   * The record a save writes: a draft's first save fixes its id, moving it to the free id of the name it has by then. A
   * record that already has a saved slot, a submission, or a published entry keeps its id, as a fork does, and so does a
   * name too short for one.
   */
  function firstSaveId(found: UserEntry, records: Records): UserEntry {
    const fixed = found.saved !== null || found.publishedKey !== undefined || found.forkOf !== undefined;
    const taken = held(found.ownerId);
    const wanted = idFor(found.working!.entry.name);
    if (fixed || taken[found.id] || wanted === 'untitled') return found;
    const { [found.id]: _self, ...others } = records;
    const id = freeEntryId({ ...taken, ...others }, { ...found, id: wanted });
    return id === found.entryId ? found : renamed(found, id);
  }

  const active = (): { key: string; owner: string } => {
    const sc = scope();
    return { key: userLibraryStorageKey(sc), owner: ownerOf(sc) };
  };
  const read = (): Records => {
    const { key, owner } = active();
    return readKey(key, owner);
  };
  const write = (records: Records): void => writeKey(active().key, records);
  const fail = (code: UserLibraryErrorCode): UserLibraryResult => ({ ok: false, code });
  const done = (entry: UserEntry): UserLibraryResult => ({ ok: true, entry });

  return {
    getSnapshot: () => Object.values(read()),
    subscribe(listener) {
      listeners.add(listener);
      const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === active().key || event.key === AUTH_SESSION_KEY) listener();
      };
      const onAuth = () => listener();
      if (typeof window !== 'undefined') {
        window.addEventListener('storage', onStorage);
        window.addEventListener(AUTH_EVENT, onAuth);
      }
      return () => {
        listeners.delete(listener);
        if (typeof window !== 'undefined') {
          window.removeEventListener('storage', onStorage);
          window.removeEventListener(AUTH_EVENT, onAuth);
        }
      };
    },
    async autosave(key, slot) {
      const where = parseKey(key);
      if (!where || slot.entry.ruleset !== where.ruleset || slot.entry.type !== where.type) return fail('bad-key');
      const records = read();
      const at = now().toISOString();
      const copy: Slot = structuredClone({ entry: slot.entry, components: slot.components });
      const found = records[key];
      const record: UserEntry = found
        ? { ...found, name: copy.entry.name, working: copy, workingAt: at }
        : {
            id: key,
            ownerId: active().owner,
            ruleset: where.ruleset,
            type: where.type,
            entryId: where.id,
            name: copy.entry.name,
            working: copy,
            workingAt: at,
            saved: null,
            savedAt: null,
            license: SITE_CONTENT_LICENSE,
          };
      write({ ...records, [key]: record });
      return done(record);
    },
    async save(key) {
      const records = read();
      const found = records[key];
      if (!found) return fail('not-found');
      if (!found.working) return fail('nothing-to-save');
      const draft = firstSaveId(found, records);
      const record: UserEntry = { ...draft, saved: draft.working, savedAt: now().toISOString(), working: null, workingAt: null };
      write(replaced(records, key, record));
      if (record.id !== key) announceRenames({ [key]: record.id });
      return done(record);
    },
    async discard(key) {
      const records = read();
      const found = records[key];
      if (!found) return fail('not-found');
      const { [key]: _gone, ...rest } = records;
      if (!found.saved) {
        write(rest);
        return done(found);
      }
      const record: UserEntry = { ...found, name: found.saved.entry.name, working: null, workingAt: null };
      write({ ...records, [key]: record });
      return done(record);
    },
    async fork(key) {
      const records = read();
      const found = records[key];
      const source = found?.working ?? found?.saved;
      if (!found || !source) return fail('not-found');
      const base = `${found.entryId.replace(/-fork(-\d+)?$/, '')}-fork`;
      let id = base;
      const taken = { ...held(found.ownerId), ...records };
      for (let n = 2; taken[userEntryKey({ ...found, id })]; n++) id = `${base}-${n}`;
      const slot: Slot = structuredClone(withId(source, id));
      const record: UserEntry = {
        id: userEntryKey({ ...found, id }),
        ownerId: found.ownerId,
        ruleset: found.ruleset,
        type: found.type,
        entryId: id,
        name: slot.entry.name,
        working: slot,
        workingAt: now().toISOString(),
        saved: null,
        savedAt: null,
        forkOf: key,
        license: found.license,
      };
      write({ ...records, [record.id]: record });
      return done(record);
    },
    async remove(key) {
      const records = read();
      const found = records[key];
      if (!found) return fail('not-found');
      const blocked = deleteBlock(found, submissions());
      if (blocked) return fail(blocked);
      const { [key]: _gone, ...rest } = records;
      write(rest);
      return done(found);
    },
    async restore(entry) {
      const record = parseUserEntry(entry);
      if (!record || !parseKey(record.id)) return fail('bad-key');
      const records = read();
      if (records[record.id]) return fail('taken');
      const owned = { ...structuredClone(record), ownerId: active().owner };
      write({ ...records, [owned.id]: owned });
      return done(owned);
    },
    async rename(key, id, { keepRefs = false } = {}) {
      const records = read();
      const found = records[key];
      if (!found) return fail('not-found');
      const record = renamed(found, id);
      if (record.id === key) return done(found);
      if (records[record.id]) return fail('taken');
      const next = replaced(records, key, record);
      write(keepRefs ? next : followRefs(next, { [key]: record.id }));
      announceRenames({ [key]: record.id });
      return done(record);
    },
    async markPublished(key, publishedKey) {
      const records = read();
      const found = records[key];
      if (!found) return fail('not-found');
      const { publishedKey: _old, ...rest } = found;
      const record: UserEntry = publishedKey === undefined ? rest : { ...rest, publishedKey };
      write({ ...records, [key]: record });
      return done(record);
    },
    async moveGuestEntries() {
      const sc = scope();
      if (sc.kind !== 'user') return 0;
      const guestKey = userLibraryStorageKey({ kind: 'guest' });
      const guest = readKey(guestKey, 'guest');
      const moving = Object.values(guest);
      if (moving.length === 0) return 0;
      const records = read();
      const { moved, renames } = movedInto({ ...held(sc.userId), ...records }, moving.map((record) => ({ ...record, ownerId: sc.userId })));
      writeKey(guestKey, {}, false);
      write({ ...records, ...moved });
      if (Object.keys(renames).length > 0) announceRenames(renames);
      return moving.length;
    },
  };
}
