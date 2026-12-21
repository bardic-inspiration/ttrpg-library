// Library ref picker for page forms (docs/site/create.md#page-forms): a printed value chosen from the library's entries of a type
// by name, as a `<type>/<id>` ref. A ref the library doesn't hold stays a choice under its own text, so opening a draft never drops it.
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
  /** The empty choice's text, such as "Choose equipment…". */
  placeholder?: string;
  /** Splits the choices under headings, in the order given; a record no group takes is left out. */
  groups?: readonly { label: string; has: (record: R) => boolean }[];
  class?: string;
}

const byName = (a: RefRecord, b: RefRecord) => a.name.localeCompare(b.name);
const refOf = (record: RefRecord) => `${record.type}/${record.id}`;

export default function RefPick<R extends RefRecord>({ label, value, records, onChange, path, placeholder, groups, class: extra }: RefPickProps<R>) {
  const sorted = [...records].sort(byName);
  const known = sorted.some((record) => refOf(record) === value);
  const options = (list: readonly R[]) =>
    list.map((record) => (
      <option key={refOf(record)} value={refOf(record)}>
        {record.name}
      </option>
    ));
  return (
    <select
      class={['page-list-pick', extra].filter(Boolean).join(' ')}
      aria-label={label}
      data-control-path={path}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value)}
    >
      <option value="">{placeholder ?? 'Choose…'}</option>
      {value && !known && <option value={value}>{value}</option>}
      {groups
        ? groups.map((group) => {
            const list = sorted.filter(group.has);
            return list.length ? (
              <optgroup key={group.label} label={group.label}>
                {options(list)}
              </optgroup>
            ) : null;
          })
        : options(sorted)}
    </select>
  );
}
