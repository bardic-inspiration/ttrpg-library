// A rating input (docs/site/components.md#component-reference "Rating input"): five pressed buttons in a
// named group, the stars filled up to the value. Click sets the value; the arrow keys move it.
import { useState } from 'preact/hooks';
import './shared.css';
import { RATING_STARS } from './Rating.tsx';

export interface RatingInputProps {
  /** 0 is no rating yet. */
  value: number;
  onChange: (value: number) => void;
  label: string;
  /** The form's alert, while this field has a validation error. */
  errorId?: string;
}

export default function RatingInput({ value, onChange, label, errorId }: RatingInputProps) {
  const [preview, setPreview] = useState<number | null>(null);
  const filled = preview ?? value;
  const move = (event: KeyboardEvent, from: number) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    setPreview(null);
    const next = Math.min(RATING_STARS, Math.max(1, from + step));
    onChange(next);
    const buttons = (event.currentTarget as HTMLElement).parentElement?.children;
    (buttons?.[next - 1] as HTMLElement | undefined)?.focus();
  };
  return (
    <div class="rating-field">
      <span class="label" aria-hidden="true">{label}</span>
      <div class="rating-input" role="group" aria-label={label} onPointerLeave={() => setPreview(null)}>
        {Array.from({ length: RATING_STARS }, (_, i) => {
          const n = i + 1;
          return (
            <button
              key={n}
              type="button"
              class="rating-input__star"
              aria-pressed={value === n}
              aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
              aria-invalid={errorId ? true : undefined}
              aria-describedby={errorId}
              data-filled={n <= filled ? '' : undefined}
              onPointerEnter={(event) => {
                if (event.pointerType !== 'touch') setPreview(n);
              }}
              tabIndex={n === (value || 1) ? 0 : -1}
              onClick={() => onChange(n)}
              onKeyDown={(event) => move(event, n)}
            >
              <span aria-hidden="true">{n <= filled ? '★' : '☆'}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
