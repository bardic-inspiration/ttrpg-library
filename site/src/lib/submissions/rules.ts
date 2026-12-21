// Every submission gate in one place (docs/site/user-library.md#submission-rules). The provider enforces these at its
// boundary; the UI calls them to decide what to show.
import { can } from '#site/lib/auth/permissions.ts';
import type { UserProfile } from '#site/lib/auth/types.ts';
import type { UserEntry } from '#site/lib/user-library/types.ts';
import { entryStatus, latestSubmission } from './status.ts';
import { MAX_TEXT, MIN_TEXT, type Release, type Submission } from './types.ts';

/** Why an entry can't be submitted. */
export type SubmitBlock = 'guest' | 'not-owner' | 'no-saved' | 'problems' | 'already-pending' | 'policy';
/** Why an entry can't be unpublished. */
export type UnpublishBlock = 'guest' | 'not-owner' | 'not-published' | 'in-review';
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
  const status = entryStatus(record, latestSubmission(submissions, record)).status;
  if (status === 'pending' || status === 'changes_requested' || status === 'approved' || status === 'unpublishing') return 'already-pending';
  if (!policyChecked) return 'policy';
  return null;
}

/**
 * The first reason `user` can't unpublish `record`, or null when they can: only its owner, only while it is in the Library
 * (a rejected update leaves it there), and not while a submission of it is in review.
 */
export function unpublishBlock(user: Pick<UserProfile, 'id'> | null, record: UserEntry | undefined, submissions: readonly Submission[]): UnpublishBlock | null {
  if (!user) return 'guest';
  if (!record || record.ownerId !== user.id) return 'not-owner';
  if (record.publishedKey === undefined) return 'not-published';
  const { status } = entryStatus(record, latestSubmission(submissions, record));
  return status === 'pending' || status === 'changes_requested' || status === 'approved' || status === 'unpublishing' ? 'in-review' : null;
}

/** What is wrong with a comment, reply, or reason, or null when its trimmed length is within bounds. */
export function textProblem(text: string): TextProblem | null {
  const length = text.trim().length;
  if (length < MIN_TEXT) return 'too-short';
  if (length > MAX_TEXT) return 'too-long';
  return null;
}

/** A moderator's decisions on a submission. */
export type Decision = 'approve' | 'comment' | 'reject';
/** Why a moderator can't decide on a submission. */
export type DecideBlock = 'guest' | 'forbidden' | 'own-submission' | 'wrong-status' | 'waiting-on-author';

/**
 * The first reason `user` can't make `decision` on `submission`, or null when they can. Moderators decide on pending and
 * changes-requested submissions; Approve waits while changes are requested; only an admin decides on their own.
 */
export function decideBlock(user: Pick<UserProfile, 'id' | 'role'> | null, submission: Submission, decision: Decision): DecideBlock | null {
  if (!user) return 'guest';
  if (!can(user, 'moderate')) return 'forbidden';
  if (submission.ownerId === user.id && !can(user, 'admin')) return 'own-submission';
  if (submission.status !== 'pending' && submission.status !== 'changes_requested') return 'wrong-status';
  if (decision === 'approve' && submission.status === 'changes_requested') return 'waiting-on-author';
  return null;
}

/** Why a release can't start. */
export type ReleaseBlock = 'guest' | 'forbidden' | 'empty' | 'running';

/** The first reason `user` can't start a release, or null when they can: admins only, with something approved and no release running. */
export function releaseBlock(user: Pick<UserProfile, 'role'> | null, submissions: readonly Submission[], releases: readonly Release[] = []): ReleaseBlock | null {
  if (!user) return 'guest';
  if (!can(user, 'admin')) return 'forbidden';
  if (!submissions.some((s) => s.status === 'approved')) return 'empty';
  if (releases.some((r) => r.status !== 'published')) return 'running';
  return null;
}
