// An entry's status (docs/site/user-library.md#status): derived from its record's slots, never stored on it. This is the
// only place a status is read off records.
import type { UserEntry } from '#site/lib/user-library/types.ts';

export type EntryStatus = 'draft' | 'saved';

export interface StatusOf {
  status: EntryStatus;
  /** A saved entry with a working copy newer than its saved one. */
  unsaved: boolean;
}

export function entryStatus(record: UserEntry): StatusOf {
  if (!record.saved) return { status: 'draft', unsaved: false };
  return { status: 'saved', unsaved: record.working !== null && (record.workingAt ?? '') > (record.savedAt ?? '') };
}
