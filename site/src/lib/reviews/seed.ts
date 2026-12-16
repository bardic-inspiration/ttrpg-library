// The sample reviews (config/review-seed.json) as stored reviews.
import seedJson from '@library/config/review-seed.json' with { type: 'json' };
import type { Review, StarRating } from './types.ts';

/** One sample review as written in `config/review-seed.json`. */
export interface SeedReview {
  entry: string;
  author: string;
  /** A profile id when the sample review is by a demo profile; otherwise one is made from `author`. */
  authorId?: string;
  rating: number;
  text: string;
  at: string;
  /** How many distinct sample readers reported it. */
  reports?: number;
  removed?: true;
}

export const SEED_REVIEWS: readonly SeedReview[] = seedJson as SeedReview[];

const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The seed as stored reviews, with ids `rev-<n>` starting after `firstNumber`. */
export function seedToReviews(seed: readonly SeedReview[] = SEED_REVIEWS, firstNumber = 1): Review[] {
  return seed.map((s, i) => ({
    id: `rev-${firstNumber + i}`,
    entryKey: s.entry,
    authorId: s.authorId ?? `seed-${slug(s.author)}`,
    authorName: s.author,
    rating: s.rating as StarRating,
    text: s.text,
    createdAt: s.at,
    updatedAt: null,
    state: s.removed ? 'removed' : 'live',
    reports: Array.from({ length: s.reports ?? 0 }, (_, n) => ({ by: `seed-reporter-${n + 1}`, at: s.at })),
    seeded: true,
  }));
}
