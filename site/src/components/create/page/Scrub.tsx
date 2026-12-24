// Scrubbable number or stepped value printed in a page form's text (docs/site/create.md#page-forms): drag up or down, as the site's
// number field does (shared/use-scrub.ts), step with ArrowUp/ArrowDown (Shift for 10), or click/type a value directly.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useScrub } from '#site/components/shared/use-scrub.ts';

export interface ScrubStep<T = string | number> {
  value: T;
  label: string;
}

export interface ScrubProps<T extends string | number = number> {
  /** Accessible name, from its printed label. */
  label: string;
  value: T;
  onChange: (value: T) => void;
  /** Control path for problem-link focus. */
  path?: string;
  min?: number;
  max?: number;
  step?: number;
  /** A fraction is a value too: what is typed is kept, not rounded to a step. */
  decimal?: boolean;
  /** Fixed ordered values to scrub through by index (e.g. Cantrip, 1..9). */
  steps?: readonly (T | ScrubStep<T>)[];
  /** Formats the printed text when not editing. */
  format?: (value: T) => string;
  class?: string;
}

function normalizeSteps<T extends string | number>(steps: readonly (T | ScrubStep<T>)[]): ScrubStep<T>[] {
  return steps.map((item) => (typeof item === 'object' && item !== null && 'value' in item ? item : { value: item, label: String(item) }));
}

function clamp(n: number, min?: number, max?: number): number {
  let out = n;
  if (min !== undefined && out < min) out = min;
  if (max !== undefined && out > max) out = max;
  return out;
}

export default function Scrub<T extends string | number = number>({
  label,
  value,
  onChange,
  path,
  min,
  max,
  step = 1,
  decimal,
  steps,
  format,
  class: extra,
}: ScrubProps<T>) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const spanRef = useRef<HTMLSpanElement>(null);
  /** Set by Escape and Enter, so the blur the unmounting input fires doesn't commit, or commit again. */
  const closed = useRef(false);
  /** Whether a key typed on the number opened it: what is typed next follows that key instead of replacing it. */
  const typed = useRef(false);

  const normalized = steps ? normalizeSteps(steps) : undefined;
  const currentIndex = normalized ? Math.max(0, normalized.findIndex((s) => s.value === value)) : 0;
  const display = normalized
    ? (normalized[currentIndex]?.label ?? String(value))
    : format
      ? format(value)
      : String(value);

  // Before the next key, which would otherwise land on the number and start over.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!editing || !input) return;
    input.focus();
    if (typed.current) input.setSelectionRange(input.value.length, input.value.length);
    else input.select();
  }, [editing]);

  const stepBy = (delta: number) => {
    if (normalized) {
      const nextIdx = clamp(currentIndex + delta, 0, normalized.length - 1);
      const next = normalized[nextIdx];
      if (next && next.value !== value) onChange(next.value);
      return;
    }
    const num = typeof value === 'number' ? value : Number(value);
    if (Number.isNaN(num)) return;
    const next = clamp(num + delta * step, min, max);
    if (next !== value) onChange(next as T);
  };

  const startEdit = (initial?: string) => {
    closed.current = false;
    typed.current = initial !== undefined;
    setText(initial ?? display);
    setEditing(true);
  };

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    closed.current = true;
    setEditing(false);
    if (trimmed === '') return;
    if (normalized) {
      const lower = trimmed.toLowerCase();
      const found = normalized.find((s) => s.label.toLowerCase() === lower || String(s.value).toLowerCase() === lower);
      if (found && found.value !== value) onChange(found.value);
      return;
    }
    const parsed = Number(trimmed.replace('−', '-'));
    if (!Number.isNaN(parsed)) {
      const next = clamp(decimal ? parsed : Math.round(parsed / step) * step, min, max);
      if (next !== value) onChange(next as T);
    }
  };

  const cancel = () => {
    closed.current = true;
    setEditing(false);
    queueMicrotask(() => spanRef.current?.focus());
  };

  // A drag moves by whole steps: an index into `steps`, or multiples of `step`.
  const print = (next: T) => (normalized ? (normalized.find((s) => s.value === next)?.label ?? String(next)) : String(next));
  const { scrubbing, handlers } = useScrub({
    value: normalized ? currentIndex : Math.round((typeof value === 'number' ? value : 0) / step),
    min: normalized ? 0 : Math.ceil((min ?? -Infinity) / step),
    max: normalized ? normalized.length - 1 : Math.floor((max ?? Infinity) / step),
    grab: true,
    onChange: (units) => {
      const next = normalized ? normalized[units]!.value : (clamp(units * step, min, max) as T);
      if (editing) setText(print(next));
      if (next !== value) onChange(next);
    },
    onPress: () => {
      if (!editing) startEdit();
    },
  });

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode={normalized ? 'text' : 'decimal'}
        class={['page-scrub', 'page-scrub--editing', extra].filter(Boolean).join(' ')}
        aria-label={label}
        data-control-path={path}
        data-scrubbing={scrubbing ? '' : undefined}
        {...handlers}
        // A mouse in the open box selects its text; a finger scrubs it.
        onPointerDown={(event) => {
          if (event.pointerType === 'touch') handlers.onPointerDown(event);
        }}
        value={text}
        onInput={(event) => setText(event.currentTarget.value)}
        onBlur={(event) => {
          if (!closed.current) commit(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit(event.currentTarget.value);
            queueMicrotask(() => spanRef.current?.focus());
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            cancel();
          }
        }}
      />
    );
  }

  return (
    <span
      ref={spanRef}
      role="spinbutton"
      tabIndex={0}
      class={['page-scrub', extra].filter(Boolean).join(' ')}
      aria-label={label}
      aria-valuenow={normalized ? currentIndex : typeof value === 'number' ? value : undefined}
      aria-valuemin={normalized ? 0 : min}
      aria-valuemax={normalized ? normalized.length - 1 : max}
      aria-valuetext={display}
      data-control-path={path}
      onKeyDown={(event) => {
        const mult = event.shiftKey ? 10 : 1;
        if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
          event.preventDefault();
          stepBy(mult);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
          event.preventDefault();
          stepBy(-mult);
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          startEdit();
        } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          startEdit(event.key);
        }
      }}
      data-scrubbing={scrubbing ? '' : undefined}
      {...handlers}
    >
      {display}
    </span>
  );
}
