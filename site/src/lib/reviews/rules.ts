// Every review gate in one place (docs/site/reviews.md#where-the-rules-live). The provider enforces
// these at its boundary; the UI calls them to decide what to show.
import { can } from '#site/lib/auth/permissions.ts';
import type { UserProfile } from '#site/lib/auth/types.ts';
import { isOfficial } from '#rulesets/module.ts';
import { MAX_COMMENT, MIN_COMMENT, type Review } from './types.ts';

/** Why a profile can't review an entry. */
export type ReviewBlock = 'guest' | 'forbidden' | 'official' | 'own-entry' | 'already-reviewed';

/** Why a comment can't be saved. */
export type CommentProblem = 'too-short' | 'too-long';

/** Official (SRD) entries are never reviewed. */
export const isReviewable = (entry: object): boolean => !isOfficial(entry);

/** The first reason `user` can't review `entry`, or null when they can. */
export function reviewBlock(
  user: UserProfile | null,
  entry: { author?: unknown },
  entryKey: string,
  reviews: readonly Review[],
): ReviewBlock | null {
  if (!user) return 'guest';
  if (!can(user, 'review')) return 'forbidden';
  if (!isReviewable(entry)) return 'official';
  if (entry.author === user.username) return 'own-entry';
  if (reviews.some((r) => r.entryKey === entryKey && r.authorId === user.id)) return 'already-reviewed';
  return null;
}

/** What is wrong with a comment, or null when its trimmed length is within bounds. */
export function commentProblem(text: string): CommentProblem | null {
  const length = text.trim().length;
  if (length < MIN_COMMENT) return 'too-short';
  if (length > MAX_COMMENT) return 'too-long';
  return null;
}
