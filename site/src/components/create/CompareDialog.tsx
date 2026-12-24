// Compare (docs/site/create.md#fork-and-compare): two stat blocks side by side, each a draft or a library entry, the lines that
// differ marked. On a phone they stack, with a toggle for which shows.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import Dialog from '#site/components/shared/Dialog.tsx';
import Button from '#site/components/shared/Button.tsx';
import { Segmented } from '#site/components/shared/Controls.tsx';
import { differingPaths, linesOf, markDiffering } from '#site/lib/create/compare.ts';
import type { Slot } from '#site/lib/user-library/types.ts';

/** How many differences the line names before it counts the rest: two unrelated classes differ in every feature. */
const NAMED = 12;

export interface CompareOption {
  /** "current", "draft:<key>", or "library:<id>". */
  value: string;
  label: string;
  group: string;
}

export interface CompareDialogProps {
  open: boolean;
  onClose: () => void;
  phone: boolean;
  options: CompareOption[];
  /** The option the right side opens on, beside this draft; without one, each side stays as it was. */
  other?: string;
  /** The entry an option names. */
  load: (value: string) => Promise<Slot | undefined>;
  /** The entry's stat block and its components', with the preview's paths so lines can be matched. */
  render: (side: Slot) => ComponentChildren;
  /** Names what differs, for a type whose lines have no paths to match. */
  changes?: (a: Slot, b: Slot) => string[];
}

function SidePicker({ label, value, options, onChange }: { label: string; value: string; options: CompareOption[]; onChange: (value: string) => void }) {
  const groups = [...new Set(options.map((option) => option.group))];
  return (
    <label class="create-field">
      <span class="create-field__label">{label}</span>
      <select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {groups.map((group) => (
          <optgroup key={group} label={group}>
            {options.filter((option) => option.group === group).map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export default function CompareDialog({ open, onClose, phone, options, other, load, render, changes }: CompareDialogProps) {
  /** The sides as last picked, and the `other` they were picked under. */
  const [sides, setSides] = useState<{ a: string; b: string; from?: string }>({ a: 'current', b: '' });
  const [entries, setEntries] = useState<[Slot | undefined, Slot | undefined]>([undefined, undefined]);
  const [shown, setShown] = useState<'a' | 'b'>('a');
  const loadRef = useRef(load);
  loadRef.current = load;
  const refs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const;

  // The right side starts at the first option that isn't the current draft.
  const first = options.find((option) => option.value !== 'current')?.value ?? '';
  const [a, b] = other && sides.from !== other ? ['current', other] : [sides.a, sides.b || first];
  const pick = (a: string, b: string) => setSides({ a, b, ...(other && { from: other }) });
  // Forgets `other`, so opening on it again starts from it.
  const close = () => {
    setSides({ a, b });
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    let stale = false;
    Promise.all([loadRef.current(a), b ? loadRef.current(b) : Promise.resolve(undefined)]).then((loaded) => {
      if (!stale) setEntries(loaded);
    });
    return () => {
      stale = true;
    };
  }, [open, a, b]);

  useEffect(() => {
    const [left, right] = [refs[0].current, refs[1].current];
    if (!left || !right) return;
    const paths = differingPaths(linesOf(left), linesOf(right));
    markDiffering(left, paths);
    markDiffering(right, paths);
  }, [entries, shown, phone]);

  const differing = changes && entries[0] && entries[1] ? changes(entries[0], entries[1]) : undefined;

  return (
    <Dialog id="create-compare" class="create-dialog" label="Compare" open={open} onClose={close}>
      <h2>Compare</h2>
      <div class="create-compare__pickers">
        <SidePicker label="Left" value={a} options={options} onChange={(value) => pick(value, b)} />
        <SidePicker label="Right" value={b} options={options} onChange={(value) => pick(a, value)} />
      </div>
      {differing && <p role="status">{differing.length === 0 ? 'Nothing differs' : `Differs: ${differing.slice(0, NAMED).join(', ')}${differing.length > NAMED ? `, and ${differing.length - NAMED} more` : ''}`}</p>}
      {phone && (
        <Segmented label="Show" value={shown} onChange={setShown} options={[{ value: 'a', children: 'Left' }, { value: 'b', children: 'Right' }]} />
      )}
      <div class="create-compare" data-stacked={phone ? 'true' : undefined}>
        <div ref={refs[0]} class="create-compare__side" hidden={phone && shown !== 'a'}>{entries[0] && render(entries[0])}</div>
        <div ref={refs[1]} class="create-compare__side" hidden={phone && shown !== 'b'}>{entries[1] && render(entries[1])}</div>
      </div>
      <Button onClick={close}>Close</Button>
    </Dialog>
  );
}
