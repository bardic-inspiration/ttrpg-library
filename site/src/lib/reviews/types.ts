// The review record (docs/site/reviews.md#the-record): one reader's rating and comment on one entry.

/** Whole stars. */
export type StarRating = 1 | 2 | 3 | 4 | 5;

/** Every valid rating, ascending. */
export const STAR_RATINGS: readonly StarRating[] = [1, 2, 3, 4, 5];

/** A review's moderation state. A removed review keeps its text so an admin can restore it. */
export type ReviewState = 'live' | 'removed';

/** A profile's report of a review. */
export interface ReviewReport {
  by: string;
  at: string;
}

export interface Review {
  /** `rev-<n>`, unique in the store. */
  id: string;
  /** `<ruleset>/<type>/<id>`, the Collection's key. */
  entryKey: string;
  /** A `UserProfile.id`, or `seed-<slug>` for a seeded reviewer. */
  authorId: string;
  /** Display name copied at write time, so a rename or deleted account can't change what a page shows. */
  authorName: string;
  rating: StarRating;
  text: string;
  createdAt: string;
  updatedAt: string | null;
  state: ReviewState;
  /** Distinct reporters. "Reported" is derived, never stored. */
  reports: ReviewReport[];
  /** Who took it down and when; set by a takedown, cleared by a restore. */
  removedBy?: string;
  removedAt?: string;
  /** Marks sample reviews so a reset replaces only them. */
  seeded?: true;
}

/** Characters a comment needs, after trimming. */
export const MIN_COMMENT = 20;
/** Characters a comment allows, after trimming. */
export const MAX_COMMENT = 2000;

/** True for a live review that someone has reported and no moderator has cleared. */
export const isReported = (review: Review): boolean => review.state === 'live' && review.reports.length > 0;

const isString = (value: unknown): value is string => typeof value === 'string';

/** Reads a stored value as a review, or returns null when it isn't fully valid (it is dropped, never shown half-valid). */
export function parseReview(value: unknown): Review | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (!isString(r.id) || !isString(r.entryKey) || !isString(r.authorId) || !isString(r.authorName)) return null;
  if (!isString(r.createdAt) || !(r.updatedAt === null || isString(r.updatedAt))) return null;
  if (!STAR_RATINGS.includes(r.rating as StarRating)) return null;
  if (!isString(r.text) || r.text.length === 0) return null;
  if (r.state !== 'live' && r.state !== 'removed') return null;
  if (!Array.isArray(r.reports)) return null;
  const reports: ReviewReport[] = [];
  for (const item of r.reports) {
    const report = item as Record<string, unknown> | null;
    if (!report || !isString(report.by) || !isString(report.at)) return null;
    reports.push({ by: report.by, at: report.at });
  }
  const review: Review = {
    id: r.id,
    entryKey: r.entryKey,
    authorId: r.authorId,
    authorName: r.authorName,
    rating: r.rating as StarRating,
    text: r.text,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    state: r.state,
    reports,
  };
  if (isString(r.removedBy) && isString(r.removedAt) && r.state === 'removed') {
    review.removedBy = r.removedBy;
    review.removedAt = r.removedAt;
  }
  if (r.seeded === true) review.seeded = true;
  return review;
}
