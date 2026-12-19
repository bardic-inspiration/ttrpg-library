// A field's suggestions (docs/site/create.md#suggestions): its chips, which open the target and the reason and can be
// dismissed, and a dot strip of where its value sits among the library's entries. Nothing here changes a value.
import { useContext, useState } from 'preact/hooks';
import { Chip } from '#site/components/shared/Controls.tsx';
import Button from '#site/components/shared/Button.tsx';
import type { Percentile } from '#site/lib/create/suggestions.ts';
import { SuggestContext } from './suggest-env.ts';
import { chipText } from './suggestion-text.ts';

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

export default function Suggest({ field, only }: { field: string; only?: 'chips' | 'percentile' }) {
  const env = useContext(SuggestContext);
  const [shown, setShown] = useState<string>();
  if (!env) return null;
  const { chips, percentile } = env.field(field);
  const showChips = only !== 'percentile' ? chips : [];
  const showPercentile = only !== 'chips' ? percentile : undefined;
  if (showChips.length === 0 && !showPercentile) return null;
  return (
    <div class="suggest" data-field={field}>
      {showChips.map((chip) => {
        const { label, detail } = chipText(chip);
        return (
          <div key={chip.id} class="suggest__item">
            <Chip tone="suggestion" onPress={() => setShown(shown === chip.id ? undefined : chip.id)} title="Why?">
              {label}
            </Chip>
            {shown === chip.id && (
              <p class="suggest__detail" role="status">
                {detail}{' '}
                <Button variant="ghost" onClick={() => env.dismiss(chip.id)}>Dismiss</Button>
              </p>
            )}
          </div>
        );
      })}
      {showPercentile && <PercentileStrip {...showPercentile} />}
    </div>
  );
}
