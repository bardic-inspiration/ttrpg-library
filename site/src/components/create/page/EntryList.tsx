// Repeating paragraphs for page forms (docs/site/create.md#page-forms): each item is an EditableLine
// that opens an EditorCard with move and remove actions, followed by a GhostAdd button.
import type { ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import { capitalize } from '#lib/wording/grammar.ts';
import Button from '#site/components/shared/Button.tsx';
import { move } from '#site/components/shared/RepeatList.tsx';
import { PageFormContext } from './context.ts';
import EditableLine from './EditableLine.tsx';
import GhostAdd from './GhostAdd.tsx';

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
  class?: string;
}

export default function EntryList<T>({
  path,
  label,
  noun,
  items,
  onChange,
  create,
  summary,
  render,
  controls,
  actions,
  after,
  class: extra,
}: EntryListProps<T>) {
  const { setOpen } = useContext(PageFormContext);

  const updateAt = (index: number, next: T) => {
    onChange(items.map((item, i) => (i === index ? next : item)));
  };

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    onChange(move([...items], from, to));
    setOpen(`${path}.${to}`);
  };

  const removeAt = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
    setOpen(undefined);
  };

  const add = () => {
    const nextIndex = items.length;
    if (!create) return;
    onChange([...items, create()]);
    setOpen(`${path}.${nextIndex}`);
  };

  return (
    <div class={['page-entry-list', extra].filter(Boolean).join(' ')} role="group" aria-label={label} data-control-path={path}>
      {items.map((item, index) => {
        const itemPath = `${path}.${index}`;
        return (
          <EditableLine
            key={itemPath}
            path={itemPath}
            label={`${noun} ${index + 1}`}
            {...(controls && { controls: controls(index) })}
            editor={render(item, index, (next) => updateAt(index, next))}
            actions={
              <>
                <Button
                  variant="ghost"
                  label={`Earlier: ${noun} ${index + 1}`}
                  disabled={index === 0}
                  onClick={() => moveItem(index, index - 1)}
                >
                  ↑
                </Button>
                <Button
                  variant="ghost"
                  label={`Later: ${noun} ${index + 1}`}
                  disabled={index === items.length - 1}
                  onClick={() => moveItem(index, index + 1)}
                >
                  ↓
                </Button>
                {actions?.(index)}
                <Button variant="ghost" onClick={() => removeAt(index)}>
                  Remove
                </Button>
              </>
            }
          >
            {summary(item, index)}
          </EditableLine>
        );
      })}
      {after}
      {create && <GhostAdd label={capitalize(noun)} onAdd={add} />}
    </div>
  );
}
