// Inline editable text for page forms (docs/site/create.md#page-forms): a printed value with a dotted
// underline for plain lines, or the shared rules-text editor for prose fields.
import { useState } from 'preact/hooks';
import type { TextKind } from '#site/lib/create/skeletons.ts';
import RulesField from '../RulesField.tsx';
import { RemoveButton } from './Field.tsx';
import GhostAdd from './GhostAdd.tsx';

export interface EditTextProps {
  /** Accessible name, from its printed label. */
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  /** Control path for problem-link focus. */
  path?: string;
  placeholder?: string;
  /** Mounts the shared rules-text editor, for a field of this kind. */
  prose?: TextKind;
  hint?: string;
  /** What's around a prose field already names it, such as a section's heading. */
  hideLabel?: boolean;
  /** A line as long as its text: it wraps instead of scrolling in its box. It stays one line, so Enter does nothing. */
  wrap?: boolean;
  /** A one-line text that can hold a link: the link shows as its target's name. */
  links?: boolean;
  class?: string;
}

export default function EditText({ label, value, onChange, path, placeholder, prose, hint, hideLabel, wrap, links, class: extra }: EditTextProps) {
  if (prose) {
    return (
      <div class={['page-edit-text', 'page-edit-text--prose', extra].filter(Boolean).join(' ')} data-control-path={path}>
        <RulesField label={label} value={value} onChange={onChange} kind={prose} {...(hint && { hint })} {...(hideLabel && { hideLabel })} />
      </div>
    );
  }
  if (links) {
    return (
      <span class={['page-edit-text', 'page-edit-text--prose', 'page-edit-text--line', extra].filter(Boolean).join(' ')} data-control-path={path}>
        <RulesField label={label} value={value} onChange={onChange} kind="line" hideLabel {...(placeholder && { placeholder })} />
      </span>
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

/** A text an entry may leave out, with its ×: however empty it gets, its box stays until that takes it out. */
export function RemovableText({ onRemove, ...props }: EditTextProps & { onRemove: () => void }) {
  return (
    <div class="page-optional-text">
      <EditText {...props} />
      <RemoveButton label={`Remove ${props.label.toLowerCase()}`} onClick={onRemove} />
    </div>
  );
}

/** A removable text behind a faint add, until it's added or has words. */
export function OptionalText(props: EditTextProps) {
  const [asked, setAsked] = useState(false);
  if (props.value === undefined && !asked) return <GhostAdd label={props.label} onAdd={() => setAsked(true)} />;
  return (
    <RemovableText
      {...props}
      onChange={(next) => {
        setAsked(true);
        props.onChange(next);
      }}
      onRemove={() => {
        setAsked(false);
        props.onChange(undefined);
      }}
    />
  );
}
