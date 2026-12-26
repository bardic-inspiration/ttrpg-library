// Repeating paragraphs for page forms (docs/site/create.md#page-forms): each item is an EditableLine
// that opens an EditorCard with move and remove actions, followed by a GhostAdd button. With `layout="inline"`,
// for a list that is itself inside a card, an item opens in place under its line instead.
import type { ComponentChildren } from 'preact';
import { useContext, useId, useRef, useState } from 'preact/hooks';
import { capitalize } from '#lib/wording/grammar.ts';
import Button from '#site/components/shared/Button.tsx';
import { DisclosureButton } from '#site/components/shared/Disclosure.tsx';
import { keepFocus } from '#site/components/shared/focus.ts';
import { move } from '#site/lib/move.ts';
import { PageFormContext } from './context.ts';
import EditableLine, { RemoveFromCard } from './EditableLine.tsx';
import { MoveButtons } from './Field.tsx';
import GhostAdd from './GhostAdd.tsx';
import { openBeside } from './link.ts';

export interface EntryListProps<T> {
  /** Base path for items (`${path}.${index}`). */
  path: string;
  /** Accessible name for the list group. */
  label: string;
  /** Singular noun for buttons (e.g. "effect", "benefit", "trait"). */
  noun: string;
  items: readonly T[];
  onChange: (next: T[]) => void;
  /** Creates a new blank item when "+ Add <noun>" is pressed. Without it the list has no add of its own, for a sheet that puts one elsewhere. */
  create?: () => T;
  /** A number the list is kept in order by, such as a feature's level: a new item, and one whose number changes, goes to its place. */
  order?: (item: T) => number | undefined;
  /** Printed summary of one item on the sheet. */
  summary: (item: T, index: number) => ComponentChildren;
  /** Editor fields for one item inside its EditorCard. */
  render: (item: T, index: number, update: (next: T) => void) => ComponentChildren;
  /** Optional control paths inside item `index` for problem-link routing. */
  controls?: (index: number) => readonly string[];
  /** More actions for item `index`'s card, before Remove, such as a lock. */
  actions?: (index: number) => ComponentChildren;
  /** Printed after the items and before the add button, such as a creature's Spellcasting. */
  after?: ComponentChildren;
  /** The entry needs an item, so while the list is empty its add is the prompt for one. */
  required?: boolean;
  /**
   * `inline` is for a list inside a card, where a second card would hide the first on a phone: one item at a time opens in place,
   * under its line. Its line or Escape closes it, and the card stays open.
   */
  layout?: 'inline';
}

interface InlineItemProps {
  path: string;
  label: string;
  open: boolean;
  onToggle: () => void;
  summary: ComponentChildren;
  editor: ComponentChildren;
  actions: ComponentChildren;
}

