// An entry row (docs/site/components.md#component-reference "Entry row"): one link per entry, its name ellipsized, its key line at the right in its type's
// accent, and an optional second line in the muted ink. An `action`, such as the Collection's
// Remove, sits after the link, at the row's end.
//
// Three more variants, for Preact only. `ref` is an object a part refers to: its optional thumbnail
// and its line, from inline Markdown. `option` is a listbox option, a link or a plain row, its name
// with the query's match underlined. `ledger` is a row of a list a reader works through, such as Your library's
// entries: the type swatch and name, a line under it, a status, and actions at the right, with a panel under the row.
import type { ComponentChildren } from 'preact';
import { highlightMatch } from '#site/lib/search/search.ts';
import Rating from './Rating.tsx';
import Tag from './Tag.tsx';
import './shared.css';

interface EntryProps {
  variant?: 'entry';
  href: string;
  name: string;
  /** Its key line (docs/site/gallery.md#key-lines). */
  keyLine?: string;
  /** A second line, such as its source. */
  line?: string;
  /** Its type, for the accent; a row inside an element with data-type takes that one's. */
  type?: string;
  /** An item's rarity: its name and key line read in that rarity's color. */
  rarity?: string;
  /** A different source than the page's: reads in its status color with a tagged source line. */
  source?: { official: boolean; name?: string };
  /** Marks rows past a margin list's first eight, collapsed until "Show all" is clicked. */
  overflow?: boolean;
  /** A control after the link. */
  action?: ComponentChildren;
  /** Position in an ordered list, shown before the name. */
  rank?: number;
  /** A compact rating at the start of the row's line. */
  rating?: { mean: number | null; count: number };
}

interface RefProps {
  variant: 'ref';
  /** The ref's line, as inline Markdown HTML. */
  html: string;
  /** A thumbnail before the line. */
  media?: ComponentChildren;
}

interface OptionProps {
  variant: 'option';
  /** The option's id, for the listbox's `aria-activedescendant`. */
  id: string;
  name: string;
  /** The text the field holds, whose match in the name is underlined. */
  query?: string;
  /** Its key line, at the right. */
  keyLine?: string;
  type?: string;
  /** The option is a link when it has one. */
  href?: string;
  active: boolean;
  class?: string;
  onMouseEnter?: () => void;
  onMouseDown?: (event: MouseEvent) => void;
  onClick?: (event: MouseEvent) => void;
}

interface LedgerProps {
  variant: 'ledger';
  /** Where the name links; with `onOpen` instead, the name is a button that opens something in place, such as a drawer. */
  href?: string;
  onOpen?: () => void;
  name: string;
  /** Its type, for the swatch's accent. */
  type?: string;
  /** The line under the name: its type, when it changed, and any flag. */
  line?: ComponentChildren;
  /** Its status, usually a Tag. */
  status?: ComponentChildren;
  /** The primary action and the ⋯ menu, at the right. */
  actions?: ComponentChildren;
  /** A panel under the row, such as a thread or a confirmation. */
  children?: ComponentChildren;
}

export type EntryRowProps = EntryProps | RefProps | OptionProps | LedgerProps;

function LedgerRow({ href, onOpen, name, type, line, status, actions, children }: LedgerProps) {
  return (
    <li class="entry-row entry-row--ledger" data-type={type}>
      <div class="entry-row__main">
        <span class="entry-row__head">
          <span class="entry-row__swatch" aria-hidden="true" />
          {onOpen ? (
            <button type="button" class="entry-row__name entry-row__open" onClick={onOpen}>
              {name}
            </button>
          ) : (
            <a class="entry-row__name" href={href}>
              {name}
            </a>
          )}
        </span>
        {line !== undefined && <span class="entry-row__line">{line}</span>}
        {status !== undefined && <span class="entry-row__status">{status}</span>}
        {actions !== undefined && <span class="entry-row__actions">{actions}</span>}
      </div>
      {children}
    </li>
  );
}

/** A list of rows: the entry rows flow in columns, the ref rows stack. */
export function RowList({ variant = 'entry', children }: { variant?: 'entry' | 'ref'; children: ComponentChildren }) {
  return <ul class={variant === 'ref' ? 'entry-rows entry-rows--ref' : 'entry-rows'}>{children}</ul>;
}

function OptionRow({ id, name, query, keyLine, type, href, active, class: extra, onMouseEnter, onMouseDown, onClick }: OptionProps) {
  const hl = query === undefined ? undefined : highlightMatch(name, query);
  const cls = ['entry-row', 'entry-row--option', extra].filter(Boolean).join(' ');
  const body = (
    <>
      <span class="entry-row__name">
        {hl ? (
          <>
            {hl.before}
            <mark class="entry-row__match">{hl.match}</mark>
            {hl.after}
          </>
        ) : (
          name
        )}
      </span>
      {keyLine !== undefined && <span class="entry-row__key">{keyLine}</span>}
    </>
  );
  const shared = { id, role: 'option', 'aria-selected': active, class: cls, 'data-type': type, onMouseEnter, onMouseDown, onClick } as const;
  return href === undefined ? (
    <div {...(shared as object)}>{body}</div>
  ) : (
    <a {...(shared as object)} href={href} tabIndex={-1}>
      {body}
    </a>
  );
}

export default function EntryRow(props: EntryRowProps) {
  if (props.variant === 'option') return <OptionRow {...props} />;
  if (props.variant === 'ledger') return <LedgerRow {...props} />;
  if (props.variant === 'ref') {
    return (
      <li class="entry-row entry-row--ref">
        {props.media}
        <span dangerouslySetInnerHTML={{ __html: props.html }} />
      </li>
    );
  }
  const { href, name, keyLine, line, type, rarity, source, overflow, action, rank, rating } = props;
  const cls = ['entry-row', source ? `entry-row--${source.official ? 'official' : 'homebrew'}` : '', action !== undefined ? 'entry-row--action' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <li class={cls} data-type={type} data-rarity={rarity} data-overflow={overflow ? '' : undefined}>
      <a href={href}>
        {rank !== undefined && <span class="entry-row__rank" aria-hidden="true">{rank}</span>}
        <span class="entry-row__name">{name}</span>
        {keyLine !== undefined && <span class="entry-row__key">{keyLine}</span>}
        {(line !== undefined || rating !== undefined) && (
          <span class="entry-row__line">
            {rating !== undefined && (
              <span class="entry-row__rating">
                <Rating mean={rating.mean} count={rating.count} />
              </span>
            )}
            {line}
          </span>
        )}
        {source !== undefined && (
          <span class="entry-row__line entry-row__source">
            <Tag official={source.official} />
            {source.name !== undefined && <span>{source.name}</span>}
          </span>
        )}
      </a>
      {action}
    </li>
  );
}
