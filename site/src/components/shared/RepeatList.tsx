// The repeat list (docs/site/components.md#component-reference "Repeat list"): an ordered list of editable items. Each
// item is a disclosure whose summary is the item's own line, so a collapsed item reads as it will print; it opens to its
// fields. Items are added, removed, and moved up and down, by buttons the keyboard reaches.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import Button from './Button.tsx';
import { Details } from './Disclosure.tsx';
import './shared.css';

export interface RepeatListProps<T> {
  /** The list's accessible name, and what the add button adds: "Add <noun>". */
  label: string;
  noun: string;
  items: T[];
  /** The item's fields, shown when it is open. */
  render: (item: T, index: number) => ComponentChildren;
  /** The item's line, shown when it is collapsed and as the disclosure's name. */
  summary: (item: T, index: number) => ComponentChildren;
  onChange: (items: T[]) => void;
  /** A new item; add is hidden without it. */
  create?: () => T;
  class?: string;
  /** The create page's path for the list; item `i` is `<field>.<i>`, which a preview line names to reach it. */
  field?: string;
  /** A lock per item, which the create page's tools respect; none shows without it. */
  lock?: (item: T, index: number) => ComponentChildren;
}

/** `items` with the one at `from` moved to `to`. */
export function move<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return items;
  const next = items.slice();
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}

export default function RepeatList<T>({ label, noun, items, render, summary, onChange, create, class: extra, field, lock }: RepeatListProps<T>) {
  // The index of the item just added, which opens so its fields can be filled.
  const [fresh, setFresh] = useState<number | undefined>();
  return (
    <div class={['repeat-list', extra].filter(Boolean).join(' ')} role="group" aria-label={label}>
      <ol class="repeat-list__items">
        {items.map((item, i) => (
          <li key={i} class="repeat-list__item" {...(field && { 'data-target': `${field}.${i}` })}>
            <Details open={i === fresh} summaryClass="repeat-list__summary" summary={<span class="repeat-list__line">{summary(item, i)}</span>}>
              <div class="repeat-list__body">{render(item, i)}</div>
            </Details>
            <div class="repeat-list__tools">
              {lock?.(item, i)}
              <Button variant="ghost" label={`Move ${noun} ${i + 1} up`} disabled={i === 0} onClick={() => onChange(move(items, i, i - 1))}>↑</Button>
              <Button variant="ghost" label={`Move ${noun} ${i + 1} down`} disabled={i === items.length - 1} onClick={() => onChange(move(items, i, i + 1))}>↓</Button>
              <Button variant="ghost" label={`Remove ${noun} ${i + 1}`} onClick={() => onChange(items.filter((_, at) => at !== i))}>×</Button>
            </div>
          </li>
        ))}
      </ol>
      {create && (
        <Button
          onClick={() => {
            setFresh(items.length);
            onChange([...items, create()]);
          }}
        >
          Add {noun}
        </Button>
      )}
    </div>
  );
}
