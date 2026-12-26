// The neighbours strip (docs/site/create.md#suggestions): the three library entries nearest the draft, each with its numbers
// beside the draft's, the ones that differ marked. Compare opens the page's Compare with the neighbour as its other side;
// Take opens the neighbour's parts list.
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import type { Neighbour } from '#site/lib/create/suggestions.ts';
import type { Entry } from '#site/lib/data/library.ts';

export interface NeighboursProps {
  neighbours: Neighbour[];
  /** Fetches a neighbour's full entry. */
  load: (id: string) => Promise<Entry | undefined>;
  onCompare: (id: string) => void;
  /** The parts of a neighbour's entry that can be taken; none for a type that takes nothing. */
  parts?: (entry: Entry) => ComponentChildren;
}

export default function Neighbours({ neighbours, load, onCompare, parts }: NeighboursProps) {
  const [open, setOpen] = useState<Entry>();
  if (neighbours.length === 0) return null;
  return (
    <section class="neighbours" aria-label="Nearest library entries">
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
              <Button onClick={() => onCompare(row.id)}>Compare</Button>
              {parts && <Button onClick={async () => setOpen(await load(row.id))}>Take</Button>}
            </span>
          </li>
        ))}
      </ul>
      {parts && (
        <Dialog id="create-neighbour" class="create-dialog" label="Take" open={open !== undefined} onClose={() => setOpen(undefined)}>
          {open && (
            <div class="parts-bin">
              <h2>Take from {open.name}</h2>
              {parts(open)}
            </div>
          )}
          <Button onClick={() => setOpen(undefined)}>Close</Button>
        </Dialog>
      )}
    </section>
  );
}
