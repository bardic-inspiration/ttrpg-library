// The hero always links to Reviews. Only the browser knows if this entry has any yet.
import { summarize } from '#site/lib/reviews/summary.ts';
import { useReviewsSnapshot } from '#site/lib/reviews/use-reviews.ts';
import { ratingText } from '../shared/Rating.tsx';
import { LinkButton } from '../shared/Button.tsx';
import './reviews.css';

export default function RatingLink({ entryKey }: { entryKey: string }) {
  const reviews = useReviewsSnapshot();
  const summary = reviews && summarize(reviews, entryKey);
  return (
    <LinkButton
      variant="link"
      class="entry-detail__rating"
      href="#reviews"
      aria-label={summary?.count ? ratingText(summary.mean, summary.count) : undefined}
    >
      {summary && summary.count > 0 && <span class="rating__star" data-filled="" aria-hidden="true">★</span>}
      <span class="entry-detail__rating-label">
        {!summary ? 'Reviews' : summary.count === 0 ? 'No reviews yet' :
          ` ${summary.mean.toFixed(1)} · ${summary.count} ${summary.count === 1 ? 'review' : 'reviews'}`}
      </span>
      <span aria-hidden="true">↓</span>
    </LinkButton>
  );
}
