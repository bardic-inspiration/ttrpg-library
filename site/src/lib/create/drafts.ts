// The create page's drafts (docs/site/create.md#drafts): the active profile's user-library records
// (docs/site/user-library.md), read and written through the user-library provider. These names stay for the create page
// and its Drafts dialog; each reads a record's working copy, else its saved one.
import type { Entry } from '#site/lib/data/library.ts';
import type { StorageBackend } from '#site/lib/auth/types.ts';
import { currentScope, type PartitionScope } from '#site/lib/auth/scoped-storage.ts';
import { getSubmissionsProvider } from '#site/lib/submissions/provider.ts';
import { createLocalUserLibraryProvider, freeEntryId, LEGACY_DRAFTS_KEY, renamed } from '#site/lib/user-library/local-provider.ts';
import { getUserLibraryProvider, type UserLibraryProvider } from '#site/lib/user-library/provider.ts';
import { changedAt, currentSlot, userEntryKey, type UserEntry } from '#site/lib/user-library/types.ts';

/** The old local storage key drafts were kept under; read once, to migrate it into the user library. */
export const DRAFTS_STORAGE_KEY = LEGACY_DRAFTS_KEY;

/** Storage for a draft store of its own, outside the active provider; for tests. */
export type DraftStore = StorageBackend;

export interface SavedDraft {
  entry: Entry;
  /** Component entries owned by this draft's parent, in order; empty for types without components. */
  components: Entry[];
  /** An ISO timestamp: when the record last changed. */
  updatedAt: string;
  /** The key of the draft this one was forked from (docs/site/create.md#fork-and-compare). Kept beside the entry, never in it. */
  forkOf?: string;
}

/** A draft's key: `<ruleset>/<type>/<id>`. */
export const draftKey = userEntryKey;

// A provider per store passed in (tests), each on the guest partition, with the clock the caller gave.
let clock = new Date();
let stores = new WeakMap<DraftStore, UserLibraryProvider>();

function provider(store: DraftStore | undefined, now?: Date): UserLibraryProvider {
  if (now) clock = now;
  if (!store) return getUserLibraryProvider();
  let found = stores.get(store);
  if (!found) {
    const scope = (): PartitionScope => ({ kind: 'guest' });
    found = createLocalUserLibraryProvider({ store, scope, now: () => clock });
    stores.set(store, found);
  }
  return found;
}

const asDraft = (record: UserEntry): SavedDraft & { key: string } => {
  const slot = currentSlot(record)!;
  return { key: record.id, entry: slot.entry, components: slot.components, updatedAt: changedAt(record), ...(record.forkOf && { forkOf: record.forkOf }) };
};

const records = (store?: DraftStore): Record<string, UserEntry> => Object.fromEntries(provider(store).getSnapshot().map((r) => [r.id, r]));

/** The drafts of a ruleset and type, most recently changed first. */
export function listDrafts(ruleset: string, type: string, store?: DraftStore): (SavedDraft & { key: string })[] {
  return provider(store)
    .getSnapshot()
    .filter((r) => r.ruleset === ruleset && r.type === type)
    .map(asDraft)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function loadDraft(key: string, store?: DraftStore): SavedDraft | undefined {
  const record = records(store)[key];
  if (!record) return undefined;
  const { key: _key, ...draft } = asDraft(record);
  return draft;
}

/** Whether the record under `key` has a saved slot (an entry), not only a working one (a draft). */
export function isSavedDraft(key: string, store?: DraftStore): boolean {
  return records(store)[key]?.saved != null;
}

/**
 * The id a draft's first save takes: its own, or with `-2`, `-3`, and so on when another record already has it, so a first
 * save never replaces another draft. `except` is the key of the draft being saved, which doesn't count against itself.
 */
export function freeId(entry: { ruleset: string; type: string; id: string }, store?: DraftStore, except?: string): string {
  const { [except ?? '']: _self, ...others } = records(store);
  // A deleted entry's submissions still name its key, so a new draft doesn't take it.
  const scope = store ? undefined : currentScope();
  const owner = scope?.kind === 'user' ? scope.userId : undefined;
  const held = owner ? Object.fromEntries(getSubmissionsProvider().getSnapshot().filter((s) => s.ownerId === owner).map((s) => [s.userEntryId, true])) : {};
  return freeEntryId({ ...held, ...others } as Record<string, UserEntry>, entry);
}

/** Writes `entry` (and its `components`) as the working copy under its own key, without saving it. Returns the key. */
export function autosaveDraft(entry: Entry, now: Date = new Date(), store?: DraftStore, components: Entry[] = [], key: string = draftKey(entry)): string {
  void provider(store, now).autosave(key, { entry, components });
  return key;
}

/**
 * Saves `entry` (and its `components`): writes it as the working copy under `key`, then checkpoints it. Returns the key,
 * which a draft's first save moves to the id of its name.
 */
export function saveDraft(entry: Entry, now: Date = new Date(), store?: DraftStore, components: Entry[] = [], key: string = draftKey(entry)): string {
  autosaveDraft(entry, now, store, components, key);
  const p = provider(store, now);
  const before = new Set(p.getSnapshot().map((r) => r.id));
  void p.save(key);
  return p.getSnapshot().find((r) => !before.has(r.id))?.id ?? key;
}

/**
 * Forks a draft: a copy of its current entry under a new id (`<id>-fork`, then `-fork-2`, and so on), with `forkOf` set to the
 * original's key. The two edit independently afterwards. Returns the new key, or undefined when `key` isn't a draft.
 */
export function forkDraft(key: string, now: Date = new Date(), store?: DraftStore): string | undefined {
  const p = provider(store, now);
  const before = new Set(p.getSnapshot().map((r) => r.id));
  void p.fork(key);
  return p.getSnapshot().find((r) => !before.has(r.id))?.id;
}

/** Drafts grouped for the menu: each draft with the forks of it after it, a fork whose original is gone standing alone. */
export function groupForks<T extends { key: string; forkOf?: string }>(drafts: T[]): { draft: T; fork: boolean }[] {
  const keys = new Set(drafts.map((d) => d.key));
  const roots = drafts.filter((d) => !d.forkOf || !keys.has(d.forkOf));
  const under = (parent: string): { draft: T; fork: boolean }[] =>
    drafts.filter((d) => d.forkOf === parent).flatMap((d) => [{ draft: d, fork: true }, ...under(d.key)]);
  return roots.flatMap((d) => [{ draft: d, fork: false }, ...under(d.key)]);
}

/** Deletes a draft and returns its whole record, for `restoreDraft`; undefined when nothing was deleted. */
export function deleteDraft(key: string, store?: DraftStore): UserEntry | undefined {
  const record = records(store)[key];
  void provider(store).remove(key);
  return records(store)[key] ? undefined : record;
}

/** Puts a deleted record back as it was, under a free id when another draft has taken its key since. */
export function restoreDraft(record: UserEntry, store?: DraftStore): void {
  const id = freeId({ ...record, id: record.entryId }, store);
  void provider(store).restore(id === record.entryId ? record : renamed(record, id));
}

/** Forgets the per-store providers, as a page load does; for tests. */
export function resetPageDrafts(): void {
  stores = new WeakMap();
}
