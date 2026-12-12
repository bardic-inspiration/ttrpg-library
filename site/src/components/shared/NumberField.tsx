// The number field (docs/site/components.md#component-reference "Number field"): a labeled whole-number
// input held to a range. Each valid entry reports at once, held to the range, so what depends on it
// stays current while the reader types; the box shows what was typed until focus leaves it, and then
// the value in force. Text that holds no number reports nothing. With a mouse or pen, pressing the label or the
// box and dragging up or down scrubs the value (lib/shared/scrub.ts); a press that doesn't move still focuses the box
// to type in. On touch the box must be tapped first, and then it scrubs; the rest of the field scrolls the page.
import { useRef, useState } from 'preact/hooks';
import { clampInt, parseInt10 } from '#site/lib/shared/int.ts';
import { SCRUB_THRESHOLD, startScrub, type Scrub } from '#site/lib/shared/scrub.ts';
import './shared.css';

export interface NumberFieldProps {
  id: string;
  label: string;
  /** What the label shows when `label` is longer than the field needs beside its neighbors; `label` stays its accessible name. */
  shortLabel?: string;
  /** The value in force. */
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  class?: string;
}

export default function NumberField({ id, label, shortLabel, value, min, max, onChange, class: extra }: NumberFieldProps) {
  // What the reader has typed, until focus leaves the box.
  const [draft, setDraft] = useState<string | null>(null);
  // A press that may become a scrub: where it began, and the scrub once it has moved far enough.
  const press = useRef<{ y: number; scrub: Scrub | null } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const endPress = (e: PointerEvent) => {
    if (press.current?.scrub) (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    press.current = null;
    setScrubbing(false);
  };
  return (
    <div
      class={['number-field', extra].filter(Boolean).join(' ')}
      data-scrubbing={scrubbing ? '' : undefined}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        // On touch, only a box already tapped into focus scrubs; anything else is left to scroll the page.
        if (e.pointerType === 'touch' && !(e.target instanceof HTMLInputElement && e.target === document.activeElement)) return;
        press.current = { y: e.clientY, scrub: null };
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (!p) return;
        if (!p.scrub) {
          if (Math.abs(e.clientY - p.y) < SCRUB_THRESHOLD) return;
          p.scrub = startScrub(min, max, value, e.clientY, e.timeStamp);
          e.currentTarget.setPointerCapture?.(e.pointerId);
          if (e.pointerType !== 'touch') (document.activeElement as HTMLElement | null)?.blur();
          document.getSelection()?.removeAllRanges();
          setScrubbing(true);
          return;
        }
        const next = p.scrub.move(e.clientY, e.timeStamp, { fine: e.shiftKey, coarse: e.altKey });
        setDraft(null);
        if (next !== value) onChange(next);
      }}
      onPointerUp={endPress}
      onPointerCancel={endPress}
    >
      {shortLabel === undefined ? (
        <label for={id}>{label}</label>
      ) : (
        <label for={id}>
          <span class="visually-hidden">{label}</span>
          <span aria-hidden="true">{shortLabel}</span>
        </label>
      )}
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={draft ?? String(value)}
        onInput={(e) => {
          const raw = (e.currentTarget as HTMLInputElement).value;
          setDraft(raw);
          const n = parseInt10(raw);
          if (n !== null) onChange(clampInt(n, min, max));
        }}
        onBlur={() => setDraft(null)}
      />
    </div>
  );
}
