// Scrubbable number or stepped value for page forms (docs/site/create.md#page-forms): drag sideways,
// step with ArrowUp/ArrowDown (Shift for 10), or click/type a value directly.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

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
  /** Fixed ordered values to scrub through by index (e.g. Cantrip, 1..9). */
  steps?: readonly (T | ScrubStep<T>)[];
  /** Formats the printed text when not editing. */
  format?: (value: T) => string;
  class?: string;
}

const DRAG_PIXELS_PER_STEP = 8;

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
  const dragRef = useRef<{ startX: number; startIndex: number; moved: boolean } | null>(null);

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
    const parsed = Number(trimmed);
    if (!Number.isNaN(parsed)) {
      const next = clamp(parsed, min, max);
      if (next !== value) onChange(next as T);
    }
  };

  const cancel = () => {
    closed.current = true;
    setEditing(false);
    queueMicrotask(() => spanRef.current?.focus());
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        inputMode={normalized ? 'text' : 'decimal'}
        class={['page-scrub', 'page-scrub--editing', extra].filter(Boolean).join(' ')}
        aria-label={label}
        data-control-path={path}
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
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const startIndex = normalized ? currentIndex : typeof value === 'number' ? value : 0;
        dragRef.current = { startX: event.clientX, startIndex, moved: false };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current;
        if (!drag) return;
        const dx = event.clientX - drag.startX;
        const deltaSteps = Math.trunc(dx / DRAG_PIXELS_PER_STEP);
        // Back at the start, a drag that moved gives the starting value back.
        if (deltaSteps === 0 && !drag.moved) return;
        drag.moved = true;
        if (normalized) {
          const nextIdx = clamp(drag.startIndex + deltaSteps, 0, normalized.length - 1);
          const next = normalized[nextIdx];
          if (next && next.value !== value) onChange(next.value);
        } else {
          const next = clamp(drag.startIndex + deltaSteps * step, min, max);
          if (next !== value) onChange(next as T);
        }
      }}
      onPointerUp={(event) => {
        const drag = dragRef.current;
        dragRef.current = null;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
        if (drag && !drag.moved) startEdit();
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
    >
      {display}
    </span>
  );
}
