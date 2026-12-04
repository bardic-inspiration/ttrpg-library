// The Collection button and drawer (docs/site.md#the-collection). The top bar's secondary button,
// a bookmark, the word Collection, and the count badge, opens the drawer: a modal dialog headed
// "Your prep" over "Collection", listing the entries grouped by type in the order the types were
// first added, each an entry row with its key line and a Remove button. Remove takes an entry out
// at once and moves focus to the next row's Remove, else Close; Escape, Close, and the scrim close
// the drawer and return focus to the button. While the Collection holds entries, the foot holds its
// export and Clear (components/export/SetActions.tsx); once Clear empties it, focus moves to Close.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { setInCart } from '../../lib/cart.ts';
import { entriesSuffix, focusAfterRemove, groupByType } from '../../lib/collection.ts';
import { keyEntry } from '../../lib/gallery/selection.ts';
import BookmarkIcon from '../../icons/Bookmark.tsx';
import CloseIcon from '../../icons/Close.tsx';
import Button, { countBadge } from '../shared/Button.tsx';
import Drawer from '../shared/Drawer.tsx';
import EntryRow from '../shared/EntryRow.tsx';
import './collection.css';

/** What the drawer shows of an entry: its name, its page, and its key line. */
export interface CollectionEntry {
  key: string;
  name: string;
  url: string;
  keyLine: string;
}

export interface CollectionDrawerProps {
  /** The Collection's keys, in the order they were added. */
  cart: string[];
  /** Describes the Collection's keys; called when the drawer opens on keys it hasn't described. */
  describe: (keys: string[]) => Promise<CollectionEntry[]>;
  /** A type's plural label, which heads its group. */
  plural?: (ruleset: string, type: string) => string;
  /** The site base URL, ending in `/`, for an entry not yet described. */
  base?: string;
  /** The drawer's id, unique on the page. */
  id?: string;
  /** Starts open, with these entries described; for tests. */
  open?: boolean;
  entries?: CollectionEntry[];
  /** Renders the drawer as a still copy in place; for the style guide. */
  sample?: boolean;
  /** The foot, shown while the Collection holds entries; given what to call once Clear has emptied it. */
  foot?: (cleared: () => void) => ComponentChildren;
}

export default function CollectionDrawer({
  cart,
  describe,
  plural = (_ruleset, type) => type,
  base = '/',
  id = 'collection',
  open: initial = false,
  entries: given = [],
  sample = false,
  foot,
}: CollectionDrawerProps) {
  const [open, setOpen] = useState(initial || sample);
  const [entries, setEntries] = useState<Map<string, CollectionEntry>>(() => new Map(given.map((e) => [e.key, e])));
  const [failed, setFailed] = useState(false);
  // The row whose Remove takes focus after a removal; null for the Close button.
  const [focusNext, setFocusNext] = useState<string | null | undefined>(undefined);
  const button = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const titleId = `${id}-title`;

  const missing = cart.filter((key) => !entries.has(key));
  useEffect(() => {
    if (!open || missing.length === 0) return;
    let live = true;
    describe(missing)
      .then((found) => live && setEntries((current) => new Map([...current, ...found.map((e) => [e.key, e] as const)])))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, missing.join('\n')]);

  useEffect(() => {
    if (focusNext === undefined) return;
    const root = body.current?.closest('.drawer');
    const target =
      focusNext === null
        ? root?.querySelector<HTMLButtonElement>('.collection__close')
        : [...(root?.querySelectorAll<HTMLButtonElement>('.collection__remove') ?? [])].find((b) => b.dataset.key === focusNext);
    target?.focus();
    setFocusNext(undefined);
  }, [focusNext]);

  const rows = cart.flatMap((key) => {
    const [where] = keyEntry(key);
    if (!where) return [];
    const entry = entries.get(key);
    const name = entry?.name ?? (failed ? where.id : '…');
    return [{ key, ruleset: where.ruleset, type: where.type, name, url: entry?.url ?? `${base}${key}/`, keyLine: entry?.keyLine }];
  });
  const groups = groupByType(rows);
  const order = groups.flatMap((group) => group.entries.map((row) => row.key));

  const remove = (key: string) => {
    setFocusNext(focusAfterRemove(order, key) ?? null);
    setInCart(key, false);
  };

  return (
    <>
      {!sample && (
        <span class="collection-button" ref={button}>
          {/* Named by its text, "Collection, 3 entries": the word, hidden below the breakpoint, the badge, and a hidden suffix. */}
          <Button aria-haspopup="dialog" onClick={() => setOpen(true)}>
            <BookmarkIcon />
            <span class="collection-button__word">Collection</span>
            <span class="visually-hidden">, </span>
            {countBadge(cart.length)}
            <span class="visually-hidden">{entriesSuffix(cart.length)}</span>
          </Button>
        </span>
      )}
      <Drawer
        id={id}
        class="collection"
        labelledBy={titleId}
        open={open}
        sample={sample}
        onClose={() => setOpen(false)}
        returnFocus={() => button.current?.querySelector('button')}
        foot={foot && cart.length > 0 ? foot(() => setFocusNext(null)) : undefined}
        head={
          <>
            <div class="collection__heading">
              <p class="eyebrow">Your prep</p>
              <h2 class="collection__title" id={titleId}>
                Collection
              </h2>
            </div>
            <Button variant="ghost" class="collection__close" label="Close" onClick={() => setOpen(false)}>
              <CloseIcon />
            </Button>
          </>
        }
      >
        <div ref={body}>
          {groups.length === 0 ? (
            <div class="collection__empty">
              <p class="collection__empty-title">Nothing collected yet</p>
              <p>Use the bookmark on any row, card, or page to gather entries for your next session.</p>
            </div>
          ) : (
            groups.map((group) => (
              <div class="collection__group" data-type={group.type} key={`${group.ruleset}/${group.type}`}>
                <h3 class="eyebrow collection__group-title">
                  {plural(group.ruleset, group.type)} · {group.entries.length}
                </h3>
                <ul class="entry-rows collection__rows">
                  {group.entries.map((row) => (
                    <EntryRow
                      key={row.key}
                      href={row.url}
                      name={row.name}
                      keyLine={row.keyLine}
                      action={
                        <Button variant="icon" class="collection__remove" label={`Remove ${row.name}`} data-key={row.key} onClick={() => remove(row.key)}>
                          <CloseIcon />
                        </Button>
                      }
                    />
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </Drawer>
    </>
  );
}
