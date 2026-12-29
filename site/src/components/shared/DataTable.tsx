// The site's one table (docs/site/components.md#component-reference), in three layouts:
//  - `list`: a type's list (docs/site/gallery.md#gallery "The table"): a bookmark, Name with its subtitle, the
//    type's registry `columns`, then Source. Each header but the flags sorts by its column. Priority
//    columns hide as the table's container narrows; narrower still, Name shows with one column, which
//    its header's menu picks. Without `onSort` and `onCollect`, it's the table the page shows without
//    JavaScript: no sort buttons or bookmarks, with the same initial narrow column.
//  - `static`: a read-only table of `columns` and `rows`, with the markdown tables' head and box.
//  - `ability-strip`: the six ability scores as a strip of boxes on screen, a plain table in print; with
//    `skills`, each box also lists the skills that use its ability, proficiency in bold.
// Cell kinds render through one map (`CELLS`), so a new kind is an entry there.
import { NAME, SOURCE, type ColumnDef, type FilterDef, type LibraryRecord, type SortKey } from '#site/lib/gallery/config.ts';
import { cell, groupRecords, headerSort, isHomebrew, sortable, type Cell } from '#site/lib/gallery/list.ts';
import { collectionKey } from '#site/lib/collection/store.ts';
import Bookmark from './Bookmark.tsx';
import Rating from './Rating.tsx';
import Die from '#site/icons/Die.tsx';
import { Chip, Radio, SortButton } from './Controls.tsx';
import Popover from './Popover.tsx';
import ChevronDownIcon from '#site/icons/ChevronDown.tsx';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import Tag from './Tag.tsx';
import type { ComponentChildren, JSX } from 'preact';
import Count from './Count.tsx';
import './shared.css';

export interface ListTableProps {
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
  /** The Collection's keys; with `onCollect`, each row has its bookmark. */
  collected?: ReadonlySet<string>;
  onCollect?: (record: LibraryRecord, on: boolean) => void;
  /** What a reader does with a row: with it, rows are focusable and preview their entries. */
  rows?: RowHandlers;
}

/** How a list's rows or cards respond (docs/site/gallery.md#gallery "Keyboard"). */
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
        'data-key': collectionKey(record),
        tabIndex: (rows.current === undefined ? first : rows.current === record.url) ? 0 : -1,
        [selectedAttr]: rows.selected === record.url ? 'true' : undefined,
        onClick: (event: MouseEvent) => rows.onClick(record, event),
        onDblClick: (event: MouseEvent) => rows.onDblClick(record, event),
        onKeyDown: (event: KeyboardEvent) => rows.onKeyDown(record, event),
        onFocus: (event: FocusEvent) => event.target === event.currentTarget && rows.onFocus(record),
      };

const priorityClass = (priority: 1 | 2 | undefined) => (priority === undefined ? '' : ` list-table__col--p${priority}`);

/** A column the narrow table can show beside Name: one of `columns`, or Source. */
interface Choice {
  path: string;
  label: string;
}

/**
 * The column a narrow table shows beside Name: the reader's pick, until the sort moves to another column;
 * else the sorted column, or the first other column when the sort already heads each group.
 */
export function narrowColumn(choices: Choice[], sortPath: string, picked?: { path: string; sort: string }, groupPath?: string): string | undefined {
  const sorted = choices.find((c) => c.path === sortPath);
  const own = picked && choices.find((c) => c.path === picked.path);
  if (own && (picked!.sort === sortPath || !sorted)) return own.path;
  if (sortPath === groupPath) return (choices.find((c) => c.path !== groupPath) ?? sorted)?.path;
  return (sorted ?? choices[0])?.path;
}

