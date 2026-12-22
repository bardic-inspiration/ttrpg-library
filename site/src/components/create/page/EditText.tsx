// Inline editable text for page forms (docs/site/create.md#page-forms): a printed value with a dotted
// underline for plain lines, or the shared rules-text editor for prose fields.
import { useState } from 'preact/hooks';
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
  /** What's around a prose field already names it, such as a section's heading. */
  hideLabel?: boolean;
  /** A line as long as its text: it wraps instead of scrolling in its box. It stays one line, so Enter does nothing. */
  wrap?: boolean;
  class?: string;
}

export default function EditText({ label, value, onChange, path, placeholder, prose, lore, hint, hideLabel, wrap, class: extra }: EditTextProps) {
  if (prose) {
    return (
      <div class={['page-edit-text', 'page-edit-text--prose', extra].filter(Boolean).join(' ')} data-control-path={path}>
        <RulesField label={label} value={value} onChange={onChange} {...(lore && { lore })} {...(hint && { hint })} {...(hideLabel && { hideLabel })} />
      </div>
    );
  }
  if (wrap) {
    return (
      <textarea
        rows={1}
        class={['page-edit-text', 'page-edit-text--wrap', extra].filter(Boolean).join(' ')}
        aria-label={label}
        value={value ?? ''}
        placeholder={placeholder}
        data-control-path={path}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault();
        }}
        onInput={(event) => {
          const next = event.currentTarget.value.replace(/\s*\n\s*/g, ' ');
          onChange(next === '' ? undefined : next);
        }}
      />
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

const parts = (text: string): string[] => text.split(',').map((part) => part.trim()).filter(Boolean);

export interface EditListProps {
  label: string;
  value: readonly string[] | undefined;
  onChange: (value: string[]) => void;
  path?: string;
  placeholder?: string;
  class?: string;
}

/** A printed list typed as one comma-separated line. The text stays as typed until the value changes from elsewhere. */
export function EditList({ value = [], onChange, ...rest }: EditListProps) {
  const [typed, setTyped] = useState<string | undefined>(undefined);
  const current = typed !== undefined && parts(typed).join('\n') === value.join('\n') ? typed : value.join(', ');
  return (
    <EditText
      {...rest}
      value={current}
      onChange={(next) => {
        setTyped(next ?? '');
        onChange(parts(next ?? ''));
      }}
    />
  );
}
