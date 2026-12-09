// Count (docs/site/components.md#component-reference "Count"): a number beside a label or on a control. `pill` is
// the number white on the accent red, as a button's count; `plain` is tabular and muted, at the Meta
// size. Zero is marked with data-count="0" (muted in a pill). Rendered statically from Astro or from
// Preact. `hint` is a visually hidden suffix that completes the number for a screen reader ("entries").
import './shared.css';

export type CountVariant = 'pill' | 'plain';

export interface CountProps {
  value: number | string;
  variant?: CountVariant;
  hint?: string;
}

export default function Count({ value, variant = 'pill', hint }: CountProps) {
  return (
    <span class={`count count--${variant}`} data-count={value === 0 ? '0' : undefined}>
      {value}
      {hint !== undefined && <span class="visually-hidden"> {hint}</span>}
    </span>
  );
}
