// Inline editable text for page forms (docs/site/create.md#page-forms): a printed value with a dotted
// underline for plain lines, or the shared rules-text editor for prose fields.
import { useContext, useId, useState } from 'preact/hooks';
import { blocklistMessages, srdNameMessages } from '#site/lib/create/editor-support.ts';
import type { TextKind } from '#site/lib/create/skeletons.ts';
import { EditorEnvContext } from '../editor-env.ts';
import { problemText } from '../problem-text.ts';
import RulesField from '../RulesField.tsx';
import { Optional } from './Field.tsx';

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
  /** An entry's own name, which says under it when it's an SRD name or on the blocklist. */
  name?: boolean;
  /** What a plain box's value is for, where its label doesn't say. */
  title?: string;
  class?: string;
}

export default function EditText({ label, value, onChange, path, placeholder, prose, hint, hideLabel, wrap, links, name, title, class: extra }: EditTextProps) {
  const env = useContext(EditorEnvContext);
  const notesId = useId();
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
  const notes = name ? [...blocklistMessages(value ?? '', env?.blocklist), ...srdNameMessages(value ?? '', env?.srdNames)] : [];
  const box = (
    <input
      type="text"
      class={['page-edit-text', extra].filter(Boolean).join(' ')}
      aria-label={label}
      aria-describedby={notes.length > 0 ? notesId : undefined}
      value={value ?? ''}
      placeholder={placeholder}
      data-control-path={path}
      {...(title && { title })}
      onInput={(event) => {
        const next = event.currentTarget.value;
        onChange(next === '' ? undefined : next);
      }}
    />
  );
  if (!name) return box;
  return (
    <>
      {box}
      {notes.length > 0 && (
        <span class="page-edit-text__notes" id={notesId} aria-hidden="true">
          {notes.map((note) => (
            <span key={note}>{problemText(note).replace(/^Name: /, '')}</span>
          ))}
        </span>
      )}
    </>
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
    <Optional stacked label={props.label} present onAdd={() => {}} onRemove={onRemove}>
      <EditText {...props} />
    </Optional>
  );
}

/** A removable text behind a faint add, until it's added or has words. */
export function OptionalText(props: EditTextProps) {
  const [asked, setAsked] = useState(false);
  return (
    <Optional
      stacked
      label={props.label}
      present={props.value !== undefined || asked}
      onAdd={() => setAsked(true)}
      onRemove={() => {
        setAsked(false);
        props.onChange(undefined);
      }}
    >
      <EditText
        {...props}
        onChange={(next) => {
          setAsked(true);
          props.onChange(next);
        }}
      />
    </Optional>
  );
}
