// The parts of one library entry the draft can take, each with a Take button (docs/site/create.md#the-parts-bin): the parts
// bin's list, and the margin's Nearest panel's. Taking leaves the list open and says so.
import { useState } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import type { Entry } from '#site/lib/data/library.ts';
import { partsOf, type Part, type WhyNot } from '#site/lib/create/tools.ts';

export interface PartsListProps {
  entry: Entry;
  /** Why the draft can't take a part, or undefined when it can. */
  whyNot: (part: Part) => WhyNot | undefined;
  /** What a reason reads as. */
  reasonText: (why: WhyNot) => string;
  /** Whether the draft's type takes this part's kind at all; the others aren't listed. */
  takes: (part: Part) => boolean;
  take: (part: Part) => void;
}

export default function PartsList({ entry, whyNot, reasonText, takes, take }: PartsListProps) {
  const [taken, setTaken] = useState<string>();
  const parts = partsOf(entry).filter(takes);
  if (parts.length === 0) return <p class="parts-bin__empty">Nothing in {entry.name} goes in this draft.</p>;
  return (
    <>
      <ul class="parts-bin__parts" aria-label={`Parts of ${entry.name}`}>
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
                  setTaken(`Taken: ${part.name}`);
                }}
              >
                Take
              </Button>
              {reason && <span class="parts-bin__why">{reasonText(reason)}</span>}
            </li>
          );
        })}
      </ul>
      <p class="parts-bin__status" role="status">{taken}</p>
    </>
  );
}
