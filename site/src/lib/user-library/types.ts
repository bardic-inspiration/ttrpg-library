// The user-library record (docs/site/user-library.md#the-record): one entry an author is making, with an autosaved
// working copy and a manually saved copy. Status is never stored here; `entryStatus` derives it.
import type { Entry } from '#site/lib/data/library.ts';

/** The license a user entry carries unless its author picks another: the one `LICENSE-CONTENT` grants. */
export const SITE_CONTENT_LICENSE = 'CC-BY-4.0';

/** One copy of an entry: the entry and the component entries it owns, in order (empty for types without components). */
export interface Slot {
  entry: Entry;
  components: Entry[];
}

export interface UserEntry {
  /** The record's key, `<ruleset>/<type>/<entryId>`. */
  id: string;
  /** The owning profile's id, or `guest` for a signed-out reader's record. */
  ownerId: string;
  ruleset: string;
  type: string;
  /** The entry's id, fixed at its first save. */
  entryId: string;
  /** The entry's name in its newest slot, for lists. */
  name: string;
  /** The autosaved copy, newer than `saved` when it exists. */
  working: Slot | null;
  workingAt: string | null;
  /** The copy the author last saved; null for a draft. */
  saved: Slot | null;
  savedAt: string | null;
  /** The key of the record this one was forked from. */
  forkOf?: string;
  license: string;
  /** Set once the entry is published; the library entry's key. */
  publishedKey?: string;
}

/** A record's key: `<ruleset>/<type>/<id>`. */
export const userEntryKey = (entry: { ruleset: string; type: string; id: string }): string => `${entry.ruleset}/${entry.type}/${entry.id}`;

/** The copy a reader sees and edits: the working copy, else the saved one. */
export const currentSlot = (record: UserEntry): Slot | null => record.working ?? record.saved;

/** When the record last changed: its working copy's time, else its saved copy's. */
export const changedAt = (record: UserEntry): string => record.workingAt ?? record.savedAt ?? '';

const isString = (value: unknown): value is string => typeof value === 'string';
const isEntryLike = (value: unknown): value is Entry => typeof value === 'object' && value !== null && isString((value as Partial<Entry>).id);

/** Reads a stored value as a slot, or null when it isn't one. */
export function parseSlot(value: unknown): Slot | null {
  if (typeof value !== 'object' || value === null) return null;
  const { entry, components } = value as Partial<Slot>;
  if (!isEntryLike(entry)) return null;
  if (components !== undefined && (!Array.isArray(components) || !components.every(isEntryLike))) return null;
  return { entry, components: components ?? [] };
}

/** Reads a stored value as a user entry, or null when it isn't fully valid (it is dropped, never shown half-valid). */
export function parseUserEntry(value: unknown): UserEntry | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (![r.id, r.ownerId, r.ruleset, r.type, r.entryId, r.name, r.license].every(isString)) return null;
  const working = r.working === null ? null : parseSlot(r.working);
  const saved = r.saved === null ? null : parseSlot(r.saved);
  if ((r.working !== null && !working) || (r.saved !== null && !saved)) return null;
  if (!working && !saved) return null;
  if (!(r.workingAt === null || isString(r.workingAt)) || !(r.savedAt === null || isString(r.savedAt))) return null;
  if ((working === null) !== (r.workingAt === null) || (saved === null) !== (r.savedAt === null)) return null;
  if (r.forkOf !== undefined && !isString(r.forkOf)) return null;
  if (r.publishedKey !== undefined && !isString(r.publishedKey)) return null;
  return {
    id: r.id as string,
    ownerId: r.ownerId as string,
    ruleset: r.ruleset as string,
    type: r.type as string,
    entryId: r.entryId as string,
    name: r.name as string,
    working,
    workingAt: r.workingAt as string | null,
    saved,
    savedAt: r.savedAt as string | null,
    ...(r.forkOf !== undefined && { forkOf: r.forkOf as string }),
    license: r.license as string,
    ...(r.publishedKey !== undefined && { publishedKey: r.publishedKey as string }),
  };
}
