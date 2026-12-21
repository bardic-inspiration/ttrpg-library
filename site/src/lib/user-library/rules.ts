// The user library's gates (docs/site/user-library.md#submission-rules). The provider enforces these at its boundary.
import { entryStatus, latestSubmission } from '#site/lib/submissions/status.ts';
import type { Submission } from '#site/lib/submissions/types.ts';
import type { UserEntry } from './types.ts';

/** Why a record can't be deleted: a submitted entry withdraws first; a published one is unpublished, never deleted. */
export type DeleteBlock = 'submitted' | 'published';

export function deleteBlock(record: UserEntry, submissions: readonly Submission[]): DeleteBlock | null {
  const { status } = entryStatus(record, latestSubmission(submissions, record));
  if (status === 'pending' || status === 'changes_requested' || status === 'approved' || status === 'unpublishing') return 'submitted';
  // A rejected or withdrawn update leaves the live entry in the Library: it is still published.
  if (status === 'published' || record.publishedKey !== undefined) return 'published';
  return null;
}
