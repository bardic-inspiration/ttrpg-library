// The rating link in a hero's corner (docs/site/reviews.md#on-the-detail-page): "★ 3.4 · 5 reviews ↓", or "No reviews yet ↓",
// which scrolls to the Reviews section.
import { summarize } from '#site/lib/reviews/summary.ts';
import { useReviews } from '#site/lib/reviews/use-reviews.ts';
import { LinkButton } from '../shared/Button.tsx';
import './reviews.css';

export default function RatingLink({ entryKey }: { entryKey: string }) {
  const reviews = useReviews();
  const { count, mean } = summarize(reviews, entryKey);
  return (
    <LinkButton variant="link" class="entry-detail__rating" href="#reviews">
      {count === 0 ? 'No reviews yet' : `★ ${mean.toFixed(1)} · ${count} ${count === 1 ? 'review' : 'reviews'}`} <span aria-hidden="true">↓</span>
    </LinkButton>
  );
}
