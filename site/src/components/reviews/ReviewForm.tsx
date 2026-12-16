// The review form (docs/site/reviews.md#on-the-detail-page): a rating, a required comment with a live count,
// and Post review. A missing rating or a comment outside its bounds blocks posting and says why.
import { useState } from 'preact/hooks';
import { commentProblem } from '#site/lib/reviews/rules.ts';
import { MAX_COMMENT, MIN_COMMENT } from '#site/lib/reviews/types.ts';
import { url } from '#site/lib/url.ts';
import Button from '../shared/Button.tsx';
import RatingInput from '../shared/RatingInput.tsx';
import './reviews.css';

export interface ReviewFormProps {
  initial?: { rating: number; text: string };
  /** Submits the review; resolves to an error message, or null when it was saved. */
  onSubmit: (input: { rating: number; text: string }) => Promise<string | null>;
  onCancel?: () => void;
  submitLabel?: string;
}

const PROBLEMS = {
  'too-short': `Write at least ${MIN_COMMENT} characters.`,
  'too-long': `Keep it to ${MAX_COMMENT} characters or fewer.`,
} as const;

export default function ReviewForm({ initial, onSubmit, onCancel, submitLabel = 'Post review' }: ReviewFormProps) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [text, setText] = useState(initial?.text ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: Event) => {
    event.preventDefault();
    const problem = commentProblem(text);
    const message = rating === 0 ? 'Choose a rating from 1 to 5 stars.' : problem ? PROBLEMS[problem] : '';
    setError(message);
    if (message) return;
    setBusy(true);
    const failure = await onSubmit({ rating, text });
    setBusy(false);
    if (failure) setError(failure);
  };
  return (
    <form class="review-form" onSubmit={submit} noValidate>
      <RatingInput label="Your rating" value={rating} onChange={setRating} />
      <label class="review-form__label" for="review-text">
        Comment (required, {MIN_COMMENT} characters or more)
      </label>
      <textarea id="review-text" class="review-form__text" rows={4} value={text} onInput={(e) => setText((e.currentTarget as HTMLTextAreaElement).value)} />
      <p class="review-form__count">
        {text.trim().length} / {MAX_COMMENT}
      </p>
      <p class="review-form__error" role="alert">
        {error}
      </p>
      <div class="review-form__foot">
        <Button variant="primary" disabled={busy} onClick={submit}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <a class="review-form__guidelines" href={url('review-guidelines/')}>
          Review guidelines
        </a>
      </div>
    </form>
  );
}
