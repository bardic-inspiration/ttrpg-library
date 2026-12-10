// The number field (docs/site/components.md#component-reference "Number field"): a labeled whole-number
// input held to a range. Each valid entry reports at once, held to the range, so what depends on it
// stays current while the reader types; the box shows what was typed until focus leaves it, and then
// the value in force. Text that holds no number reports nothing.
import { useState } from 'preact/hooks';
import { clampInt, parseInt10 } from '../../lib/int.ts';
import './shared.css';

export interface NumberFieldProps {
  id: string;
  label: string;
  /** The value in force. */
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  class?: string;
}

export default function NumberField({ id, label, value, min, max, onChange, class: extra }: NumberFieldProps) {
  // What the reader has typed, until focus leaves the box.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div class={['number-field', extra].filter(Boolean).join(' ')}>
      <label for={id}>{label}</label>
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
