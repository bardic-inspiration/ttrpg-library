// A derived number of a create form (docs/site/create.md#the-creature-form): it prints as the rules give it, and typing over it stores
// the difference.
import { signed } from '#rulesets/dnd-5e-2024/derive.ts';
import Scrub from './Scrub.tsx';

export interface AdjustedProps {
  /** Accessible name, such as "Attack bonus". */
  label: string;
  path?: string;
  /** The number the ruleset derives. */
  derived: number;
  /** The deviation stored, if any. */
  adjust: number | undefined;
  onChange: (adjust: number | undefined) => void;
  format?: (total: number) => string;
}

/** A derived number, printed as it reads. Typing or dragging it to another stores the difference, which marks it. */
export function Adjusted({ label, path, derived, adjust = 0, onChange, format = signed }: AdjustedProps) {
  return (
    <span title={adjust ? `${format(derived)} by the rules, adjusted by ${signed(adjust)}` : `${format(derived)} by the rules`}>
      <Scrub
        label={label}
        {...(path && { path })}
        value={derived + adjust}
        min={derived - 20}
        max={derived + 20}
        format={format}
        class={adjust ? 'page-scrub--adjusted' : ''}
        onChange={(total) => onChange(total - derived || undefined)}
      />
    </span>
  );
}
