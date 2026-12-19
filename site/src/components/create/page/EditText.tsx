// Inline editable text for page forms (docs/site/create.md#page-forms): a printed value with a dotted
// underline for plain lines, or the shared rules-text editor for prose fields.
import RulesField from '../RulesField.tsx';

export interface EditTextProps {
  /** Accessible name, from its printed label. */
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Control path for problem-link focus. */
  path?: string;
  placeholder?: string;
  /** Prose fields mount the shared rules-text editor. */
  prose?: boolean;
  /** Lore and flavor prose: no tokens, no literal-number check. */
  lore?: boolean;
  hint?: string;
  class?: string;
}

export default function EditText({ label, value, onChange, path, placeholder, prose, lore, hint, class: extra }: EditTextProps) {
  if (prose) {
    return (
      <div class={['page-edit-text', 'page-edit-text--prose', extra].filter(Boolean).join(' ')} data-control-path={path}>
        <RulesField label={label} value={value} onChange={onChange} {...(lore && { lore })} {...(hint && { hint })} />
      </div>
    );
  }
  return (
    <input
      type="text"
      class={['page-edit-text', extra].filter(Boolean).join(' ')}
      aria-label={label}
      value={value ?? ''}
      placeholder={placeholder}
      data-control-path={path}
      onInput={(event) => {
        const next = event.currentTarget.value;
        onChange(next === '' ? undefined : next);
      }}
    />
  );
}
