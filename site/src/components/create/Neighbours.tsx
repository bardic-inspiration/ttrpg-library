// The neighbours strip (docs/site/create.md#suggestions): the three library entries nearest the draft, each with its numbers
// beside the draft's, the ones that differ marked. Compare opens the draft and the neighbour side by side; Borrow takes one
// of its parts into the draft.
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import type { Neighbour } from '#site/lib/create/suggestions.ts';
import type { Entry } from '#site/lib/data/library.ts';

export interface BorrowOption {
  /** "Trait: Regeneration". */
  label: string;
  /** Why it can't be taken into the draft, when it can't. */
  disabled?: string;
  take: () => void;
}

export interface NeighboursProps {
  neighbours: Neighbour[];
  /** Fetches a neighbour's full entry. */
  load: (id: string) => Promise<Entry | undefined>;
  /** The stat block of an entry, drawn as the preview draws it. */
  render: (entry: Entry) => ComponentChildren;
  /** The draft's own stat block, for the comparison. */
  draft: ComponentChildren;
  /** What of a neighbour's entry can be borrowed; none for a type that borrows nothing. */
  borrowable?: (entry: Entry) => BorrowOption[];
}

export default function Neighbours({ neighbours, load, render, draft, borrowable }: NeighboursProps) {
  const [open, setOpen] = useState<{ entry: Entry; mode: 'compare' | 'borrow' }>();
  if (neighbours.length === 0) return null;
  const pick = async (id: string, mode: 'compare' | 'borrow') => {
    const entry = await load(id);
    if (entry) setOpen({ entry, mode });
  };
  const options = open?.mode === 'borrow' && borrowable ? borrowable(open.entry) : [];
  return (
    <section class="neighbours" aria-label="Nearest library entries">
      <h2 class="neighbours__title">Nearest in the library</h2>
      <ul class="neighbours__list">
        {neighbours.map(({ row, facts }) => (
          <li key={row.id} class="neighbours__item">
            <span class="neighbours__name">{row.name}</span>
            <dl class="neighbours__facts">
              {facts.map((fact) => (
                <div key={fact.label} data-differs={fact.differs ? 'true' : undefined}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
            <span class="neighbours__actions">
              <Button variant="ghost" onClick={() => pick(row.id, 'compare')}>Compare</Button>
              {borrowable && <Button variant="ghost" onClick={() => pick(row.id, 'borrow')}>Borrow</Button>}
            </span>
          </li>
        ))}
      </ul>
      <Dialog id="create-neighbour" class="create-dialog" label={open?.mode === 'borrow' ? 'Borrow' : 'Compare'} open={open !== undefined} onClose={() => setOpen(undefined)}>
        {open?.mode === 'compare' && (
          <div class="neighbours__compare">
            <div>{draft}</div>
            <div>{render(open.entry)}</div>
          </div>
        )}
        {open?.mode === 'borrow' && (
          <>
            <h2>Borrow from {open.entry.name}</h2>
            {options.length === 0 ? <p>Nothing here to borrow.</p> : (
              <ul class="neighbours__borrow">
                {options.map((option) => (
                  <li key={option.label}>
                    <Button disabled={option.disabled !== undefined} onClick={() => { option.take(); setOpen(undefined); }}>{option.label}</Button>
                    {option.disabled && <span class="neighbours__why"> {option.disabled}</span>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <Button onClick={() => setOpen(undefined)}>Close</Button>
      </Dialog>
    </section>
  );
}
