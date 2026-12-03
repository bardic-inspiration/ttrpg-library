// A type's list as a table (docs/site.md#gallery "The table"): a bookmark, Name with its subtitle,
// the type's registry `columns`, then Source. Each header but the flags sorts by its column. Priority
// columns hide as the table's container narrows. Without `onSort` and `onCart`, it's the static table
// the page shows without JavaScript: no sort buttons and no bookmarks.
import { NAME, SOURCE, type ColumnDef, type LibraryRecord, type SortKey } from '../../lib/gallery/config.ts';
import { cell, headerSort, isHomebrew, sortable, type Cell } from '../../lib/gallery/list.ts';
import { cartKey } from '../../lib/cart.ts';
import Bookmark from '../cart/Bookmark.tsx';
import { SortButton } from '../shared/Controls.tsx';

export interface TableProps {
  records: LibraryRecord[];
  columns: ColumnDef[];
  /** Each record's subtitle, by URL. */
  subtitles: Record<string, string>;
  /** Each record's source name, by URL. */
  sources: Map<string, string>;
  sort: SortKey;
  onSort?: (sort: SortKey) => void;
  /** The Collection's keys; with `onCart`, each row has its bookmark. */
  inCart?: ReadonlySet<string>;
  onCart?: (record: LibraryRecord, on: boolean) => void;
}

const priorityClass = (priority: 1 | 2 | undefined) => (priority === undefined ? '' : ` list-table__col--p${priority}`);

function CellView({ value }: { value: Cell }) {
  if (value.kind === 'missing') return <span class="list-table__missing">—</span>;
  if (value.kind === 'flags')
    return (
      <span class="list-table__flags">
        {value.flags.map((flag) => (
          <span key={flag.letter} class="list-table__flag" title={flag.label}>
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

export default function Table({ records, columns, subtitles, sources, sort, onSort, inCart, onCart }: TableProps) {
  const bookmarks = onCart !== undefined;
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
      <tbody>
        {records.map((record) => {
          const source = sources.get(record.url) ?? '';
          const subtitle = subtitles[record.url];
          return (
            <tr key={record.url} data-type={record.type}>
              {bookmarks && (
                <td class="list-table__bookmark">
                  <Bookmark name={record.name} inCart={inCart?.has(cartKey(record)) ?? false} onChange={(on) => onCart(record, on)} />
                </td>
              )}
              <th scope="row" class="list-table__name">
                <a href={record.url}>{record.name}</a>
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
        })}
      </tbody>
    </table>
  );
}
