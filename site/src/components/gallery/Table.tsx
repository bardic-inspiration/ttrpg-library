// A type's list as a table (docs/site.md#gallery "The table"): a bookmark, Name with its subtitle,
// the type's registry `columns`, then Source. Each header but the flags sorts by its column. Priority
// columns hide as the table's container narrows. Without `onSort` and `onCart`, it's the static table
// the page shows without JavaScript: no sort buttons and no bookmarks.
import { NAME, SOURCE, type ColumnDef, type FilterDef, type LibraryRecord, type SortKey } from '../../lib/gallery/config.ts';
import { cell, groupRecords, headerSort, isHomebrew, sortable, type Cell } from '../../lib/gallery/list.ts';
import { cartKey } from '../../lib/cart.ts';
import Bookmark from '../cart/Bookmark.tsx';
import Die from '../../icons/Die.tsx';
import { SortButton } from '../shared/Controls.tsx';
import Count from '../shared/Count.tsx';

export interface TableProps {
  records: LibraryRecord[];
  columns: ColumnDef[];
  /** Each record's subtitle, by URL. */
  subtitles: Record<string, string>;
  /** Each record's source name, by URL. */
  sources: Map<string, string>;
  sort: SortKey;
  onSort?: (sort: SortKey) => void;
  /** Optional facet to group rows by when sorted by that facet. */
  groupBy?: FilterDef;
  /** Singular/plural item noun for group counts (e.g. `Spell` / `Spells`). */
  groupNoun?: { label: string; plural: string };
  /** The Collection's keys; with `onCart`, each row has its bookmark. */
  inCart?: ReadonlySet<string>;
  onCart?: (record: LibraryRecord, on: boolean) => void;
  /** What a reader does with a row: with it, rows are focusable and preview their entries. */
  rows?: RowHandlers;
}

/** How a list's rows or cards respond (docs/site.md#gallery "Keyboard"). */
export interface RowHandlers {
  /** The previewed entry's URL, whose row is marked selected. */
  selected?: string;
  /** The URL of the row that takes Tab focus: the last one focused, else the first. */
  current?: string;
  onClick: (record: LibraryRecord, event: MouseEvent) => void;
  onDblClick: (record: LibraryRecord, event: MouseEvent) => void;
  onKeyDown: (record: LibraryRecord, event: KeyboardEvent) => void;
  onFocus: (record: LibraryRecord) => void;
  /** Called as the entry's name is followed, before the page changes. */
  onFollow: (record: LibraryRecord) => void;
}

/** A row's or card's focus and selection attributes and handlers. */
export const rowProps = (rows: RowHandlers | undefined, record: LibraryRecord, first: boolean, selectedAttr: 'aria-selected' | 'aria-current') =>
  rows === undefined
    ? {}
    : {
        'data-key': cartKey(record),
        tabIndex: (rows.current === undefined ? first : rows.current === record.url) ? 0 : -1,
        [selectedAttr]: rows.selected === record.url ? 'true' : undefined,
        onClick: (event: MouseEvent) => rows.onClick(record, event),
        onDblClick: (event: MouseEvent) => rows.onDblClick(record, event),
        onKeyDown: (event: KeyboardEvent) => rows.onKeyDown(record, event),
        onFocus: (event: FocusEvent) => event.target === event.currentTarget && rows.onFocus(record),
      };

const priorityClass = (priority: 1 | 2 | undefined) => (priority === undefined ? '' : ` list-table__col--p${priority}`);

function CellView({ value }: { value: Cell }) {
  if (value.kind === 'missing') return <span class="list-table__missing">—</span>;
  if (value.kind === 'flags')
    return (
      <span class="list-table__flags">
        {value.flags.map((flag) => (
          <span key={flag.letter} class="list-table__flag" data-flag={flag.letter.toLowerCase()} title={flag.label}>
            <span aria-hidden="true">{flag.letter}</span>
            <span class="visually-hidden">{flag.label}</span>
          </span>
        ))}
      </span>
    );
  if (value.kind === 'rarity')
    return (
      <span class="list-table__rarity" data-rarity={value.rarity}>
        <span class="list-table__dot" aria-hidden="true" />
        {value.text}
      </span>
    );
  if (value.kind === 'school')
    return (
      <span class="school-glyph" data-school={value.school} title={value.text}>
        <span aria-hidden="true">{value.letter}</span>
        <span class="visually-hidden">{value.text}</span>
      </span>
    );
  if (value.kind === 'die') return <Die die={value.die} label={value.text} class="list-table__die" />;
  if (value.kind === 'cast')
    return (
      <span class="list-table__cast" data-cast={value.unit}>
        {value.text}
      </span>
    );
  if (value.kind === 'abbrs')
    return (
      <span class="list-table__abbrs">
        {value.items.map((item) => (
          <span key={item.name} class="list-table__abbr" title={item.name}>
            <span aria-hidden="true">{item.abbr}</span>
            <span class="visually-hidden">{item.name}</span>
          </span>
        ))}
      </span>
    );
  return <>{value.text}</>;
}

