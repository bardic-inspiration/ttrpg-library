// An entry's review summary (docs/site/reviews.md#on-the-detail-page): the large rating and the count, or a
// line saying there are no reviews yet, and a five-row histogram of pressed buttons that narrow the list to
// one rating.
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
}

export default function RatingSummary({ summary, only, onOnly }: RatingSummaryProps) {
  return (
    <div class="rating-tally">
      {summary.count ? (
        <div class="rating-tally__total">
          <Rating mean={summary.mean} count={summary.count} size="large" label />
        </div>
      ) : (
        <p class="reviews__note">No reviews yet</p>
      )}
      <div class="rating-tally__bars" role="group" aria-label="Filter reviews by rating">
        {[...STAR_RATINGS].reverse().map((n) => {
          const count = summary.histogram[n - 1]!;
          return (
            <Button
              key={n}
              variant="ghost"
              class="rating-tally__row"
              aria-pressed={only === n}
              onClick={() => onOnly(only === n ? null : n)}
            >
              <span class="visually-hidden">{`${n} ${n === 1 ? 'star' : 'stars'}, ${count} ${count === 1 ? 'review' : 'reviews'}`}</span>
              <span aria-hidden="true">{n}★</span>
              <span class="rating-tally__track" aria-hidden="true">
                <span class="rating-tally__fill" style={{ inlineSize: `${summary.count ? (count / summary.count) * 100 : 0}%` }} />
              </span>
              <span aria-hidden="true">{count}</span>
            </Button>
          );
        })}
      </div>
      {only !== null && (
        <Button variant="link" onClick={() => onOnly(null)}>
          {only}★ only · Clear
        </Button>
      )}
    </div>
  );
}
