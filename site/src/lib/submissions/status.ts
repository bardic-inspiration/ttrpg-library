// An entry's status (docs/site/user-library.md#status): derived from its record's slots and its latest submission, never
// stored on either. This is the only place a status is read off records.
import type { UserEntry } from '#site/lib/user-library/types.ts';
import type { Submission } from './types.ts';

export type EntryStatus = 'draft' | 'saved' | 'pending' | 'changes_requested' | 'approved' | 'published' | 'unpublishing' | 'rejected';

export interface StatusOf {
  status: EntryStatus;
  /** A saved entry with a working copy newer than its saved one. */
  unsaved: boolean;
}

/** A user entry, as a submission names it: its key and owner. Keys are per profile, so the owner tells two apart. */
export interface EntryRef {
  id: string;
  ownerId: string;
}

/** The user entry a submission is of. */
export const refOf = (s: Submission): EntryRef => ({ id: s.userEntryId, ownerId: s.ownerId });

/** Whether `s` is a submission of `entry`. */
export const isOf = (s: Submission, entry: EntryRef): boolean => s.userEntryId === entry.id && s.ownerId === entry.ownerId;

/** The submission that speaks for a user entry: its highest version. */
export function latestSubmission(submissions: readonly Submission[], entry: EntryRef): Submission | undefined {
  let latest: Submission | undefined;
  for (const s of submissions) if (isOf(s, entry) && (!latest || s.version > latest.version)) latest = s;
  return latest;
}

/** Every submission of a user entry, oldest version first. */
export const submissionsOf = (submissions: readonly Submission[], entry: EntryRef): Submission[] =>
  submissions.filter((s) => isOf(s, entry)).sort((a, b) => a.version - b.version);

/**
 * Whether `s` holds its entry's id against new entries: while it is in review, and once published, until a later version
 * of the entry is unpublished.
 */
export function holdsId(s: Submission, submissions: readonly Submission[]): boolean {
  if (s.status === 'pending' || s.status === 'changes_requested' || s.status === 'approved') return true;
  return s.status === 'published' && !submissions.some((o) => o.status === 'unpublished' && o.version > s.version && isOf(o, refOf(s)));
}

export function entryStatus(record: UserEntry, latest?: Submission): StatusOf {
  const unsaved = record.saved !== null && record.working !== null && (record.workingAt ?? '') > (record.savedAt ?? '');
  if (!record.saved) return { status: 'draft', unsaved: false };
  const live = record.publishedKey !== undefined;
  switch (latest?.status) {
    case 'pending':
    case 'changes_requested':
    case 'rejected':
      return { status: latest.status, unsaved };
    case 'approved':
      return { status: latest.kind === 'unpublish' ? 'unpublishing' : 'approved', unsaved };
    case 'published':
      return { status: live ? 'published' : 'saved', unsaved };
    default:
      // None, withdrawn, or unpublished: what the Library shows decides.
      return { status: live ? 'published' : 'saved', unsaved };
  }
}
