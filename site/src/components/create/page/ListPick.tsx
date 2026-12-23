// Vocabulary picker for page forms (docs/site/create.md#page-forms): a printed value chosen from
// a fixed list (school, creature type, rarity, category, group), optionally under headings. A value the list
// doesn't hold stays a choice under its own text, so opening a draft never drops it.
export interface ListPickOption {
  value: string;
  label: string;
  /** Listed, but not to be picked yet. */
  disabled?: boolean;
}

/** Choices under a heading. */
export interface ListPickGroup {
  group: string;
  options: readonly (string | ListPickOption)[];
}

export interface ListPickProps {
  /** Accessible name, from its printed label. */
  label: string;
  value: string;
  options: readonly (string | ListPickOption | ListPickGroup)[];
  onChange: (value: string) => void;
  path?: string;
  placeholder?: string;
  class?: string;
}

const optionOf = (option: string | ListPickOption): ListPickOption => (typeof option === 'string' ? { value: option, label: option } : option);
const isGroup = (option: string | ListPickOption | ListPickGroup): option is ListPickGroup => typeof option === 'object' && 'group' in option;

const Option = ({ value, label, disabled }: ListPickOption) => (
  <option value={value} disabled={disabled}>
    {label}
  </option>
);

export default function ListPick({ label, value, options, onChange, path, placeholder, class: extra }: ListPickProps) {
  const known = options.flatMap((option) => (isGroup(option) ? option.options.map(optionOf) : [optionOf(option)]));
  return (
    <select
      class={['page-list-pick', extra].filter(Boolean).join(' ')}
      aria-label={label}
      value={value}
      data-control-path={path}
      onChange={(event) => onChange(event.currentTarget.value)}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {value !== '' && !known.some((option) => option.value === value) && <option value={value}>{value}</option>}
      {options.map((option) =>
        isGroup(option) ? (
          <optgroup key={option.group} label={option.group}>
            {option.options.map(optionOf).map((o) => (
              <Option key={o.value} {...o} />
            ))}
          </optgroup>
        ) : (
          <Option key={optionOf(option).value} {...optionOf(option)} />
        ),
      )}
    </select>
  );
}
