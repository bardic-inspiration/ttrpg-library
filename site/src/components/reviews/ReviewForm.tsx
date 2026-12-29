// A required rating and a comment counted after trimming (docs/site/reviews.md#on-the-detail-page).
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { commentProblem } from '#site/lib/reviews/rules.ts';
import { MAX_COMMENT, MIN_COMMENT } from '#site/lib/reviews/types.ts';
import { useFocusAfterRender } from '#site/lib/shared/use-focus.ts';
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

export const COMMENT_ERRORS = {
  'too-short': `Write at least ${MIN_COMMENT} characters.`,
  'too-long': `Keep it to ${MAX_COMMENT} characters or fewer.`,
} as const;

interface Issue {
  field?: 'rating' | 'comment';
  message: string;
}

export default function ReviewForm({ initial, onSubmit, onCancel, submitLabel = 'Post review' }: ReviewFormProps) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [text, setText] = useState(initial?.text ?? '');
  const [error, setError] = useState<Issue | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const star = () => form.current?.querySelector<HTMLButtonElement>('.rating-input button[tabindex="0"]');
  const focusAfterRender = useFocusAfterRender();

  useLayoutEffect(() => {
    if (initial) star()?.focus();
  }, []);

  const submit = async (event: Event) => {
    event.preventDefault();
    if (busy) return;
    if (!rating) {
      setError({ field: 'rating', message: 'Choose a rating from 1 to 5 stars.' });
      focusAfterRender(star);
      return;
    }
    const problem = commentProblem(text);
    if (problem) {
      setError({ field: 'comment', message: COMMENT_ERRORS[problem] });
      focusAfterRender(() => form.current?.querySelector('textarea'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const failure = await onSubmit({ rating, text });
      if (failure) setError({ message: failure });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={form} class="review-form" onSubmit={submit} noValidate>
      <RatingInput
        label="Your rating"
        value={rating}
        errorId={error?.field === 'rating' ? 'review-error' : undefined}
        onChange={(value) => {
          setRating(value);
          if (error?.field !== 'comment') setError(null);
        }}
      />
      <label class="label" for="review-text">
        Comment (required, {MIN_COMMENT} characters or more)
      </label>
      <textarea
        id="review-text"
        class="review-form__text"
        rows={4}
        required
        value={text}
        aria-invalid={error?.field === 'comment' || undefined}
        aria-describedby={error?.field === 'comment' ? 'review-error review-count' : 'review-count'}
        onInput={(event) => {
          setText(event.currentTarget.value);
          if (error?.field !== 'rating') setError(null);
        }}
      />
      <p class="review-form__count" id="review-count">
        {text.trim().length} / {MAX_COMMENT}
      </p>
      {error && <p class="review-form__error" id="review-error" role="alert">{error.message}</p>}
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
