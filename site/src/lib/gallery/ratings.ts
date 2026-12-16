// The rating a list shows, joined onto library.json records at view time (docs/site/reviews.md#lists).
// Reviews are browser data, so ratings never enter library.json: a record gains its mean, count, and
// weighted score as the `rating`, `reviews`, and `ratingScore` pseudo-paths, and every filter, sort,
// and cell reads them as it reads any facet.

import { isReviewable } from '../reviews/rules.ts';
import { scoredSummaries } from '../reviews/summary.ts';
import type { Review } from '../reviews/types.ts';
import { collectionKey } from '../collection/store.ts';
import { RATING, RATING_SCORE, REVIEWS, type LibraryRecord } from './config.ts';

/** What a list reads of one entry's reviews. */
export interface RecordRating {
  mean: number;
  count: number;
  score: number;
}

/** The rating of each reviewable record that has a live review, by its collection key. */
export function ratingsFor(records: readonly LibraryRecord[], reviews: readonly Review[]): Map<string, RecordRating> {
  const summaries = scoredSummaries(reviews);
  const out = new Map<string, RecordRating>();
  for (const record of records) {
    const key = collectionKey(record);
    const s = summaries.get(key);
    if (s && isReviewable(record)) out.set(key, { mean: s.mean, count: s.count, score: s.score });
  }
  return out;
}

/** The records with their ratings joined on; a record with none, and every official one, comes back as it is. */
export function withRatings(records: LibraryRecord[], reviews: readonly Review[]): LibraryRecord[] {
  if (reviews.length === 0) return records;
  const ratings = ratingsFor(records, reviews);
  if (ratings.size === 0) return records;
  return records.map((record) => {
    const rating = ratings.get(collectionKey(record));
    return rating ? { ...record, facets: { ...record.facets, [RATING]: rating.mean, [REVIEWS]: rating.count, [RATING_SCORE]: rating.score } } : record;
  });
}

/** The joined rating a record carries, or null when it has none. */
export function ratingOf(record: Pick<LibraryRecord, 'facets'>): { mean: number; count: number } | null {
  const mean = record.facets[RATING];
  const count = record.facets[REVIEWS];
  return typeof mean === 'number' && typeof count === 'number' ? { mean, count } : null;
}
