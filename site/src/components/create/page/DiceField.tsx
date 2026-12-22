// Dice for page forms (docs/site/create.md#page-forms): how many, which die, and what's added, as three small controls. Where a flat
// number is allowed too, "flat" is one of the dice, so one control holds a wand's 7 charges and a candle's 1d8 + 1.
import { useState } from 'preact/hooks';
import ListPick from './ListPick.tsx';

export interface Dice {
  count: number;
  /** The die's faces, or 0 for a flat number. */
  faces: number;
  bonus: number;
}

const DICE = /^\s*(\d+)\s*(?:d\s*(\d+)\s*(?:\+\s*(\d+))?)?\s*$/i;

/** What "2d6", "1d6 + 1", or 7 rolls; undefined for text that isn't dice. */
export function readDice(value: string | number): Dice | undefined {
  const match = DICE.exec(String(value));
  if (!match) return undefined;
  return { count: Number(match[1]), faces: Number(match[2] ?? 0), bonus: Number(match[3] ?? 0) };
}

/** The dice as the library stores them: "2d6", "1d6 + 1", or a number when flat. */
export const writeDice = ({ count, faces, bonus }: Dice): string | number =>
  faces === 0 ? count : `${count}d${faces}${bonus > 0 ? ` + ${bonus}` : ''}`;

const FACES = [4, 6, 8, 10, 12, 20, 100];

export interface DiceFieldProps {
  /** Accessible name, from its printed label. */
  label: string;
  value: string | number;
  onChange: (value: string | number) => void;
  /** Control path for problem-link focus. */
  path?: string;
  /** The dice offered, by faces. */
  faces?: readonly number[];
  /** A flat number is a choice too, stored as a number. */
  flat?: boolean;
  /** The roll may add a number. */
  bonus?: boolean;
  /** One die, always: only which die is a choice. */
  one?: boolean;
}

export default function DiceField({ label, value, onChange, path, faces = FACES, flat, bonus, one }: DiceFieldProps) {
  const found = readDice(value);
  const read = found ?? { count: 1, faces: 6, bonus: 0 };
  /** What is being typed into a box, until focus leaves it. */
  const [typed, setTyped] = useState<{ part: 'count' | 'bonus'; text: string } | undefined>(undefined);
  const set = (next: Partial<Dice>) => {
    const dice = { ...read, ...next };
    onChange(writeDice({ ...dice, bonus: bonus && dice.faces ? dice.bonus : 0 }));
  };
  const shown = [...new Set([...faces, ...(read.faces ? [read.faces] : [])])].sort((a, b) => a - b);

  const box = (part: 'count' | 'bonus', least: number) => (
    <input
      type="text"
      inputMode="numeric"
      class="page-edit-text page-dice__box"
      aria-label={part === 'count' ? (read.faces ? `${label}: number of dice` : label) : `${label}: added`}
      data-control-path={part === 'count' ? path : undefined}
      value={typed?.part === part ? typed.text : String(read[part])}
      onFocus={(event) => event.currentTarget.select()}
      onInput={(event) => {
        const text = event.currentTarget.value;
        setTyped({ part, text });
        // A whole roll typed into the first box, "8d6 + 2", sets every part.
        const whole = part === 'count' ? readDice(text) : undefined;
        if (whole && whole.count > 0) set(whole.faces ? whole : { count: whole.count });
        else if (part === 'bonus' && /^\d+$/.test(text.trim())) set({ bonus: Number(text) });
      }}
      onBlur={() => setTyped(undefined)}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        setTyped(undefined);
        set({ [part]: Math.max(least, read[part] + step) });
      }}
    />
  );

  // Text that isn't dice shows as it is until it reads as a roll.
  if (!found && String(value) !== '') {
    return <input type="text" class="page-edit-text" aria-label={label} aria-invalid="true" data-control-path={path} value={String(value)} onInput={(event) => onChange(event.currentTarget.value)} />;
  }
  return (
    <span class="page-dice" role="group" aria-label={label} data-control-path={one ? path : undefined}>
      {!one && box('count', 1)}
      <ListPick
        label={`${label}: die`}
        value={String(read.faces)}
        options={[...(flat ? [{ value: '0', label: 'flat' }] : []), ...shown.map((n) => ({ value: String(n), label: `d${n}` }))]}
        onChange={(next) => set({ faces: Number(next) })}
      />
      {bonus && read.faces > 0 && (
        <>
          <span aria-hidden="true">+</span>
          {box('bonus', 0)}
        </>
      )}
    </span>
  );
}
