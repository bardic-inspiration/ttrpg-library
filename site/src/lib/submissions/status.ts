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

/** The submission that speaks for a user entry: its highest version. */
export function latestSubmission(submissions: readonly Submission[], userEntryId: string): Submission | undefined {
  let latest: Submission | undefined;
  for (const s of submissions) if (s.userEntryId === userEntryId && (!latest || s.version > latest.version)) latest = s;
  return latest;
}

/** Every submission of a user entry, oldest version first. */
export const submissionsOf = (submissions: readonly Submission[], userEntryId: string): Submission[] =>
  submissions.filter((s) => s.userEntryId === userEntryId).sort((a, b) => a.version - b.version);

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
