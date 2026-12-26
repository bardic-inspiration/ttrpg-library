// Scrubbable number or stepped value printed in a page form's text (docs/site/create.md#page-forms): drag up or down, as the site's
// number field does (shared/use-scrub.ts), step with ArrowUp/ArrowDown (Shift for 10), on the number or in its open box, or click/type a value directly.
// Escape, and a box left empty, give back the number it had when the box opened.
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
  /** The value when the box opened. */
  const had = useRef(value);

  const normalized = steps ? normalizeSteps(steps) : undefined;
  const currentIndex = normalized ? Math.max(0, normalized.findIndex((s) => s.value === value)) : 0;
  const print = (next: T) => (normalized ? (normalized.find((s) => s.value === next)?.label ?? String(next)) : String(next));
  const display = normalized || !format ? print(value) : format(value);
  const numberIn = (raw: string) => (raw.trim() === '' ? Number.NaN : Number(raw.trim().replace('−', '-')));
  /** Where a value, or the text in the box, stands among the steps. */
  const indexOf = (raw: string) => {
    const lower = raw.trim().toLowerCase();
    const found = normalized!.findIndex((s) => s.label.toLowerCase() === lower || String(s.value).toLowerCase() === lower);
    if (found >= 0) return found;
    // A number past either end of numbered steps is that end.
    const n = numberIn(raw);
    const first = normalized![0]!.value;
    const last = normalized![normalized!.length - 1]!.value;
    if (typeof first === 'number' && n < first) return 0;
    if (typeof last === 'number' && n > last) return normalized!.length - 1;
    return -1;
  };
  const change = (next: T) => {
    if (next !== value) onChange(next);
  };

  // Before the next key, which would otherwise land on the number and start over.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!editing || !input) return;
    input.focus();
    if (typed.current) input.setSelectionRange(input.value.length, input.value.length);
    else input.select();
  }, [editing]);

  /** `delta` steps on from the value, or from what is typed in the open box. */
  const stepBy = (delta: number, from = '') => {
    if (normalized) {
      const at = indexOf(from);
      const next = normalized[clamp((at < 0 ? currentIndex : at) + delta, 0, normalized.length - 1)]!.value;
      change(next);
      return next;
    }
    const num = Number.isNaN(numberIn(from)) ? Number(value) : Math.round(numberIn(from) / (decimal ? 1 : step)) * (decimal ? 1 : step);
    if (Number.isNaN(num)) return value;
    const next = clamp(num + delta * step, min, max) as T;
    change(next);
    return next;
  };

  const startEdit = (initial?: string) => {
    closed.current = false;
    typed.current = initial !== undefined;
    had.current = value;
    setText(initial ?? display);
    setEditing(true);
  };

  const commit = (raw: string) => {
    closed.current = true;
    setEditing(false);
    if (raw.trim() === '') return change(had.current);
    if (normalized) {
      const at = indexOf(raw);
      if (at >= 0) change(normalized[at]!.value);
      return;
    }
    const parsed = numberIn(raw);
    if (!Number.isNaN(parsed)) change(clamp(decimal ? parsed : Math.round(parsed / step) * step, min, max) as T);
  };

  const cancel = () => {
    closed.current = true;
    setEditing(false);
    change(had.current);
    queueMicrotask(() => spanRef.current?.focus());
  };

  // A drag moves by whole steps: an index into `steps`, or multiples of `step`.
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
          } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const delta = event.shiftKey ? 10 : 1;
            setText(print(stepBy(event.key === 'ArrowUp' ? delta : -delta, event.currentTarget.value)));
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
