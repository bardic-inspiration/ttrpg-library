// A rating (docs/site/components.md#component-reference "Rating"): a mean out of five stars. `compact`
// is the star, the mean to one decimal, and the count in muted ink; `large` is the five-star row,
// rounded to the nearest whole star. A null mean is a muted dash. Every form carries its text name for
// assistive technology, with the glyphs hidden. The mean arrives computed (site/src/lib/reviews/summary.ts).
import './shared.css';

export const RATING_STARS = 5;

export interface RatingProps {
  mean: number | null;
  count?: number;
  size?: 'compact' | 'large';
  /** Shows the text beside the large row. */
  label?: boolean;
}

/** The text name of a rating: "4.2 out of 5, 5 reviews". */
export function ratingText(mean: number | null, count?: number): string {
  if (mean === null) return 'No ratings yet';
  const reviews = count === undefined ? '' : `, ${count} ${count === 1 ? 'review' : 'reviews'}`;
  return `${mean.toFixed(1)} out of ${RATING_STARS}${reviews}`;
}

export default function Rating({ mean, count, size = 'compact', label = false }: RatingProps) {
  if (mean === null) {
    return (
      <span class={`rating rating--${size} rating--none`} title="No ratings yet">
        <span aria-hidden="true">–</span>
        <span class="visually-hidden">No ratings yet</span>
      </span>
    );
  }
  const text = ratingText(mean, count);
  if (size === 'large') {
    const filled = Math.round(mean);
    return (
      <span class="rating rating--large">
        <span class="rating__stars" aria-hidden="true">
          {Array.from({ length: RATING_STARS }, (_, i) => (
            <span key={i} class="rating__star" data-filled={i < filled ? '' : undefined}>
              {i < filled ? '★' : '☆'}
            </span>
          ))}
        </span>
        {label ? <span class="rating__text">{text}</span> : <span class="visually-hidden">{text}</span>}
      </span>
    );
  }
  return (
    <span class="rating rating--compact">
      <span aria-hidden="true">
        <span class="rating__star" data-filled="">★</span> {mean.toFixed(1)}
        {count !== undefined && <span class="rating__count"> ({count})</span>}
      </span>
      <span class="visually-hidden">{text}</span>
    </span>
  );
}
