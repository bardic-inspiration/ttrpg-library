// One review (docs/site/reviews.md#on-the-detail-page): a compact rating, the author, the date, and the
// text, with a trailing actions slot. A removed review is a tombstone with no author, text, or rating.
// The moderation page and the profile reuse it.
import type { ComponentChildren } from 'preact';
import type { Review } from '#site/lib/reviews/types.ts';
import Rating from '../shared/Rating.tsx';
import './reviews.css';

export interface ReviewItemProps {
  review: Review;
  /** Buttons or text at the end of the review. */
  actions?: ComponentChildren;
  /** Marks the reader's own review. */
  own?: boolean;
}

const dateOf = (iso: string): string => iso.slice(0, 10);

export default function ReviewItem({ review, actions, own = false }: ReviewItemProps) {
  const id = `review-${review.id}`;
  if (review.state === 'removed') {
    return (
      <li class="review review--removed" id={id} tabIndex={-1}>
        <p class="review__removed">Removed by a moderator.</p>
        {actions && <div class="review__actions">{actions}</div>}
      </li>
    );
  }
  return (
    <li class="review" id={id} tabIndex={-1}>
      <div class="review__head">
        <Rating mean={review.rating} />
        <span class="review__author">{own ? 'You' : review.authorName}</span>
        <time class="review__date" dateTime={dateOf(review.updatedAt ?? review.createdAt)}>
          {dateOf(review.updatedAt ?? review.createdAt)}
          {review.updatedAt ? ' (edited)' : ''}
        </time>
      </div>
      <p class="review__text">{review.text}</p>
      {actions && <div class="review__actions">{actions}</div>}
    </li>
  );
}
