// Printed text with its usual wordings to pick from (docs/site/create.md#page-forms): who may attune, what a weapon's ammunition is.
// Anything else can still be typed.
import Combobox from '#site/components/shared/Combobox.tsx';

export interface SuggestTextProps {
  /** Accessible name, from its printed label. */
  label: string;
  value: string | undefined;
  options: readonly string[];
  onChange: (value: string | undefined) => void;
  path?: string;
  placeholder?: string;
}

export default function SuggestText({ label, value, options, onChange, path, placeholder }: SuggestTextProps) {
  const set = (next: string) => onChange(next === '' ? undefined : next);
  return (
    <Combobox
      label={label}
      suggest
      value={value ?? ''}
      options={options.map((option) => ({ value: option, label: option }))}
      onPick={set}
      onText={set}
      {...(placeholder && { placeholder })}
      {...(path && { attrs: { 'data-control-path': path } })}
    />
  );
}
