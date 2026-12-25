// The parts bin (docs/site/create.md#the-parts-bin): a dialog that searches every library entry by name and shows the one picked
// as its stat block, with a Take button on each trait, action, spell list, or stat block the draft can hold. Taking copies the part
// into the draft; the draft's own checks then speak to it.
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import { fold } from '#lib/text.ts';
import { matchRank } from '#site/lib/search/search.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { Part, WhyNot } from '#site/lib/create/tools.ts';
import PartsList, { type PartsListProps } from './PartsList.tsx';

export interface BinRecord {
  type: string;
  id: string;
  name: string;
}

export interface PartsBinProps extends Omit<PartsListProps, 'entry'> {
  open: boolean;
  onClose: () => void;
  /** A right-hand drawer on a desktop, a bottom sheet on a phone. */
  phone: boolean;
  /** Every entry of the ruleset's library. */
  records: BinRecord[];
  /** What the dialog is for, in one line. */
  purpose: string;
  /** The label of each type, for the result list. */
  typeLabel: (type: string) => string;
  /** Fetches an entry's full file. */
  load: (type: string, id: string) => Promise<Entry | undefined>;
  /** The entry's stat block, drawn as the preview draws it. */
  render: (entry: Entry) => ComponentChildren;
}

const MAX_RESULTS = 20;

export default function PartsBin({ open, onClose, phone, records, purpose, typeLabel, load, render, whyNot, reasonText, takes, take }: PartsBinProps) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Entry>();
  const folded = fold(query.trim());
  const results = folded
    ? records
        .map((record) => ({ record, rank: matchRank(record.name, folded) }))
        .filter((r) => r.rank >= 0)
        .sort((a, b) => a.rank - b.rank || a.record.name.localeCompare(b.record.name))
        .slice(0, MAX_RESULTS)
        .map((r) => r.record)
    : [];
  return (
    <Dialog
      id="create-parts"
      placement={phone ? 'bottom' : 'right'}
      label="Parts bin"
      open={open}
      onClose={onClose}
      head={<Button onClick={onClose}>Done</Button>}
    >
      <div class="parts-bin">
        <p class="parts-bin__purpose">{purpose}</p>
        <label class="create-field">
          <span class="create-field__label">Search the library</span>
          <input type="text" autofocus value={query} onInput={(event) => setQuery(event.currentTarget.value)} />
        </label>
        {folded && results.length === 0 && <p class="parts-bin__empty">Nothing in the library has that name.</p>}
        {results.length > 0 && (
          <ul class="parts-bin__results" aria-label="Entries">
            {results.map((record) => (
              <li key={`${record.type}/${record.id}`}>
                <Button
                  variant="ghost"
                  aria-pressed={picked?.type === record.type && picked.id === record.id}
                  onClick={async () => {
                    const entry = await load(record.type, record.id);
                    if (entry) setPicked(entry);
                  }}
                >
                  {record.name} <span class="parts-bin__type">{typeLabel(record.type)}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
        {picked && (
          <section class="parts-bin__entry" aria-label={picked.name}>
            <h2 class="parts-bin__title">{picked.name}</h2>
            <PartsList key={`${picked.type}/${picked.id}`} entry={picked} whyNot={whyNot} reasonText={reasonText} takes={takes} take={take} />
            <div class="parts-bin__block">{render(picked)}</div>
          </section>
        )}
      </div>
    </Dialog>
  );
}
