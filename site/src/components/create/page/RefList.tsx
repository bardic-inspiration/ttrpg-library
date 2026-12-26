// A page form's list of links (docs/site/create.md#page-forms), such as a creature's gear or an item's base items: a row per
// item with its link, changed in place, its count and note, and Remove, over a search that adds one from the library.
import { Fragment, type ComponentChildren } from 'preact';
import EditText from './EditText.tsx';
import { Row } from './Field.tsx';
import RefPick, { type RefPickProps, type RefRecord } from './RefPick.tsx';
import RefSearch from './RefSearch.tsx';
import Scrub from './Scrub.tsx';

export interface RefItem {
  ref: string;
  note?: string;
  count?: number;
}

/** A link, or a name in plain words where the list takes one. */
export type RefRow = string | RefItem;

export interface RefListProps<T> {
  /** The list's printed name. */
  label: string;
  /** What one row is called, before its number; the list's name by default. */
  row?: string;
  rows: readonly T[];
  /** The link or name a row holds; a list of `RefRow`s needs neither this nor `write`. */
  read?: (row: T) => RefRow;
  /** The row holding another link or name. */
  write?: (row: T, item: RefRow) => T;
  /** The row a newly added link or name makes. */
  make?: (item: RefRow) => T;
  onChange: (rows: T[]) => void;
  records: readonly RefRecord[];
  /** The search's name, "Add to <label> from the library" by default. */
  add?: string;
  groups?: RefPickProps['groups'];
  /** The entries the search lists before anything is typed. */
  offer?: readonly RefRecord[];
  autoFocus?: boolean;
  /** Control path of the list; a row's is `<path>.<index>`. */
  path?: string;
  addPath?: string;
  /** Where a row keeps its link and its note, under its own path, when not the row itself and `note`. */
  keys?: { link?: string; note?: string };
  noted?: boolean;
  /** A link may carry a count, up to this. */
  count?: number;
  /** A row may be a name in plain words. With `links`, its words can hold a link. */
  text?: { links?: boolean; placeholder?: string };
  /** One more control in a row. */
  extra?: (row: T, name: string, set: (next: T) => void) => ComponentChildren;
  /** More about a row, under it. */
  below?: (row: T, name: string, set: (next: T) => void) => ComponentChildren;
}

/** `item` with `key` set, or left out where there's nothing to say. */
function withPart<K extends 'note' | 'count'>(item: RefItem, key: K, value: RefItem[K]): RefItem {
  const { [key]: _old, ...rest } = item;
  return (value === undefined || value === '' ? rest : { ...rest, [key]: value }) as RefItem;
}

export default function RefList<T = RefRow>(props: RefListProps<T>) {
  const { label, row: word = label, rows, records, onChange, add = `Add to ${label} from the library`, groups, offer, autoFocus, path, addPath, keys, noted, count, text, extra, below } = props;
  const read = props.read ?? ((row: T) => row as RefRow);
  const write = props.write ?? ((_row: T, item: RefRow) => item as T);
  const make = props.make ?? ((item: RefRow) => item as T);
  return (
    <div class="page-rows" role="group" aria-label={label} data-control-path={path}>
      {rows.map((row, i) => {
        const name = `${word} ${i + 1}`;
        const item = read(row);
        const at = path && `${path}.${i}`;
        const set = (next: T) => onChange(rows.map((other, j) => (j === i ? next : other)));
        const hold = (next: RefRow) => set(write(row, next));
        const link = typeof item === 'string' ? undefined : item;
        const value = link?.ref ?? '';
        // A name in words may replace a link only where no count or note would be lost with it.
        const typed = text && !text.links && (!link || (link.note === undefined && link.count === undefined));
        const controls = (
          <Row remove={`Remove ${name}`} onRemove={() => onChange(rows.filter((_, j) => j !== i))}>
            {!link && text?.links ? (
              <span class="page-row__words">
                <EditText label={name} links path={at} value={item as string} placeholder={text.placeholder} onChange={(next) => hold(next ?? '')} />
              </span>
            ) : (
              <RefPick
                label={name}
                path={at && (keys?.link ? `${at}.${keys.link}` : at)}
                value={value}
                records={records}
                groups={groups}
                onChange={(ref) => ref && hold(link ? { ...link, ref } : { ref })}
                {...(typed && { onText: (words: string) => hold(words) })}
                {...(!link && { text: item as string })}
              />
            )}
            {count !== undefined && link && (
              <Scrub
                label={`${name} count`}
                path={at && `${at}.count`}
                value={link.count ?? 1}
                min={1}
                max={count}
                format={(n) => `× ${n}`}
                onChange={(next) => hold(withPart(link, 'count', next === 1 ? undefined : next))}
              />
            )}
            {/* A name in words keeps the columns of a link's count and note. */}
            {count !== undefined && !link && !text?.links && <span />}
            {extra?.(row, name, set)}
            {noted && link && <EditText label={`${name} note`} path={at && `${at}.${keys?.note ?? 'note'}`} value={link.note} placeholder="note" onChange={(note) => hold(withPart(link, 'note', note))} />}
            {noted && !link && !text?.links && <span />}
          </Row>
        );
        return below ? (
          <div key={i} class="page-row-block" role="group" aria-label={name} data-control-path={at}>
            {controls}
            {below(row, name, set)}
          </div>
        ) : (
          <Fragment key={i}>{controls}</Fragment>
        );
      })}
      <RefSearch
        label={add}
        records={records}
        path={addPath}
        offer={offer}
        autoFocus={autoFocus}
        onRef={(ref) => onChange([...rows, make({ ref })])}
        {...(text && { onText: (words: string) => onChange([...rows, make(words)]) })}
      />
    </div>
  );
}
