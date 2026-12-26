// A field's suggestions (docs/site/create.md#suggestions): its chips, which open the target and the reason in a popover and can be
// dismissed, and a dot strip of where its value sits among the library's entries. Nothing here changes a value.
import { keepFocus } from '#site/components/shared/focus.ts';
import { useContext, useRef, useState } from 'preact/hooks';
import { Chip } from '#site/components/shared/Controls.tsx';
import Button from '#site/components/shared/Button.tsx';
import Floating from '#site/components/shared/Floating.tsx';
import type { Percentile, SuggestionChip } from '#site/lib/create/suggestions.ts';
import { SuggestContext } from './suggest-env.ts';
import { chipText, uncountedText } from './suggestion-text.ts';

/** The peers' values as dots on a line, the draft's own value marked. */
export function PercentileStrip({ text, value, result }: { text: string; value: number; result: Percentile }) {
  const low = Math.min(...result.values, value);
  const high = Math.max(...result.values, value);
  const at = (v: number) => (high === low ? 50 : ((v - low) / (high - low)) * 100);
  return (
    <div class="suggest-strip" role="img" aria-label={text}>
      <span class="suggest-strip__text">{text}</span>
      <span class="suggest-strip__track" aria-hidden="true">
        {result.values.map((v, i) => (
          <span key={i} class="suggest-strip__dot" style={{ insetInlineStart: `${at(v)}%` }} />
        ))}
        <span class="suggest-strip__you" style={{ insetInlineStart: `${at(value)}%` }} />
      </span>
    </div>
  );
}

/** One suggestion: its chip, and in a popover the target, the reason, and Dismiss. */
function Suggestion({ chip, onDismiss, onApply }: { chip: SuggestionChip; onDismiss: () => void; onApply?: ((value: number) => void) | undefined }) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const { label, detail, use } = chipText(chip);
  return (
    <span class="suggest__item" ref={anchor}>
      <Chip tone="suggestion" onPress={() => setOpen(!open)} title="Why?">
        {label}
      </Chip>
      <Floating anchor={anchor} open={open} label={label} trigger="click" onClose={(reason) => {
        setOpen(false);
        if (reason === 'escape') anchor.current?.querySelector('button')?.focus();
      }}>
        <p class="suggest__detail">{detail}</p>
        {onApply && chip.apply !== undefined && (
          <Button variant="primary" onClick={() => (keepFocus(anchor.current), onApply(chip.apply!))}>{use}</Button>
        )}
        <Button onClick={() => (keepFocus(anchor.current), onDismiss())}>Dismiss</Button>
      </Floating>
    </span>
  );
}

export default function Suggest({ field, only, onApply }: { field: string; only?: 'chips' | 'percentile'; onApply?: ((value: number) => void) | undefined }) {
  const env = useContext(SuggestContext);
  if (!env) return null;
  const { chips, percentile, uncounted } = env.field(field);
  const showChips = only !== 'percentile' ? chips : [];
  const showPercentile = only !== 'chips' ? percentile : undefined;
  const note = only !== 'chips' && uncounted ? uncountedText(uncounted) : undefined;
  if (showChips.length === 0 && !showPercentile && !note) return null;
  return (
    <div class="suggest" data-field={field} data-only={only}>
      {showChips.map((chip) => (
        <Suggestion key={chip.id} chip={chip} onDismiss={() => env.dismiss(chip.id)} onApply={onApply} />
      ))}
      {showPercentile && <PercentileStrip {...showPercentile} />}
      {note && <span class="suggest-strip__text">{note}</span>}
    </div>
  );
}
