// The classic create form's field controls (docs/site/create.md#the-creature-form): labeled text, number, choice, list, and ref
// fields in the design system's controls, shared by the creature form, its tools, and the stat block editor. Page forms use the
// page primitives instead (components/create/page/).
import { useContext, useState } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import { Chip, Toggle } from '#site/components/shared/Controls.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import { blocklistMessages, srdNameMessages } from '#site/lib/create/editor-support.ts';
import { EditorEnvContext } from './editor-env.ts';
import RulesField from './RulesField.tsx';

export const cap = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1).replace(/-/g, ' ');

export interface TextFieldProps {
  label: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  hint?: string;
  /** Prose in the rules-text editor, which is what `rows` marks; the number is how tall it starts. Without it, one plain line. */
  rows?: number;
  /** Lore and flavor in the editor: no tokens. */
  lore?: boolean;
  /** An entry's own name, which the SRD-name rule checks. */
  isName?: boolean;
  maxLength?: number;
}

/** A single plain line, or the rules-text editor when `rows` is set. Blank clears the value. */
export function TextField({ label, value, onChange, hint, rows, lore, isName, maxLength }: TextFieldProps) {
  const env = useContext(EditorEnvContext);
  if (rows) return <RulesField label={label} value={value} onChange={onChange} {...(hint && { hint })} {...(lore && { lore })} />;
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
  /** The text of the empty choice; without it the field always holds an option. */
  none?: string;
  format?: (option: T) => string;
  onChange: (value: T | undefined) => void;
}

export function SelectField<T extends string>({ label, value, options, none, format = cap, onChange }: SelectFieldProps<T>) {
  return (
    <label class="create-field">
      <span class="create-field__label">{label}</span>
      <select value={value ?? ''} onChange={(event) => onChange((event.currentTarget.value || undefined) as T | undefined)}>
        {none !== undefined && <option value="">{none}</option>}
        {options.map((option) => (
          <option key={option} value={option}>
            {format(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

export interface OptionalNumberProps {
  id: string;
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  /** The value a freshly enabled field starts at. */
  start: number;
  onChange: (value: number | undefined) => void;
}

/** A number that may be absent: a checkbox turns it on, then the scrub field sets it. */
export function OptionalNumber({ id, label, value, min, max, start, onChange }: OptionalNumberProps) {
  return (
    <div class="create-optional">
      <Toggle checked={value !== undefined} onChange={(on) => onChange(on ? start : undefined)}>
        {label}
      </Toggle>
      {value !== undefined && <NumberField id={id} label={`${label} value`} shortLabel="" value={value} min={min} max={max} onChange={onChange} />}
    </div>
  );
}

export interface ChipListProps {
  label: string;
  values: string[] | undefined;
  /** Choices the author can add from; free text is accepted too unless `strict`. */
  options?: readonly string[];
  strict?: boolean;
  onChange: (values: string[] | undefined) => void;
}

/** A list of short values as removable chips, added from a menu of choices or typed. */
export function ChipList({ label, values, options, strict, onChange }: ChipListProps) {
  const [text, setText] = useState('');
  const list = values ?? [];
  const add = (value: string) => {
    const next = value.trim();
    if (next && !list.includes(next)) onChange([...list, next]);
    setText('');
  };
  return (
    <div class="create-field" role="group" aria-label={label}>
      <span class="create-field__label">{label}</span>
      <div class="create-chips">
        {list.map((value) => (
          <Chip key={value} as="removable" tone="type" text={options ? cap(value) : value} onRemove={() => onChange(list.filter((v) => v !== value).length ? list.filter((v) => v !== value) : undefined)} />
        ))}
      </div>
      <div class="create-add">
        {options && (
          <select aria-label={`Add to ${label}`} value="" onChange={(event) => add(event.currentTarget.value)}>
            <option value="">Add…</option>
            {options.filter((option) => !list.includes(option)).map((option) => (
              <option key={option} value={option}>
                {cap(option)}
              </option>
            ))}
          </select>
        )}
        {!strict && (
          <>
            <input
              type="text"
              aria-label={`Type to add to ${label}`}
              value={text}
              onInput={(event) => setText(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  add(text);
                }
              }}
            />
            <Button onClick={() => add(text)}>Add</Button>
          </>
        )}
      </div>
    </div>
  );
}

export interface LibraryRecord {
  type: string;
  id: string;
  name: string;
}

export interface RefValue {
  ref: string;
  note?: string;
  count?: number;
}

export interface RefFieldProps {
  id: string;
  label: string;
  /** A ref, or plain text when `text` is allowed. */
  value: string | RefValue;
  /** The entry types the ref may point at. */
  types: readonly string[];
  library: LibraryRecord[];
  /** Plain text is a value too. */
  text?: boolean;
  count?: boolean;
  onChange: (value: string | RefValue) => void;
}

const refName = (value: string | RefValue, library: LibraryRecord[]): string =>
  typeof value === 'string' ? value : (library.find((r) => `${r.type}/${r.id}` === value.ref)?.name ?? value.ref);

/** A ref picked from the library by name, with the note and count a ref may carry, or plain text where the field allows it. */
export function RefField({ id, label, value, types, library, text, count, onChange }: RefFieldProps) {
  const choices = library.filter((r) => types.includes(r.type));
  const note = typeof value === 'string' ? undefined : value.note;
  const set = (name: string) => {
    const match = choices.find((r) => r.name.toLowerCase() === name.trim().toLowerCase());
    if (match) onChange({ ...(typeof value === 'string' ? {} : value), ref: `${match.type}/${match.id}` });
    else if (text) onChange(name);
    else if (typeof value !== 'string') onChange({ ...value, ref: value.ref });
  };
  const [typed, setTyped] = useState<string | undefined>();
  return (
    <div class="create-ref">
      <label class="create-field">
        <span class="create-field__label">{label}</span>
        <input
          type="text"
          list={`${id}-choices`}
          value={typed ?? refName(value, library)}
          onInput={(event) => {
            setTyped(event.currentTarget.value);
            set(event.currentTarget.value);
          }}
          onBlur={() => setTyped(undefined)}
        />
        <datalist id={`${id}-choices`}>
          {choices.slice(0, 400).map((r) => (
            <option key={`${r.type}/${r.id}`} value={r.name} />
          ))}
        </datalist>
      </label>
      {typeof value !== 'string' && (
        <>
          <TextField label="Note" value={note} onChange={(next) => onChange({ ...value, note: next })} />
          {count && <OptionalNumber id={`${id}-count`} label="Count" value={value.count} min={2} max={99} start={2} onChange={(next) => onChange({ ...value, count: next })} />}
        </>
      )}
    </div>
  );
}
