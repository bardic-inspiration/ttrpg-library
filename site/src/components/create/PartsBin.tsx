// The parts bin (docs/site/create.md#the-parts-bin): a dialog that searches every library entry by name and shows the one picked
// as its stat block, with a Take button on each trait, action, spell list, or stat block the draft can hold. Taking copies the part
// into the draft unchanged; the draft's own checks then speak to it.
import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import Button from '#site/components/shared/Button.tsx';
import Dialog from '#site/components/shared/Dialog.tsx';
import { fold } from '#lib/text.ts';
import { matchRank } from '#site/lib/search/search.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { partsOf, type Part, type WhyNot } from '#site/lib/create/tools.ts';

export interface BinRecord {
  type: string;
  id: string;
  name: string;
}

export interface PartsBinProps {
  open: boolean;
  onClose: () => void;
  /** A right-hand drawer on a desktop, a bottom sheet on a phone. */
  phone: boolean;
  /** Every entry of the ruleset's library. */
  records: BinRecord[];
  /** The label of each type, for the result list. */
  typeLabel: (type: string) => string;
  /** Fetches an entry's full file. */
  load: (type: string, id: string) => Promise<Entry | undefined>;
  /** The entry's stat block, drawn as the preview draws it. */
  render: (entry: Entry) => ComponentChildren;
  /** Why the draft can't take a part, or undefined when it can. */
  whyNot: (part: Part) => WhyNot | undefined;
  /** What a reason reads as. */
  reasonText: (why: WhyNot) => string;
  /** Whether the draft's type takes this part's kind at all; the others aren't listed. */
  takes: (part: Part) => boolean;
  take: (part: Part) => void;
  returnFocus?: () => HTMLElement | null | undefined;
}

const MAX_RESULTS = 20;

export default function PartsBin({ open, onClose, phone, records, typeLabel, load, render, whyNot, reasonText, takes, take, returnFocus }: PartsBinProps) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Entry>();
  const [taken, setTaken] = useState<string>();
  const folded = fold(query.trim());
  const results = folded
    ? records
        .map((record) => ({ record, rank: matchRank(record.name, folded) }))
        .filter((r) => r.rank >= 0)
        .sort((a, b) => a.rank - b.rank || a.record.name.localeCompare(b.record.name))
        .slice(0, MAX_RESULTS)
        .map((r) => r.record)
    : [];
  const parts = picked ? partsOf(picked).filter(takes) : [];
  return (
    <Dialog
      id="create-parts"
      placement={phone ? 'bottom' : 'right'}
      label="Parts bin"
      open={open}
      onClose={onClose}
      {...(returnFocus && { returnFocus })}
      head={<Button onClick={onClose}>Done</Button>}
    >
      <div class="parts-bin">
        <label class="create-field">
          <span class="create-field__label">Search the library</span>
          <input type="text" value={query} onInput={(event) => setQuery(event.currentTarget.value)} />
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
                    if (entry) {
                      setPicked(entry);
                      setTaken(undefined);
                    }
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
            {parts.length === 0 ? <p class="parts-bin__empty">Nothing in {picked.name} goes in this draft.</p> : (
              <ul class="parts-bin__parts" aria-label={`Parts of ${picked.name}`}>
                {parts.map((part) => {
                  const reason = whyNot(part);
                  return (
                    <li key={part.key}>
                      <span class="parts-bin__part">
                        {part.name} <span class="parts-bin__type">{part.kind}</span>
                      </span>
                      <Button
                        disabled={reason !== undefined}
                        aria-label={`Take ${part.name}`}
                        onClick={() => {
                          take(part);
                          setTaken(`Took ${part.name}`);
                        }}
                      >
                        Take
                      </Button>
                      {reason && <span class="parts-bin__why">{reasonText(reason)}</span>}
                    </li>
                  );
                })}
              </ul>
            )}
            <p class="parts-bin__status" role="status">{taken}</p>
            <div class="parts-bin__block">{render(picked)}</div>
          </section>
        )}
      </div>
    </Dialog>
  );
}
