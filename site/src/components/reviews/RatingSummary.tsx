// An entry's review summary (docs/site/reviews.md#on-the-detail-page): the large rating and the count, or a
// line saying there are no reviews yet, and a five-row histogram of pressed buttons that narrow the list to
// one rating.
import { useRef } from 'preact/hooks';
import { STAR_RATINGS, type StarRating } from '#site/lib/reviews/types.ts';
import type { ReviewSummary } from '#site/lib/reviews/summary.ts';
import Button from '../shared/Button.tsx';
import Rating from '../shared/Rating.tsx';
import './reviews.css';

export interface RatingSummaryProps {
  summary: ReviewSummary;
  /** The rating the list is narrowed to. */
  only: StarRating | null;
  onOnly: (rating: StarRating | null) => void;
  /** Filtering may leave only the review shown separately under Your review. */
  empty?: boolean;
}

export default function RatingSummary({ summary, only, onOnly, empty = false }: RatingSummaryProps) {
  const bars = useRef<HTMLDivElement>(null);
  const clear = () => {
    const active = bars.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]:not(:disabled)');
    (active ?? bars.current?.querySelector<HTMLButtonElement>('button:not(:disabled)'))?.focus();
    onOnly(null);
  };

  return (
    <div class="rating-tally">
      {summary.count === 0 ? (
        <p class="reviews__note">No reviews yet</p>
      ) : (
        <>
          <div class="rating-tally__total">
            <Rating mean={summary.mean} count={summary.count} size="large" label />
          </div>
          <div ref={bars} class="rating-tally__bars" role="group" aria-label="Filter reviews by rating">
            {[...STAR_RATINGS].reverse().map((n) => {
              const count = summary.histogram[n - 1]!;
              return (
                <Button
                  key={n}
                  variant="ghost"
                  class="rating-tally__row"
                  aria-pressed={only === n}
                  disabled={count === 0}
                  onClick={() => onOnly(only === n ? null : n)}
                >
                  <span class="visually-hidden">{`${n} ${n === 1 ? 'star' : 'stars'}, ${count} ${count === 1 ? 'review' : 'reviews'}`}</span>
                  <span aria-hidden="true">{n}★</span>
                  <span class="rating-tally__track" aria-hidden="true">
                    <span class="rating-tally__fill" style={{ inlineSize: `${(count / summary.count) * 100}%` }} />
                  </span>
                  <span aria-hidden="true">{count}</span>
                </Button>
              );
            })}
          </div>
          {only !== null && empty && (
            <p class="reviews__note" role="status">No other {only}-star reviews.</p>
          )}
          {only !== null && (
            <Button variant="link" onClick={clear}>
              {only}★ only · Clear
            </Button>
          )}
        </>
      )}
    </div>
  );
}
