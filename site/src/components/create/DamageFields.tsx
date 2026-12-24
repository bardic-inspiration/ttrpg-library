// The one set of fields damage has (docs/site/create.md#damage), in the order it is read: how many dice, which die, what's added, and
// the type. A form lays them out under labels, and a card as a row. Each place says what it allows.
import type { ComponentChildren } from 'preact';
import type { DamageAllows } from '#site/lib/create/slots.ts';
import { optionsOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { Adjusted } from './page/Adjusted.tsx';
import DiceField from './page/DiceField.tsx';
import EditText from './page/EditText.tsx';
import ListPick from './page/ListPick.tsx';

export interface DamageValue {
  /** "2d6" (with a plain bonus, "2d6 + 3"), or a fixed amount. */
  dice: string | number;
  ability?: string;
  /** The type's id; empty with none. */
  type?: string;
  /** The type in words, in place of one of the ruleset's. */
  note?: string;
  adjust?: number;
  condition?: string;
}

export interface DamageFieldsProps {
  /** Accessible name of the roll, from which each field takes its own; none where the fields stand alone. */
  name?: string;
  value: DamageValue;
  onChange: (value: DamageValue) => void;
  allows: DamageAllows;
  layout: 'form' | 'row';
  /** The modifier the chosen ability gives, which an adjustment is measured from. */
  modifier?: number;
  /** Control paths of the dice and the type, for problem links. */
  paths?: { dice?: string; type?: string };
}

const TYPES = optionsOf('damageType');
const ABILITIES = optionsOf('ability');
const IN_WORDS = 'other';

export default function DamageFields({ name, value, onChange, allows, layout, modifier = 0, paths }: DamageFieldsProps) {
  const set = (patch: Partial<DamageValue>) => onChange({ ...value, ...patch });
  const fixed = typeof value.dice === 'number';
  const label = (part: string) => (name ? `${name} ${part.toLowerCase()}` : part);
  const field = (title: string, children: ComponentChildren) =>
    layout === 'row' ? (
      children
    ) : (
      <div class="slot-editor__field">
        <span class="page-field__label" aria-hidden="true">{title}</span>
        {children}
      </div>
    );
  return (
    <>
      {field(
        'Dice',
        <DiceField
          label={name ?? 'Dice'}
          {...(paths?.dice && { path: paths.dice })}
          value={value.dice}
          {...(allows.plain && { bonus: true })}
          {...(allows.fixed && { flat: true })}
          // A fixed amount rolls nothing and adds nothing.
          onChange={(dice) => set(typeof dice === 'number' ? { dice, ability: undefined, adjust: undefined } : { dice })}
        />,
      )}
      {!fixed && (allows.ability || allows.adjust) && field(
        'Ability',
        <span class="page-inline-group">
          {allows.adjust && <Adjusted label={label('modifier')} derived={modifier} adjust={value.adjust} onChange={(adjust) => set({ adjust })} />}
          {allows.ability && <ListPick label={label('Ability')} value={value.ability ?? ''} placeholder="no ability" options={ABILITIES} onChange={(ability) => set({ ability })} />}
        </span>,
      )}
      {field(
        'Type',
        <ListPick
          label={label('Type')}
          {...(paths?.type && { path: paths.type })}
          value={value.note !== undefined ? IN_WORDS : (value.type ?? '')}
          {...(allows.untyped ? { placeholder: 'no type' } : allows.words && { placeholder: 'type' })}
          options={allows.words ? [...TYPES, { value: IN_WORDS, label: 'other…' }] : TYPES}
          onChange={(type) => set(type === IN_WORDS ? { type: undefined, note: '' } : { type, note: undefined })}
        />,
      )}
      {allows.words && value.note !== undefined && <EditText label={label('type in words')} value={value.note} placeholder="of the type…" onChange={(note) => set({ note: note ?? '' })} />}
      {allows.condition && <EditText label={label('condition')} value={value.condition} placeholder="when it applies" onChange={(condition) => set({ condition })} />}
    </>
  );
}