/** The narrow table's column menu: a radio list of the columns, in its header. */
function ColumnPicker({ choices, value, direction, onChange }: { choices: Choice[]; value: string; direction?: SortKey['dir']; onChange: (path: string) => void }) {
  const current = choices.find((c) => c.path === value);
  return (
    <Popover
      id="list-column"
      panelClass="scroll-cue-block"
      label="Show column"
      class="list-table__picker"
      buttonClass="list-table__sort list-table__picker-button"
      trigger={
        <>
          {current?.label}
          {direction && <span aria-hidden="true">{direction === 'asc' ? ' ↑' : ' ↓'}</span>}
          <ChevronDownIcon />
        </>
      }
    >
      {(close) => (
        <ul class="menu__values" role="radiogroup" aria-label="Show column">
          {choices.map((c) => (
            <li key={c.path} class="menu__value">
              <Radio
                id={`list-column-${c.path.replace(/[^a-z0-9-]/gi, '-')}`}
                name="list-column"
                checked={c.path === value}
                onChange={() => {
                  onChange(c.path);
                  close();
                }}
              >
                {c.label}
              </Radio>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}

/** A cell a `static` table's row holds: a gallery cell, markup from the markdown renderer, or a link. */
export type DataCell =
  | Cell
  | { kind: 'html'; html: string }
  | { kind: 'link'; href: string; text: string; class?: string; flags?: Extract<Cell, { kind: 'flags' }>['flags'] };

/** How each kind of cell renders: a new kind is an entry here, not a prop. */
const CELLS: { [K in DataCell['kind']]: (value: Extract<DataCell, { kind: K }>) => ComponentChildren } = {
  missing: () => <span class="list-table__missing">—</span>,
  flags: (value) => (
    <span class="list-table__flags">
      {value.flags.map((flag) => (
        <span key={flag.letter} class="list-table__flag" data-flag={flag.letter.toLowerCase()} title={flag.label}>
          <span aria-hidden="true">{flag.letter}</span>
          <span class="visually-hidden">{flag.label}</span>
        </span>
      ))}
    </span>
  ),
  rarity: (value) => (
    <span class="list-table__rarity" data-rarity={value.rarity}>
      {value.text}
    </span>
  ),
  school: (value) => (
    <span class={value.small ? 'school-glyph school-glyph--chip' : 'school-glyph'} data-school={value.school} title={value.text}>
      <span aria-hidden="true">{value.letter}</span>
      <span class="visually-hidden">{value.text}</span>
    </span>
  ),
  die: (value) => <Die die={value.die} label={value.text} class="list-table__die" />,
  cast: (value) => (
    <Chip as="static" data-cast={value.unit}>
      {value.text}
    </Chip>
  ),
  abbrs: (value) => (
    <span class="list-table__abbrs">
      {value.items.map((item) => (
        <Chip key={item.name} as="static" class="chip--abbr" title={item.name}>
          <span aria-hidden="true">{item.abbr}</span>
          <span class="visually-hidden">{item.name}</span>
        </Chip>
      ))}
    </span>
  ),
  rating: (value) => (value.mean === null ? <span class="list-table__missing" title={value.title}>—<span class="visually-hidden">{value.title}</span></span> : <Rating mean={value.mean} count={value.count} />),
  text: (value) => <>{value.text}</>,
  html: (value) => <span dangerouslySetInnerHTML={{ __html: value.html }} />,
  link: (value) => (
    <>
      <a class={(value.class ?? 'ref-link') || undefined} href={value.href}>
        {value.text}
      </a>
      {value.flags && value.flags.length > 0 && (
        <span class="data-table__inline-flags">
          <CellView value={{ kind: 'flags', flags: value.flags }} />
        </span>
      )}
    </>
  ),
};

function CellView({ value }: { value: DataCell }) {
  return <>{(CELLS[value.kind] as (v: DataCell) => ComponentChildren)(value)}</>;
}

function Header({
  label,
  path,
  sort,
  onSort,
  extra,
  picker,
}: {
  label: string;
  path?: string;
  sort: SortKey;
  onSort?: ListTableProps['onSort'];
  extra?: string;
  /** The narrow table's column menu, which stands in for the label there. */
  picker?: ComponentChildren;
}) {
  const sorted = path !== undefined && sort.path === path;
  const ariaSort = sorted ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined;
  const head =
    path !== undefined && onSort ? (
      <SortButton class="list-table__sort" direction={sorted ? sort.dir : undefined} onClick={() => onSort(headerSort(sort, path))}>
        {label}
      </SortButton>
    ) : (
      label
    );
  return (
    <th scope="col" class={`list-table__head${extra ?? ''}`} aria-sort={ariaSort} data-sorted={sorted || undefined}>
      {picker === undefined ? (
        head
      ) : (
        <>
          <span class="list-table__wide-head">{head}</span>
          <span class="list-table__narrow-head">{picker}</span>
        </>
      )}
    </th>
  );
}

const narrowClass = (path: string, shown?: string) => (path === shown ? ' list-table__col--shown' : ' list-table__col--rest');

function columnClass(column: ColumnDef, index: number, shown?: string) {
  const numeric = column.def?.kind === 'range' || column.rating;
  return `${priorityClass(column.priority)}${narrowClass(column.path, shown)}${index === 0 ? ' list-table__first' : ''}${numeric ? ' list-table__number' : ''}`;
}

interface ListCellsProps {
  record: LibraryRecord;
  columns: ColumnDef[];
  shown?: string;
  source: string;
  subtitle?: string;
  collected: boolean;
  onCollect?: ListTableProps['onCollect'];
  onFollow?: RowHandlers['onFollow'];
}

// Focus and preview selection change the row, leaving its cells alone.
function ListCells({ record, columns, shown, source, subtitle, collected, onCollect, onFollow }: ListCellsProps) {
  return useMemo(() => (
    <>
      {onCollect && (
        <td class="list-table__bookmark">
          <Bookmark name={record.name} collected={collected} onChange={(on) => onCollect(record, on)} />
        </td>
      )}
      <th scope="row" class="list-table__name">
        <a href={record.url} onClick={onFollow && (() => onFollow(record))}>
          {record.name}
        </a>
        {subtitle && <span class="list-table__subtitle" title={subtitle}>{subtitle}</span>}
      </th>
      {columns.map((column, i) => (
        <td key={column.path} class={`list-table__cell${columnClass(column, i, shown)}`}>
          <CellView value={cell(column, record)} />
        </td>
      ))}
      <td class={`list-table__cell list-table__source list-table__col--p1${narrowClass(SOURCE, shown)}`} title={source}>
        {isHomebrew(record) && <Tag variant="short" official={false} class="list-table__hb" />}
        <span class="list-table__source-name">{source}</span>
      </td>
    </>
  ), [record, columns, shown, source, subtitle, collected, onCollect, onFollow]);
}

function ListTable({ records, columns, subtitles, sources, sort, onSort, groupBy, groupNoun, collected, onCollect, rows }: ListTableProps) {
  const bookmarks = onCollect !== undefined;
  const firstUrl = records[0]?.url;
  const colSpan = (bookmarks ? 1 : 0) + 2 + columns.length;
  const groups = useMemo(
    () => groupBy && sort.path === groupBy.path ? groupRecords(records, groupBy, groupNoun) : undefined,
    [records, groupBy, groupNoun, sort.path],
  );
  // The narrow table shows Name and one column, which the reader picks from its header (docs/site/gallery.md#gallery "The table").
  const [picked, setPicked] = useState<{ path: string; sort: string }>();
  // The menu moves to the picked column's header, so focus follows it there.
  const table = useRef<HTMLTableElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    table.current?.querySelector<HTMLElement>('.list-table__picker-button')?.focus();
  });
  const choices: Choice[] = [...columns.map(({ path, label }) => ({ path, label })), { path: SOURCE, label: 'Source' }];
  const shownPath = narrowColumn(choices, sort.path, picked, groupBy?.path);
  const picker = (path: string) =>
    onSort && path === shownPath ? <ColumnPicker choices={choices} value={path} direction={sort.path === path ? sort.dir : undefined} onChange={(to) => {
          refocus.current = true;
          setPicked({ path: to, sort: sort.path });
        }}
      /> : undefined;

  const renderRow = (record: LibraryRecord) => (
    <tr key={record.url} data-type={record.type} {...rowProps(rows, record, record.url === firstUrl, 'aria-selected')}>
      <ListCells
        record={record}
        columns={columns}
        shown={shownPath}
        source={sources.get(record.url) ?? ''}
        subtitle={subtitles[record.url]}
        collected={collected?.has(collectionKey(record)) ?? false}
        onCollect={onCollect}
        onFollow={rows?.onFollow}
      />
    </tr>
  );

  return (
    <table ref={table} class="list-table">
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
              extra={columnClass(column, i, shownPath)}
              picker={picker(column.path)}
            />
          ))}
          <Header label="Source" path={SOURCE} sort={sort} onSort={onSort} extra={` list-table__source list-table__col--p1${narrowClass(SOURCE, shownPath)}`} picker={picker(SOURCE)} />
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

/** A column of a `static` table: its head, and how its cells align and render. */
export interface StaticColumn {
  key: string;
  /** The head: text, or markup such as a die icon. */
  label: ComponentChildren;
  align?: 'center' | 'end';
  /** Keeps the cell on one line. */
  nowrap?: boolean;
  /** A class for the column's cells, not its head. */
  class?: string;
}

/** A row of a `static` table: its row header, and each column's cell by its key. */
export interface StaticRow {
  key: string;
  /** The row header (`th[scope=row]`): the column `rowHeader` names. */
  header?: DataCell | ComponentChildren;
  cells: Record<string, DataCell | ComponentChildren>;
  /** A delineator: one cell across every column, naming the rows that follow it, on its own background. `cells` stay empty. */
  divider?: ComponentChildren;
  id?: string;
  class?: string;
  /** Extra attributes, such as the data hooks a page script finds the row by. */
  attrs?: Record<string, string | undefined>;
}

export interface StaticTableProps {
  layout: 'static';
  columns: StaticColumn[];
  rows: StaticRow[];
  /** The column whose head sits over the row headers; rows' `header` fills it. */
  rowHeader?: boolean;
  density?: 'regular' | 'compact';
  /** Row styles of the layout: striping, or a hover highlight. */
  zebra?: boolean;
  hover?: boolean;
  /** A visible title above the head. */
  caption?: string;
  /** Names the table for its scroll box (`Table: ...`). */
  label?: string;
  /** Caps the box's height; the head sticks as the rows scroll. */
  scroll?: boolean;
  class?: string;
  /** The box's own attributes (`data-type`, and the like). */
  attrs?: Record<string, string | undefined>;
}

const isCell = (value: unknown): value is DataCell =>
  typeof value === 'object' && value !== null && 'kind' in value && typeof (value as { kind: unknown }).kind === 'string' && (value as { kind: string }).kind in CELLS;

const content = (value: DataCell | ComponentChildren) => (isCell(value) ? <CellView value={value} /> : (value as ComponentChildren));

const alignClass = (column: StaticColumn, own = false) =>
  [column.align && `md-table__cell--${column.align}`, column.nowrap && 'md-table__cell--nowrap', own && column.class].filter(Boolean).join(' ') || undefined;

function StaticTable({ columns, rows, rowHeader = false, density = 'regular', zebra = false, hover = false, label, caption, scroll = false, class: className, attrs }: StaticTableProps) {
  const heads = columns.map((column) => column.label);
  const aria = label ?? caption ?? heads.filter((head): head is string => typeof head === 'string').join(', ');
  return (
    <div
      class={`md-table data-table${className ? ` ${className}` : ''}`}
      role="region"
      tabIndex={0}
      aria-label={`Table: ${aria}`}
      data-density={density}
      data-zebra={zebra || undefined}
      data-hover={hover || undefined}
      data-scroll={scroll || undefined}
      {...attrs}
    >
      <table>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col" class={alignClass(column)}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) =>
            row.divider !== undefined ? (
              <tr key={row.key} id={row.id} class={`data-table__divider${row.class ? ` ${row.class}` : ''}`} {...row.attrs}>
                <th scope="colgroup" colSpan={columns.length}>
                  {row.divider}
                </th>
              </tr>
            ) : (
              <tr key={row.key} id={row.id} class={row.class} {...row.attrs}>
                {columns.map((column, i) => {
                  const value = i === 0 && rowHeader ? row.header : row.cells[column.key];
                  const body = content(value);
                  return i === 0 && rowHeader ? (
                    <th key={column.key} scope="row" class={alignClass(column, true)}>
                      {body}
                    </th>
                  ) : (
                    <td key={column.key} class={alignClass(column, true)}>
                      {body}
                    </td>
                  );
                })}
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  );
}

/** One ability's score, modifier, and save, each formatted. */
export interface AbilityRow {
  ability: string;
  /** The score, or a create form's control for it. */
  score: ComponentChildren;
  mod: string;
  save: string;
  /** A create form's control printed in the save's place on screen. */
  saveControl?: ComponentChildren;
  /** Whether the save is proficient; falls back to save differing from modifier. */
  proficient?: boolean;
  /** The skills that use the ability, each formatted, for the `skills` strip. */
  skills?: AbilitySkill[];
}

/** One skill under its ability: its name, bonus, and proficiency when it has one. */
export interface AbilitySkill {
  name: string;
  bonus: string;
  proficiency?: 'proficient' | 'expertise';
  /** What the proficiency reads as for assistive technology ("Proficient"). */
  mark?: string;
}

export interface AbilityStripProps {
  layout: 'ability-strip';
  rows: AbilityRow[];
  /** `screen` is the strip of boxes; any other mode keeps the plain table. */
  mode?: string;
  /** On screen, each box lists its rows' `skills` under its save. */
  skills?: boolean;
}

function AbilityStrip({ rows, mode = 'screen', skills = false }: AbilityStripProps) {
  if (mode !== 'screen')
    return (
      <table class="ability-table">
        <thead>
          <tr>
            <th scope="col">Ability</th>
            <th scope="col">Score</th>
            <th scope="col">Mod</th>
            <th scope="col">Save</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.ability}>
              <th scope="row">{row.ability}</th>
              <td>{row.score}</td>
              <td>{row.mod}</td>
              <td>{row.save}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  return (
    <div class={`ability-strip${skills ? ' ability-strip--skills' : ''}`} role="table" aria-label={skills ? 'Ability scores and skills' : 'Ability scores'}>
      {rows.map((row) => {
        const prof = row.proficient ?? row.save !== row.mod;
        return (
          <div key={row.ability} class="ability-strip__box" role="row" data-proficient={skills && prof ? '' : undefined}>
            <span class="ability-strip__ability" role="rowheader">
              {row.ability}
            </span>
            <span class="ability-strip__score" role="cell">
              {row.score}
            </span>
            <span class="ability-strip__mod" role="cell">
              {row.mod}
            </span>
            <span class={`ability-strip__save${prof ? ' ability-strip__save--proficient' : ''}`} role="cell" data-proficient={prof ? '' : undefined}>
              {row.saveControl ?? <>Save {row.save}</>}
            </span>
            {skills && (
              <div class="ability-strip__skills-cell" role="cell">
                <ul class="ability-strip__skills">
                  {(row.skills ?? []).map((skill) => (
                    <li key={skill.name} class="ability-strip__skill" data-proficiency={skill.proficiency}>
                      <span class="ability-strip__pip" aria-hidden="true" />
                      <span class="ability-strip__skill-name">
                        {skill.name}
                        {skill.mark && <span class="visually-hidden"> ({skill.mark})</span>}
                      </span>
                      <span class="ability-strip__skill-bonus">{skill.bonus}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export type DataTableProps = (ListTableProps & { layout: 'list' }) | StaticTableProps | AbilityStripProps;

/** The one table: `layout` picks the list, the read-only table, or the ability strip. */
export default function DataTable(props: DataTableProps): JSX.Element {
  if (props.layout === 'static') return <StaticTable {...props} />;
  if (props.layout === 'ability-strip') return <AbilityStrip {...props} />;
  return <ListTable {...props} />;
}
