// Dice for page forms (docs/site/create.md#page-forms): how many, which die, and what's added, as three small controls. Where a flat
// number is allowed too, "Fixed" is one of the dice, so one control holds a wand's 7 charges and a candle's 1d8 + 1.
// Its boxes take the keys a printed number does: arrows step (Shift for 10), Escape gives back what was there.
import { useRef, useState } from 'preact/hooks';
import DiePick, { DICE } from './DiePick.tsx';

export interface Dice {
  count: number;
  /** The die's faces, or 0 for a flat number. */
  faces: number;
  bonus: number;
}

/** The most dice a roll holds, and the largest number beside them or in their place. */
const MAX_DICE = 99;
const MAX_FLAT = 999;
const clamp = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n));

const ROLL = /^\s*(\d+)\s*(?:d\s*(\d+)\s*(?:\+\s*(\d+))?)?\s*$/i;

/** What "2d6", "1d6 + 1", or 7 rolls; undefined for text that isn't dice. */
export function readDice(value: string | number): Dice | undefined {
  const match = ROLL.exec(String(value));
  if (!match) return undefined;
  return { count: Number(match[1]), faces: Number(match[2] ?? 0), bonus: Number(match[3] ?? 0) };
}

/** The dice as the library stores them: "2d6", "1d6 + 1", or a number when flat. */
export const writeDice = ({ count, faces, bonus }: Dice): string | number =>
  faces === 0 ? count : `${count}d${faces}${bonus > 0 ? ` + ${bonus}` : ''}`;

export interface DiceFieldProps {
  /** Accessible name, from its printed label. */
  label: string;
  value: string | number;
  onChange: (value: string | number) => void;
  /** Control path for problem-link focus. */
  path?: string;
  /** The dice offered; all of them by default. */
  dice?: readonly string[];
  /** A flat number is a choice too, stored as a number. */
  flat?: boolean;
  /** The roll may add a number. */
  bonus?: boolean;
  /** One die, always: only which die is a choice. */
  one?: boolean;
}

export default function DiceField({ label, value, onChange, path, dice = DICE, flat, bonus, one }: DiceFieldProps) {
  const found = readDice(value);
  const read = found ?? { count: 1, faces: 6, bonus: 0 };
  /** What is being typed into a box, until focus leaves it. */
  const [typed, setTyped] = useState<{ part: 'count' | 'bonus'; text: string } | undefined>(undefined);
  /** The value when a box took focus. */
  const had = useRef(value);
  const most = (part: 'count' | 'bonus', faces: number) => (part === 'count' && faces ? MAX_DICE : MAX_FLAT);
  const set = (next: Partial<Dice>) => {
    const roll = { ...read, ...next };
    onChange(writeDice({ faces: roll.faces, count: clamp(roll.count, 1, most('count', roll.faces)), bonus: bonus && roll.faces ? clamp(roll.bonus, 0, MAX_FLAT) : 0 }));
  };
  const die = read.faces ? `d${read.faces}` : undefined;

  const box = (part: 'count' | 'bonus', least: number) => (
    <input
      type="text"
      inputMode="numeric"
      class="page-edit-text page-dice__box"
      aria-label={part === 'count' ? (read.faces ? `${label}: number of dice` : label) : `${label}: added`}
      data-control-path={part === 'count' ? path : undefined}
      value={typed?.part === part ? typed.text : String(read[part])}
      onFocus={(event) => {
        had.current = value;
        event.currentTarget.select();
      }}
      onInput={(event) => {
        const text = event.currentTarget.value;
        setTyped({ part, text });
        // A whole roll typed into the first box, "8d6 + 2", sets every part.
        const whole = part === 'count' ? readDice(text) : undefined;
        if (whole) set(whole.faces ? whole : { count: whole.count });
        else if (/^\s*-?\d+\s*$/.test(text)) set({ [part]: Number(text) });
      }}
      onBlur={(event) => {
        if (event.currentTarget.value.trim() === '') onChange(had.current);
        setTyped(undefined);
      }}
      onKeyDown={(event) => {
        // With nothing changed, Escape is for the card around the box.
        if (event.key === 'Escape' && (typed || value !== had.current)) {
          event.preventDefault();
          event.stopPropagation();
          onChange(had.current);
          setTyped(undefined);
          return;
        }
        const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        setTyped(undefined);
        set({ [part]: clamp(read[part] + step * (event.shiftKey ? 10 : 1), least, most(part, read.faces)) });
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
      <DiePick label={`${label}: die`} value={die} dice={die && !dice.includes(die) ? [...dice, die] : dice} {...(flat && { fixed: true })} onChange={(next) => set({ faces: Number(next?.slice(1) ?? 0) })} />
      {bonus && read.faces > 0 && (
        <>
          <span aria-hidden="true">+</span>
          {box('bonus', 0)}
        </>
      )}
    </span>
  );
}
