// Vocabulary picker for page forms (docs/site/create.md#page-forms): a printed value chosen from
// a fixed list (school, creature type, rarity, category, group).
export interface ListPickOption {
  value: string;
  label: string;
}

export interface ListPickProps {
  /** Accessible name, from its printed label. */
  label: string;
  value: string;
  options: readonly (string | ListPickOption)[];
  onChange: (value: string) => void;
  path?: string;
  placeholder?: string;
  class?: string;
}

export default function ListPick({ label, value, options, onChange, path, placeholder, class: extra }: ListPickProps) {
  const normalized: ListPickOption[] = options.map((opt) => (typeof opt === 'string' ? { value: opt, label: opt } : opt));
  return (
    <select
      class={['page-list-pick', extra].filter(Boolean).join(' ')}
      aria-label={label}
      value={value}
      data-control-path={path}
      onChange={(event) => onChange(event.currentTarget.value)}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {normalized.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
