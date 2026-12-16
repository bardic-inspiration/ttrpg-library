// The one place a mean, histogram, or ranking score is computed (docs/site/reviews.md#the-formula).
import { type Review } from './types.ts';

/** Weight of the prior in the weighted rating, in reviews. */
export const RATING_PRIOR_WEIGHT = 5;
/** Live reviews an entry needs to be ranked. */
export const MIN_REVIEWS_RANKED = 3;

export interface ReviewSummary {
  count: number;
  /** 0 when there are no reviews. */
  mean: number;
  /** Counts of 1 to 5 stars. */
  histogram: [number, number, number, number, number];
}

const live = (reviews: readonly Review[]): Review[] => reviews.filter((r) => r.state === 'live');

function summarizeLive(list: readonly Review[]): ReviewSummary {
  const histogram: ReviewSummary['histogram'] = [0, 0, 0, 0, 0];
  let total = 0;
  for (const r of list) {
    histogram[r.rating - 1]! += 1;
    total += r.rating;
  }
  return { count: list.length, mean: list.length ? total / list.length : 0, histogram };
}

/** The live reviews of one entry: count, mean, and histogram. Removed reviews don't count. */
export function summarize(reviews: readonly Review[], entryKey: string): ReviewSummary {
  return summarizeLive(live(reviews).filter((r) => r.entryKey === entryKey));
}

/** The mean of every live review, the prior `C` of the weighted rating. */
export function globalMean(reviews: readonly Review[]): number {
  return summarizeLive(live(reviews)).mean;
}

/** `(v / (v + m)) * R + (m / (v + m)) * C`: the mean pulled toward the global mean when reviews are few. */
export function weightedScore(count: number, mean: number, prior: number): number {
  return (count / (count + RATING_PRIOR_WEIGHT)) * mean + (RATING_PRIOR_WEIGHT / (count + RATING_PRIOR_WEIGHT)) * prior;
}

export interface RankedEntry extends ReviewSummary {
  entryKey: string;
  score: number;
}

/**
 * Entries with at least `MIN_REVIEWS_RANKED` live reviews, best first: by score, then count, then
 * the name `nameOf` gives the key (the key when omitted). `type` keeps one type's entries.
 * Callers pass only reviews of reviewable entries, so the prior covers those alone.
 */
export function rankedEntries(
  reviews: readonly Review[],
  options: { type?: string; nameOf?: (entryKey: string) => string } = {},
): RankedEntry[] {
  const prior = globalMean(reviews);
  const keys = [...new Set(live(reviews).map((r) => r.entryKey))];
  const nameOf = options.nameOf ?? ((key: string) => key);
  return keys
    .filter((key) => !options.type || key.split('/')[1] === options.type)
    .map((entryKey) => {
      const s = summarize(reviews, entryKey);
      return { entryKey, ...s, score: weightedScore(s.count, s.mean, prior) };
    })
    .filter((e) => e.count >= MIN_REVIEWS_RANKED)
    .sort((a, b) => b.score - a.score || b.count - a.count || nameOf(a.entryKey).localeCompare(nameOf(b.entryKey)));
}

export interface ScoredSummary extends ReviewSummary {
  /** The weighted rating: what Rating sorts and Top rated rank by. */
  score: number;
}

/**
 * Every entry with a live review, by entry key: its summary and weighted score. Unlike
 * `rankedEntries`, an entry under `MIN_REVIEWS_RANKED` is kept, for a list to show its mean.
 */
export function scoredSummaries(reviews: readonly Review[]): Map<string, ScoredSummary> {
  const prior = globalMean(reviews);
  const out = new Map<string, ScoredSummary>();
  for (const key of new Set(live(reviews).map((r) => r.entryKey))) {
    const s = summarize(reviews, key);
    out.set(key, { ...s, score: weightedScore(s.count, s.mean, prior) });
  }
  return out;
}