/** One item of an `inline` list: its line, and under it, while it's open, its fields. */
function InlineItem({ path, label, open, onToggle, summary, editor, actions }: InlineItemProps) {
  const contentId = useId();
  const editorId = useId();
  const own = useRef<HTMLDivElement>(null);
  return (
    <div
      class="page-entry-list__item"
      ref={own}
      onKeyDown={(event) => {
        // An Escape a control inside has used, such as a menu's, isn't for the item.
        if (!open || event.key !== 'Escape' || event.defaultPrevented) return;
        event.preventDefault();
        event.stopPropagation();
        own.current?.querySelector<HTMLElement>('.page-line__trigger')?.focus();
        onToggle();
      }}
    >
      <div class={open ? 'page-line page-line--open' : 'page-line'}>
        <DisclosureButton layout="line" class="page-line__trigger" path={path} controls={editorId} labelledBy={contentId} open={open} onToggle={onToggle} label={null} />
        <div class="page-line__content" id={contentId} onClick={(event) => !openBeside(event) && onToggle()}>
          {summary}
        </div>
      </div>
      <div class="page-entry-list__editor" id={editorId} role="group" aria-label={label} hidden={!open}>
        {open && (
          <>
            {editor}
            <div class="page-editor-card__actions">{actions}</div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Where the item at `index` belongs: where it is while its number is between its neighbours', else after the others whose
 * number is no greater, so items at one number keep the author's order.
 */
function placeOf<T>(items: readonly T[], index: number, order: (item: T) => number | undefined): number {
  const value = order(items[index]!);
  if (value === undefined) return index;
  const others = items.filter((_, i) => i !== index).map(order);
  const fits = others.slice(0, index).every((n) => n === undefined || n <= value) && others.slice(index).every((n) => n === undefined || n >= value);
  if (fits) return index;
  const later = others.findIndex((n) => n !== undefined && n > value);
  return later === -1 ? others.length : later;
}

export default function EntryList<T>({
  path,
  label,
  noun,
  items,
  onChange,
  create,
  order,
  summary,
  render,
  controls,
  actions,
  after,
  required,
  layout,
}: EntryListProps<T>) {
  const { setOpen, focus } = useContext(PageFormContext);
  /** The open item of an `inline` list, which the form's one open card doesn't count. */
  const [here, setHere] = useState<number>();
  const openItem = (index: number) => (layout === 'inline' ? setHere(index) : setOpen(`${path}.${index}`));
  const latest = useRef({ items, onChange });
  latest.current = { items, onChange };

  /** Moves the item at `index` to its place, keeping its card open and the focus on the same control of it. */
  const settle = (list: readonly T[], index: number) => {
    const to = placeOf(list, index, order!);
    if (to === index) return latest.current.onChange([...list]);
    const control = document.activeElement?.getAttribute('data-control-path');
    latest.current.onChange(move([...list], index, to));
    const from = `${path}.${index}.`;
    if (control?.startsWith(from)) focus(`${path}.${to}.${control.slice(from.length)}`);
    else openItem(to);
  };

  const updateAt = (index: number, next: T) => {
    const list = items.map((item, i) => (i === index ? next : item));
    if (!order || order(items[index]!) === order(next)) return onChange(list);
    // A number being dragged passes others on the way: the item moves once it's let go.
    if (document.querySelector('[data-scrubbing]')) {
      onChange(list);
      window.addEventListener('pointerup', () => settle(latest.current.items, index), { once: true });
      return;
    }
    settle(list, index);
  };

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    onChange(move([...items], from, to));
    openItem(to);
  };

  const removeAt = (index: number) => onChange(items.filter((_, i) => i !== index));

  const add = () => {
    const nextIndex = items.length;
    if (!create) return;
    const list = [...items, create()];
    const to = order ? placeOf(list, nextIndex, order) : nextIndex;
    onChange(to === nextIndex ? list : move(list, nextIndex, to));
    openItem(to);
  };

  return (
    <div class="page-entry-list" role="group" aria-label={label} data-control-path={path}>
      {items.map((item, index) => {
        const itemPath = `${path}.${index}`;
        const moves = <MoveButtons name={(at) => `${noun} ${at + 1}`} index={index} count={items.length} onMove={(to) => moveItem(index, to)} follow={layout === 'inline'} />;
        if (layout === 'inline') {
          return (
            <InlineItem
              key={itemPath}
              path={itemPath}
              label={`${noun} ${index + 1}`}
              open={here === index}
              onToggle={() => setHere(here === index ? undefined : index)}
              summary={summary(item, index)}
              editor={here === index && render(item, index, (next) => updateAt(index, next))}
              actions={
                <>
                  {moves}
                  {actions?.(index)}
                  <Button
                    variant="ghost"
                    onClick={(event: Event) => {
                      keepFocus((event.currentTarget as Element).closest('.page-entry-list__item'));
                      setHere(undefined);
                      removeAt(index);
                    }}
                  >
                    Remove
                  </Button>
                </>
              }
            />
          );
        }
        return (
          <EditableLine
            key={itemPath}
            path={itemPath}
            label={`${noun} ${index + 1}`}
            {...(controls && { controls: controls(index) })}
            editor={render(item, index, (next) => updateAt(index, next))}
            actions={
              <>
                {moves}
                {actions?.(index)}
                <RemoveFromCard path={itemPath} onRemove={() => removeAt(index)} />
              </>
            }
          >
            {summary(item, index)}
          </EditableLine>
        );
      })}
      {after}
      {create && <GhostAdd label={capitalize(noun)} onAdd={add} {...(required && items.length === 0 && { required: true, prompt: 'add' as const })} />}
    </div>
  );
}
