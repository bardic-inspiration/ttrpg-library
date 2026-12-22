// The small controls of the creature sheet and its cards (docs/site/create.md#the-creature-form), each reading and writing one stored
// value: a derived number typed over to adjust it, armor, a recharge, daily uses, a damage die, and the spells with their daily budgets.
import type { ComponentChildren } from 'preact';
import { useId, useState } from 'preact/hooks';
import type { Ability, Action, CreatureStats, RefOrText } from '#rulesets/dnd-5e-2024/types.ts';
import { signed } from '#rulesets/dnd-5e-2024/derive.ts';
import Menu from '#site/components/shared/Menu.tsx';
import Button from '#site/components/shared/Button.tsx';
import ChevronDownIcon from '#site/icons/ChevronDown.tsx';
import CloseIcon from '#site/icons/Close.tsx';
import Die from '#site/icons/Die.tsx';
import { ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import type { RefRecord } from '#site/components/create/page/RefPick.tsx';
import { RefRowItem } from '#site/components/create/page/RefRows.tsx';
import RefSearch from '#site/components/create/page/RefSearch.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import { ABILITY_OPTIONS, ARMOR, ARMOR_OPTIONS, DAMAGE_OPTIONS, DICE } from './creature-options.ts';

/** A labeled row of a card. */
export const Field = ({ label, children }: { label: string; children: ComponentChildren }) => (
  <div class="page-card-row">
    <span class="page-card-label">{label}</span>
    <div class="page-inline-row">{children}</div>
  </div>
);

/** An optional whole number: 0 is none, printed as a dash. */
export const Optional = ({ value, onChange, max = 99, step, ...rest }: { label: string; path?: string; value: number | undefined; max?: number; step?: number; onChange: (value: number | undefined) => void }) => (
  <Scrub {...rest} value={value ?? 0} min={0} max={max} {...(step && { step })} format={(n) => (n ? String(n) : '—')} onChange={(next) => onChange(next || undefined)} />
);

/** An optional distance in feet. */
export const Feet = ({ label, ...rest }: { label: string; value: number | undefined; path?: string; onChange: (value: number | undefined) => void }) => (
  <Field label={label}>
    <span>
      <Optional label={`${label} (ft)`} max={1000} step={5} {...rest} /> ft.
    </span>
  </Field>
);

export interface AdjustedProps {
  /** Accessible name, such as "Attack bonus". */
  label: string;
  path?: string;
  /** The number the ruleset derives. */
  derived: number;
  /** The deviation stored, if any. */
  adjust: number | undefined;
  onChange: (adjust: number | undefined) => void;
  format?: (total: number) => string;
}

/** A derived number, printed as it reads. Typing or dragging it to another stores the difference, which marks it. */
export function Adjusted({ label, path, derived, adjust = 0, onChange, format = signed }: AdjustedProps) {
  return (
    <span title={adjust ? `${format(derived)} by the rules, adjusted by ${signed(adjust)}` : `${format(derived)} by the rules`}>
      <Scrub
        label={label}
        {...(path && { path })}
        value={derived + adjust}
        min={derived - 20}
        max={derived + 20}
        format={format}
        class={adjust ? 'page-scrub--adjusted' : ''}
        onChange={(total) => onChange(total - derived || undefined)}
      />
    </span>
  );
}

const SHIELD = /(?:^|,\s*)shield$/i;
const KNOWN_ARMOR = new Set<string>(Object.values(ARMOR).flat());
const OTHER = 'other';

/** The Armor Class note as armor picked from a list, a Shield chip, and a box for anything the list lacks. */
export function ArmorPick({ note, onChange }: { note: string | undefined; onChange: (note: string | undefined) => void }) {
  const shield = SHIELD.test(note ?? '');
  const armor = (note ?? '').replace(SHIELD, '');
  const listed = armor === '' || KNOWN_ARMOR.has(armor.toLowerCase());
  const [writing, setWriting] = useState(false);
  const other = writing || !listed;
  const set = (nextArmor: string, nextShield: boolean) => onChange([nextArmor, nextShield && 'shield'].filter(Boolean).join(', ') || undefined);
  return (
    <>
      <ListPick
        label="Armor"
        path="ac.note"
        value={other ? OTHER : armor.toLowerCase()}
        placeholder="no armor"
        options={[...ARMOR_OPTIONS, { value: OTHER, label: 'other…' }]}
        onChange={(next) => {
          setWriting(next === OTHER);
          set(next === OTHER ? '' : next, shield);
        }}
      />
      {other && ' '}
      {other && <EditText label="Other armor" value={armor} placeholder="describe it" onChange={(text) => (setWriting(true), set(text ?? '', shield))} />}
      {' '}
      <ToggleChip label="Shield" value={shield} onChange={(on) => set(armor, on)} />
    </>
  );
}

const ROLL = /^([2-6])(?:-6)?$/;

/** A recharge: none, a d6 roll of the number set or higher, or a rest. */
export function RechargeField({ path, value, onChange }: { path: string; value: string | undefined; onChange: (value: string | undefined) => void }) {
  const low = Number(ROLL.exec(value ?? '')?.[1] ?? 0);
  const store = (n: number) => onChange(n === 6 ? '6' : `${n}-6`);
  return (
    <Field label="Recharge">
      <ListPick
        label="Recharge"
        path={path}
        value={low ? 'roll' : (value ?? '')}
        placeholder="none"
        options={[{ value: 'roll', label: 'on a d6 roll of' }, { value: 'short-or-long-rest', label: 'after a Short or Long Rest' }, { value: 'long-rest', label: 'after a Long Rest' }]}
        onChange={(next) => (next === 'roll' ? store(5) : onChange(next || undefined))}
      />
      {low > 0 && (
        <span>
          <Scrub label="Recharges on this roll or higher" value={low} min={2} max={6} onChange={store} />
          {low < 6 && '–6'}
        </span>
      )}
    </Field>
  );
}

const USES = /^([1-9]\d*)\/day(?:, or ([1-9]\d*)\/day in lair)?$/i;

/** Daily uses as numbers, with more in a lair. Uses written some other way stay text. */
export function UsesField({ path, value, onChange }: { path: string; value: string | undefined; onChange: (value: string | undefined) => void }) {
  const match = USES.exec(value ?? '');
  if (value !== undefined && !match) {
    return (
      <Field label="Uses">
        <EditText label="Uses" path={path} value={value} onChange={onChange} />
      </Field>
    );
  }
  const uses = Number(match?.[1] ?? 0);
  const lair = Number(match?.[2] ?? 0);
  const set = (n: number | undefined, inLair: number | undefined) => onChange(n ? `${n}/day${inLair ? `, or ${inLair}/day in lair` : ''}` : undefined);
  return (
    <Field label="Uses">
      <span>
        <Optional label="Uses per day" path={path} value={uses} onChange={(n) => set(n, lair)} />
        /day
      </span>
      {uses > 0 && (
        <span>
          <Optional label="Uses per day in lair" value={lair} onChange={(n) => set(uses, n)} />
          /day in lair
        </span>
      )}
    </Field>
  );
}

/** What damage is rolled with: one of the dice, drawn, or a fixed amount with no roll. */
export function DiePick({ label, value, onChange }: { label: string; value: string | undefined; onChange: (die: string | undefined) => void }) {
  const id = useId();
  const choice = (die: string | undefined, text: string, content: ComponentChildren) => ({ label: text, content, current: die === value, onSelect: () => onChange(die) });
  return (
    <Menu
      id={id}
      label={label}
      class="page-die-pick"
      buttonClass="page-die-pick__trigger"
      panelClass="page-die-pick__panel"
      trigger={
        <>
          <span class="visually-hidden">{label}: </span>
          {value === undefined ? 'fixed' : <Die die={value} label={value} />}
          <ChevronDownIcon />
        </>
      }
      items={[...DICE.map((die) => choice(die, die, <Die die={die} label={die} />)), choice(undefined, 'Fixed amount, no roll', 'Fixed')]}
    />
  );
}

type Damage = NonNullable<Action['damage']>[number];
const TYPE_NOTE = 'other';

/** One damage roll: how many of which die, the modifier and the ability it comes from, and its type. */
export function DamageRow({ name, damage, rider, mods, onChange, onRemove }: { name: string; damage: Damage; rider: boolean; mods: Record<Ability, number> | undefined; onChange: (damage: Damage) => void; onRemove: () => void }) {
  const [, count = '1', sides = '6'] = /^(\d+)(?:d(\d+))?$/.exec(damage.dice ?? '') ?? [];
  const die = damage.dice === undefined ? undefined : `d${sides}`;
  const set = (patch: Partial<Damage>) => onChange({ ...damage, ...patch });
  return (
    <div class="page-damage-row" role="group" aria-label={name}>
      <div class="page-inline-row">
      {rider && <span>plus</span>}
      <span class="page-inline-group">
        {die === undefined ? (
          <Scrub label={`${name} amount`} value={damage.amount ?? 1} min={1} max={999} onChange={(amount) => set({ amount })} />
        ) : (
          <Scrub label={`${name} dice`} value={Number(count)} min={1} max={99} onChange={(n) => set({ dice: `${n}${die}` })} />
        )}
        <DiePick
          label={`${name} die`}
          value={die}
          // A fixed amount rolls nothing and adds nothing, so it takes the place of the dice and their modifier.
          onChange={(next) => (next === undefined ? set({ dice: undefined, amount: damage.amount ?? 1, ability: undefined, bonus: undefined }) : set({ dice: `${count}${next}`, amount: undefined }))}
        />
      </span>
      {die !== undefined && (
        <span class="page-inline-group">
          <Adjusted label={`${name} modifier`} derived={(damage.ability && mods?.[damage.ability]) || 0} adjust={damage.bonus} onChange={(bonus) => set({ bonus })} />
          <ListPick label={`${name} ability`} value={damage.ability ?? ''} placeholder="no ability" options={ABILITY_OPTIONS} onChange={(ability) => set({ ability: (ability || undefined) as Ability | undefined })} />
        </span>
      )}
      <ListPick
        label={`${name} type`}
        value={damage.note !== undefined ? TYPE_NOTE : (damage.type ?? '')}
        placeholder="type"
        options={[...DAMAGE_OPTIONS, { value: TYPE_NOTE, label: 'other…' }]}
        onChange={(type) => set(type === TYPE_NOTE ? { type: undefined, note: '' } : { type: (type || undefined) as Damage['type'], note: undefined })}
      />
      {damage.note !== undefined && <EditText label={`${name} type in words`} value={damage.note} placeholder="of the type…" onChange={(note) => set({ note: note ?? '' })} />}
      {rider && <EditText label={`${name} condition`} value={damage.condition} placeholder="when it applies" onChange={(condition) => set({ condition })} />}
      </div>
      <Button variant="ghost" class="page-row-remove" label={`Remove ${name}`} onClick={onRemove}>
        <CloseIcon />
      </Button>
    </div>
  );
}

type Spellcasting = NonNullable<CreatureStats['spellcasting']>;
type SpellLists = Pick<Spellcasting, 'atWill' | 'perDay'>;

/** A spell and its budget: how many times a day it's cast, or 0 for at will. */
export interface SpellRow {
  spell: RefOrText;
  uses: number;
}

const daily = (lists: SpellLists): [string, RefOrText[]][] =>
  Object.entries(lists.perDay ?? {}).flatMap(([uses, spells]) => (spells?.length ? [[uses, spells] as [string, RefOrText[]]] : [])).sort(([a], [b]) => Number(b) - Number(a));

/** The stored lists as one, in the order the stat block prints them. */
export const spellRows = (lists: SpellLists): SpellRow[] => [
  ...(lists.atWill ?? []).map((spell) => ({ spell, uses: 0 })),
  ...daily(lists).flatMap(([uses, spells]) => spells.map((spell) => ({ spell, uses: Number(uses) }))),
];

/** The rows as the lists that are stored: one at will, and one per daily count. */
export function spellLists(rows: readonly SpellRow[]): SpellLists {
  const atWill = rows.filter((row) => row.uses === 0).map((row) => row.spell);
  const perDay: Record<string, RefOrText[]> = {};
  for (const { spell, uses } of rows) if (uses > 0) (perDay[uses] ??= []).push(spell);
  return { atWill: atWill.length ? atWill : undefined, perDay: Object.keys(perDay).length ? perDay : undefined };
}

const sameLists = (a: SpellLists, b: SpellLists) => JSON.stringify([a.atWill ?? [], daily(a)]) === JSON.stringify([b.atWill ?? [], daily(b)]);

/** Every spell in one list, each with its budget. A row keeps its place while its budget changes, though the stat block regroups. */
export function SpellRows({ value, records, onChange }: { value: SpellLists; records: readonly RefRecord[]; onChange: (lists: SpellLists) => void }) {
  const [kept, setKept] = useState(() => spellRows(value));
  const rows = sameLists(spellLists(kept), value) ? kept : spellRows(value);
  const set = (next: SpellRow[]) => {
    setKept(next);
    onChange(spellLists(next));
  };
  // A list is usually entered a budget at a time, so the next spell takes the last one's.
  const add = (spell: RefOrText) => set([...rows, { spell, uses: rows.at(-1)?.uses ?? 0 }]);
  return (
    <div class="page-ref-rows page-ref-rows--items" role="group" aria-label="Spells" data-control-path="spellcasting.spells">
      {rows.map(({ spell, uses }, i) => {
        const name = `Spell ${i + 1}`;
        return (
          <RefRowItem
            key={i}
            name={name}
            item={spell}
            onChange={(next) => set(rows.map((row, at) => (at === i ? { ...row, spell: next as RefOrText } : row)))}
            onRemove={() => set(rows.filter((_, at) => at !== i))}
          >
            <Scrub label={`${name} uses per day, 0 for at will`} value={uses} min={0} max={99} format={(n) => (n ? `${n}/day` : 'at will')} onChange={(n) => set(rows.map((row, at) => (at === i ? { ...row, uses: n } : row)))} />
          </RefRowItem>
        );
      })}
      <RefSearch label="Add a spell from the library" records={records} onRef={(ref) => add({ ref })} onText={add} />
    </div>
  );
}
