// A page form's list of refs or plain names (docs/site/create.md#page-forms), such as a creature's gear or spells: a row
// per item, each a library pick or typed text, with its note and count, and the adds under them.
import Button from '#site/components/shared/Button.tsx';
import EditText from './EditText.tsx';
import GhostAdd from './GhostAdd.tsx';
import RefPick, { type RefRecord } from './RefPick.tsx';
import Scrub from './Scrub.tsx';

export type RefRow = string | { ref: string; note?: string; count?: number };

export interface RefRowsProps {
  /** The list's printed name. */
  label: string;
  /** Singular noun for the adds and each row's controls. */
  noun: string;
  path: string;
  items: readonly RefRow[];
  records: readonly RefRecord[];
  onChange: (items: RefRow[]) => void;
  /** An item may be plain text instead of a ref. */
  text?: boolean;
  /** A ref may carry a count. */
  count?: boolean;
}

export default function RefRows({ label, noun, path, items, records, onChange, text, count }: RefRowsProps) {
  const set = (index: number, next: RefRow) => onChange(items.map((item, i) => (i === index ? next : item)));
  return (
    <div class="page-ref-rows" role="group" aria-label={label} data-control-path={path}>
      <span class="page-card-label">{label}</span>
      {items.map((item, i) => {
        const name = `${label} ${i + 1}`;
        return (
          <div key={i} class="page-ref-rows__row">
            {typeof item === 'string' ? (
              <EditText label={name} value={item} placeholder={`Name the ${noun}`} onChange={(next) => set(i, next ?? '')} />
            ) : (
              <>
                <RefPick label={name} value={item.ref} records={records} onChange={(ref) => set(i, { ...item, ref })} />
                {count && (
                  <span>
                    × <Scrub label={`${name} count`} value={item.count ?? 1} min={1} max={99} onChange={(next) => set(i, { ...item, count: next === 1 ? undefined : next })} />
                  </span>
                )}
                <EditText label={`${name} note`} value={item.note} placeholder="Note" onChange={(note) => set(i, { ...item, note })} />
              </>
            )}
            <Button variant="ghost" label={`Remove ${name}`} onClick={() => onChange(items.filter((_, at) => at !== i))}>
              ×
            </Button>
          </div>
        );
      })}
      <div class="page-chip-group">
        <GhostAdd label={`Add ${noun}`} onAdd={() => onChange([...items, { ref: '' }])} />
        {text && <GhostAdd label={`Add ${noun} by name`} onAdd={() => onChange([...items, ''])} />}
      </div>
    </div>
  );
}