function Header({ label, path, sort, onSort, extra }: { label: string; path?: string; sort: SortKey; onSort?: TableProps['onSort']; extra?: string }) {
  const sorted = path !== undefined && sort.path === path;
  const ariaSort = sorted ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined;
  return (
    <th scope="col" class={`list-table__head${extra ?? ''}`} aria-sort={ariaSort} data-sorted={sorted || undefined}>
      {path !== undefined && onSort ? (
        <SortButton class="list-table__sort" direction={sorted ? sort.dir : undefined} onClick={() => onSort(headerSort(sort, path))}>
          {label}
        </SortButton>
      ) : (
        label
      )}
    </th>
  );
}

export default function Table({ records, columns, subtitles, sources, sort, onSort, groupBy, groupNoun, inCart, onCart, rows }: TableProps) {
  const bookmarks = onCart !== undefined;
  const firstUrl = records[0]?.url;
  const colSpan = (bookmarks ? 1 : 0) + 2 + columns.length;
  const groups = groupBy && sort.path === groupBy.path ? groupRecords(records, groupBy, groupNoun) : undefined;

  const renderRow = (record: LibraryRecord) => {
    const source = sources.get(record.url) ?? '';
    const subtitle = subtitles[record.url];
    return (
      <tr key={record.url} data-type={record.type} {...rowProps(rows, record, record.url === firstUrl, 'aria-selected')}>
        {bookmarks && (
          <td class="list-table__bookmark">
            <Bookmark name={record.name} inCart={inCart?.has(cartKey(record)) ?? false} onChange={(on) => onCart(record, on)} />
          </td>
        )}
        <th scope="row" class="list-table__name">
          <a href={record.url} onClick={rows && (() => rows.onFollow(record))}>
            {record.name}
          </a>
          {subtitle && <span class="list-table__subtitle">{subtitle}</span>}
        </th>
        {columns.map((column, i) => {
          const value = cell(column, record);
          const numeric = value.kind === 'text' && value.numeric;
          return (
            <td
              key={column.path}
              class={`list-table__cell${priorityClass(column.priority)}${i === 0 ? ' list-table__first' : ''}${numeric ? ' list-table__number' : ''}`}
            >
              <CellView value={value} />
            </td>
          );
        })}
        <td class="list-table__cell list-table__source list-table__col--p1" title={source}>
          {isHomebrew(record) && (
            <span class="hb-tag" title="Homebrew">
              <span aria-hidden="true">HB</span>
              <span class="visually-hidden">Homebrew</span>
            </span>
          )}
          <span class="list-table__source-name">{source}</span>
        </td>
      </tr>
    );
  };

  return (
    <table class="list-table">
      <thead>
        <tr>
          {bookmarks && (
            <th scope="col" class="list-table__head list-table__bookmark">
              <span class="visually-hidden">Collection</span>
            </th>
          )}
          <Header label="Name" path={NAME} sort={sort} onSort={onSort} extra=" list-table__name" />
          {columns.map((column, i) => (
            <Header
              key={column.path}
              label={column.label}
              path={sortable(column) ? column.path : undefined}
              sort={sort}
              onSort={onSort}
              extra={`${priorityClass(column.priority)}${i === 0 ? ' list-table__first' : ''}${column.def?.kind === 'range' ? ' list-table__number' : ''}`}
            />
          ))}
          <Header label="Source" path={SOURCE} sort={sort} onSort={onSort} extra=" list-table__source list-table__col--p1" />
        </tr>
      </thead>
      {groups ? (
        groups.map((group) => (
          <tbody key={group.key}>
            <tr class="list-table__group-row">
              <th scope="rowgroup" colSpan={colSpan} class="list-table__group">
                <span class="list-table__group-inner">
                  <span class="list-table__group-title">{group.label}</span>
                  <span class="list-table__group-rule" aria-hidden="true" />
                  <Count variant="plain" value={group.count} />
                </span>
              </th>
            </tr>
            {group.records.map(renderRow)}
          </tbody>
        ))
      ) : (
        <tbody>{records.map(renderRow)}</tbody>
      )}
    </table>
  );
}
