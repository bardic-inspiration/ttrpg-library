// Swappable reviews provider contract and active provider registry, as the auth provider does
// (docs/site/reviews.md#the-store). A hosted adapter replaces the local one without UI changes.
import { createLocalReviewsProvider } from './local-provider.ts';
import type { ReviewBlock, CommentProblem } from './rules.ts';
import type { Review, StarRating } from './types.ts';

/** Dispatched on `window` whenever this page changes the reviews. */
export const REVIEWS_EVENT = 'ttrpg-library:reviews';

/** Why a mutation was refused. */
export type ReviewErrorCode =
  | ReviewBlock
  | CommentProblem
  | 'invalid-rating'
  | 'not-found'
  | 'not-author'
  | 'own-review'
  | 'already-reported'
  | 'wrong-state';

export type ReviewResult = { ok: true; review: Review } | { ok: false; code: ReviewErrorCode };

/** The entry a review is about; the provider needs its author to refuse a review of your own entry. */
export interface ReviewTarget {
  entryKey: string;
  author?: unknown;
}

export interface ReviewsProvider {
  /** The cached reviews; synchronous. */
  getSnapshot(): Review[];
  /** Calls `listener` on any change, in this page or another tab. Returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
  add(target: ReviewTarget, input: { rating: number; text: string }): Promise<ReviewResult>;
  /** The author edits their own review. */
  edit(id: string, input: { rating: number; text: string }): Promise<ReviewResult>;
  /** The author deletes their own review. */
  remove(id: string): Promise<ReviewResult>;
  /** A signed-in reader reports another's live review, once. */
  report(id: string): Promise<ReviewResult>;
  /** A moderator dismisses a review's reports. */
  keep(id: string): Promise<ReviewResult>;
  /** A moderator removes a review from view. */
  takedown(id: string): Promise<ReviewResult>;
  /** An admin restores a removed review. */
  restore(id: string): Promise<ReviewResult>;
  /** Deletes every review by `authorId`: their own profile's, or any when an admin. Returns how many. */
  deleteBy(authorId: string): Promise<number>;
  /** Replaces the sample reviews with the seed set and keeps the reviews readers wrote. */
  resetSeed(): Promise<void>;
}

let activeProvider: ReviewsProvider | null = null;

/** The active provider, creating the local adapter on first access. */
export function getReviewsProvider(): ReviewsProvider {
  if (!activeProvider) activeProvider = createLocalReviewsProvider();
  return activeProvider;
}

/** Replaces the active provider (for tests or a future hosted adapter). */
export function setReviewsProvider(provider: ReviewsProvider): void {
  activeProvider = provider;
}

/** Resets the active provider so the next call creates a fresh local adapter; for tests. */
export function resetReviewsProvider(): void {
  activeProvider = null;
}

export type { StarRating };
