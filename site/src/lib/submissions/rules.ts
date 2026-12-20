// Every submission gate in one place (docs/site/user-library.md#submission-rules). The provider enforces these at its
// boundary; the UI calls them to decide what to show.
import type { UserProfile } from '#site/lib/auth/types.ts';
import type { UserEntry } from '#site/lib/user-library/types.ts';
import { entryStatus, latestSubmission } from './status.ts';
import { MAX_TEXT, MIN_TEXT, type Submission } from './types.ts';

/** Why an entry can't be submitted. */
export type SubmitBlock = 'guest' | 'not-owner' | 'no-saved' | 'problems' | 'already-pending' | 'policy';
/** Why an entry can't be unpublished. */
export type UnpublishBlock = 'guest' | 'not-owner' | 'not-published';
/** Why a comment, reply, or reason can't be sent. */
export type TextProblem = 'too-short' | 'too-long';

/** The first reason `user` can't submit `record`, or null when they can. */
export function submitBlock(
  user: Pick<UserProfile, 'id'> | null,
  record: UserEntry | undefined,
  problems: number,
  submissions: readonly Submission[],
  policyChecked: boolean,
): SubmitBlock | null {
  if (!user) return 'guest';
  if (!record || record.ownerId !== user.id) return 'not-owner';
  if (!record.saved) return 'no-saved';
  if (problems > 0) return 'problems';
  const status = entryStatus(record, latestSubmission(submissions, record.id)).status;
  if (status === 'pending' || status === 'changes_requested' || status === 'approved' || status === 'unpublishing') return 'already-pending';
  if (!policyChecked) return 'policy';
  return null;
}

/** The first reason `user` can't unpublish `record`, or null when they can: only its owner, only while it is published. */
export function unpublishBlock(user: Pick<UserProfile, 'id'> | null, record: UserEntry | undefined, submissions: readonly Submission[]): UnpublishBlock | null {
  if (!user) return 'guest';
  if (!record || record.ownerId !== user.id) return 'not-owner';
  return entryStatus(record, latestSubmission(submissions, record.id)).status === 'published' ? null : 'not-published';
}

/** What is wrong with a comment, reply, or reason, or null when its trimmed length is within bounds. */
export function textProblem(text: string): TextProblem | null {
  const length = text.trim().length;
  if (length < MIN_TEXT) return 'too-short';
  if (length > MAX_TEXT) return 'too-long';
  return null;
}
