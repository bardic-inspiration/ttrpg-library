// Library ref picker for page forms (docs/site/create.md#page-forms): a printed value chosen from the library's entries of a type
// by typing its name, as a `<type>/<id>` ref. A ref the library doesn't hold stays the choice under its own text, so opening a draft
// never drops it.
import Combobox, { type ComboOption } from '#site/components/shared/Combobox.tsx';

export interface RefRecord {
  type: string;
  id: string;
  name: string;
}

export interface RefPickProps<R extends RefRecord = RefRecord> {
  /** Accessible name, from its printed label. */
  label: string;
  /** The ref (`<type>/<id>`), or `''` for none chosen. */
  value: string;
  /** The library entries it may point at. */
  records: readonly R[];
  onChange: (ref: string) => void;
  path?: string;
  /** What an empty box says, such as "Choose equipment…". */
  placeholder?: string;
  /** Splits the choices under headings, in the order given; a record no group takes is left out. */
  groups?: readonly { label: string; has: (record: R) => boolean }[];
  /** Takes a name the library doesn't hold, where an entry may give one in place of a ref. */
  onText?: (text: string) => void;
  /** The name in force, when it isn't a ref. */
  text?: string;
}

const byName = (a: RefRecord, b: RefRecord) => a.name.localeCompare(b.name);
const optionOf = (record: RefRecord, group?: string): ComboOption => ({ value: `${record.type}/${record.id}`, label: record.name, ...(group && { group }) });

export default function RefPick<R extends RefRecord>({ label, value, records, onChange, path, placeholder, groups, onText, text }: RefPickProps<R>) {
  const sorted = [...records].sort(byName);
  const options = groups ? groups.flatMap((group) => sorted.filter(group.has).map((record) => optionOf(record, group.label))) : sorted.map((record) => optionOf(record));
  return (
    <Combobox
      label={label}
      value={value}
      options={options}
      onPick={onChange}
      placeholder={placeholder ?? 'Choose…'}
      {...(onText && { onText, keep: (typed: string) => `“${typed}”, not in the library` })}
      {...(text !== undefined && !value && { text })}
      {...(path && { attrs: { 'data-control-path': path } })}
    />
  );
}
