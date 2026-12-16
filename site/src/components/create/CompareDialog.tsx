// Compare (docs/site/create.md#fork-and-compare): two stat blocks side by side, each a draft or a library entry, the lines that
// differ marked. On a phone they stack, with a toggle for which shows.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import Dialog from '#site/components/shared/Dialog.tsx';
import Button from '#site/components/shared/Button.tsx';
import { Segmented } from '#site/components/shared/Controls.tsx';
import { differingPaths, linesOf, markDiffering } from '#site/lib/create/compare.ts';
import type { Entry } from '#site/lib/data/library.ts';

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
  /** The entry an option names. */
  load: (value: string) => Promise<Entry | undefined>;
  /** The entry's stat block, with the preview's paths so lines can be matched. */
  render: (entry: Entry) => ComponentChildren;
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

export default function CompareDialog({ open, onClose, phone, options, load, render }: CompareDialogProps) {
  const [sides, setSides] = useState<[string, string]>(['current', '']);
  const [entries, setEntries] = useState<[Entry | undefined, Entry | undefined]>([undefined, undefined]);
  const [shown, setShown] = useState<'a' | 'b'>('a');
  const loadRef = useRef(load);
  loadRef.current = load;
  const refs = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const;

  // The other side starts at the first option that isn't the current draft.
  const other = options.find((option) => option.value !== 'current')?.value ?? '';
  const [a, b] = [sides[0], sides[1] || other];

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

  return (
    <Dialog id="create-compare" class="create-dialog" label="Compare" open={open} onClose={onClose}>
      <h2>Compare</h2>
      <div class="create-compare__pickers">
        <SidePicker label="Left" value={a} options={options} onChange={(value) => setSides([value, b])} />
        <SidePicker label="Right" value={b} options={options} onChange={(value) => setSides([a, value])} />
      </div>
      {phone && (
        <Segmented label="Show" value={shown} onChange={setShown} options={[{ value: 'a', children: 'Left' }, { value: 'b', children: 'Right' }]} />
      )}
      <div class="create-compare" data-stacked={phone ? 'true' : undefined}>
        <div ref={refs[0]} class="create-compare__side" hidden={phone && shown !== 'a'}>{entries[0] && render(entries[0])}</div>
        <div ref={refs[1]} class="create-compare__side" hidden={phone && shown !== 'b'}>{entries[1] && render(entries[1])}</div>
      </div>
      <Button onClick={onClose}>Close</Button>
    </Dialog>
  );
}
