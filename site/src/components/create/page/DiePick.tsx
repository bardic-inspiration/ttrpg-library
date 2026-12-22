// Which die a page form's roll uses (docs/site/create.md#page-forms): the die in force, drawn, over a menu of the drawn dice. Where
// the value may be a number with no roll, "Fixed" is a choice too.
import type { ComponentChildren } from 'preact';
import { useId } from 'preact/hooks';
import Menu from '#site/components/shared/Menu.tsx';
import Die from '#site/icons/Die.tsx';

/** The dice a value may roll, smallest first. */
export const DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'] as const;

export interface DiePickProps {
  /** Accessible name, such as "Charges die". */
  label: string;
  /** The die (`d8`), or undefined for a fixed amount. */
  value: string | undefined;
  onChange: (die: string | undefined) => void;
  /** The dice offered; all of them by default. */
  dice?: readonly string[];
  /** A fixed amount is a choice. */
  fixed?: boolean;
  path?: string;
}

export default function DiePick({ label, value, onChange, dice = DICE, fixed, path }: DiePickProps) {
  const id = useId();
  const choice = (die: string | undefined, text: string, content: ComponentChildren) => ({ label: text, content, current: die === value, onSelect: () => onChange(die) });
  return (
    <span class="page-die-pick" data-control-path={path}>
      <Menu
        id={id}
        label={label}
        class="page-die-pick__menu"
        buttonClass="page-die-pick__trigger"
        panelClass="page-die-pick__panel"
        trigger={
          <>
            <span class="visually-hidden">{label}: </span>
            {value === undefined ? 'fixed' : <Die die={value} label={value} />}
          </>
        }
        items={[...dice.map((die) => choice(die, die, <Die die={die} label={die} />)), ...(fixed ? [choice(undefined, 'Fixed amount, no roll', 'Fixed')] : [])]}
      />
    </span>
  );
}
