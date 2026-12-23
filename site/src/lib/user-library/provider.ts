// Swappable user-library provider contract and active provider registry, as the reviews provider does
// (docs/site/user-library.md#the-provider). A hosted adapter replaces the local one without UI changes.
import { createLocalUserLibraryProvider } from './local-provider.ts';
import type { DeleteBlock } from './rules.ts';
import type { Slot, UserEntry } from './types.ts';

/** Dispatched on `window` whenever this page changes the user library. */
export const USER_LIBRARY_EVENT = 'ttrpg-library:user-library';
/** Dispatched on `window` when a guest move, a first save, or a submission renamed records: `detail` maps each old key to its new one. */
export const USER_LIBRARY_RENAMED_EVENT = 'ttrpg-library:user-library-renamed';

/** Why a mutation was refused. */
export type UserLibraryErrorCode = 'not-found' | 'nothing-to-save' | 'bad-key' | 'taken' | DeleteBlock;

export type UserLibraryResult = { ok: true; entry: UserEntry } | { ok: false; code: UserLibraryErrorCode };

export interface UserLibraryProvider {
  /** The active profile's records; synchronous. A mutation is in the snapshot before its promise resolves. */
  getSnapshot(): UserEntry[];
  /** Calls `listener` on any change, in this page or another tab, or of the signed-in profile. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Writes the working copy under `key` (`<ruleset>/<type>/<id>`), creating a draft when the key is new. */
  autosave(key: string, slot: Slot): Promise<UserLibraryResult>;
  /**
   * Moves the working copy into the saved slot. A draft's first save fixes its id from its name, so the record it returns
   * may have a new key. With no working copy it changes nothing and returns `nothing-to-save`.
   */
  save(key: string): Promise<UserLibraryResult>;
  /** Drops the working copy of a saved entry; on a draft it removes the record. */
  discard(key: string): Promise<UserLibraryResult>;
  /** Copies the current slot (working, else saved) to a new draft `<id>-fork`, `-fork-2`, … linked by `forkOf`. */
  fork(key: string): Promise<UserLibraryResult>;
  /** Deletes the record; refused while it is submitted (`submitted`) or published (`published`). */
  remove(key: string): Promise<UserLibraryResult>;
  /** Puts back a record exactly as it was, for Undo; refused (`taken`) when its key is in use. */
  restore(entry: UserEntry): Promise<UserLibraryResult>;
  /**
   * Moves a record to `id`: its key, the entry and components in each slot, and the records forked from it follow, in one
   * write, and so do the other records' refs to it, unless `keepRefs`: another entry has the old id, and the refs mean that one. Refused (`taken`) when another record has that key.
   */
  rename(key: string, id: string, options?: { keepRefs?: boolean }): Promise<UserLibraryResult>;
  /** Sets or clears a record's `publishedKey`, for a release; a record whose key is gone is `not-found`. */
  markPublished(key: string, publishedKey: string | undefined): Promise<UserLibraryResult>;
  /** Moves every record of the signed-out guest partition into the signed-in one, renaming clashing ids. Returns how many moved. */
  moveGuestEntries(): Promise<number>;
}

let activeProvider: UserLibraryProvider | null = null;

/** The active provider, creating the local adapter on first access. */
export function getUserLibraryProvider(): UserLibraryProvider {
  if (!activeProvider) activeProvider = createLocalUserLibraryProvider();
  return activeProvider;
}

/** Replaces the active provider (for tests or a future hosted adapter). */
export function setUserLibraryProvider(provider: UserLibraryProvider): void {
  activeProvider = provider;
}

/** Resets the active provider so the next call creates a fresh local adapter; for tests. */
export function resetUserLibraryProvider(): void {
  activeProvider = null;
}
