// The labeled text and choice fields of the embedded stat block editor (docs/site/create.md#the-stat-block-editor) and the
// archetype dialog. Page forms use the
// page primitives instead (components/create/page/).
import { useContext } from 'preact/hooks';
import { blocklistMessages, srdNameMessages } from '#site/lib/create/editor-support.ts';
import { EditorEnvContext } from './editor-env.ts';
import type { TextKind } from '#site/lib/create/skeletons.ts';
import RulesField from './RulesField.tsx';

export interface TextFieldProps {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  hint?: string;
  /** Prose in the rules-text editor, which is what `rows` marks; the number is how tall it starts. Without it, one plain line. */
  rows?: number;
  /** What a box of `rows` is for. */
  kind?: TextKind;
  /** An entry's own name, which the SRD-name rule checks. */
  isName?: boolean;
  maxLength?: number;
}

const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1).replace(/-/g, ' ');

/** A single plain line, or the rules-text editor when `rows` is set. Blank clears the value. */
export function TextField({ label, value, onChange, hint, rows, kind, isName, maxLength }: TextFieldProps) {
  const env = useContext(EditorEnvContext);
  if (rows) return <RulesField label={label} value={value} onChange={onChange} {...(hint && { hint })} {...(kind && { kind })} />;
  const messages = [...blocklistMessages(value ?? '', env?.blocklist), ...(isName ? srdNameMessages(value ?? '', env?.srdNames) : [])];
  return (
    <label class="create-field">
      <span class="create-field__label">{label}</span>
      {hint && <span class="create-field__hint">{hint}</span>}
      <input type="text" value={value ?? ''} maxLength={maxLength} onInput={(event) => onChange(event.currentTarget.value === '' ? undefined : event.currentTarget.value)} />
      {messages.length > 0 && (
        <ul class="create-field__notes" aria-label={`${label} checks`}>
          {messages.map((message) => (
            <li key={message} data-level="error">{message}</li>
          ))}
        </ul>
      )}
    </label>
  );
}

export interface SelectFieldProps<T extends string> {
  label: string;
  value: T | undefined;
  options: readonly T[];
  format?: (option: T) => string;
  onChange: (value: T | undefined) => void;
}

export function SelectField<T extends string>({ label, value, options, format = cap, onChange }: SelectFieldProps<T>) {
  return (
    <label class="create-field">
      <span class="create-field__label">{label}</span>
      <select value={value ?? ''} onChange={(event) => onChange((event.currentTarget.value || undefined) as T | undefined)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {format(option)}
          </option>
        ))}
      </select>
    </label>
  );
}
