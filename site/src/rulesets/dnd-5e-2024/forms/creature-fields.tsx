// The small controls of the creature sheet and its cards (docs/site/create.md#the-creature-form), each reading and writing one stored
// value: a derived number typed over to adjust it, armor, a recharge, daily uses, and the spells with their daily budgets.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { CreatureStats, RefOrText } from '#rulesets/dnd-5e-2024/types.ts';
import { ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import type { RefRecord } from '#site/components/create/page/RefPick.tsx';
import RefList from '#site/components/create/page/RefList.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import { refName } from '#site/lib/create/ref-name.ts';
import { ARMOR, ARMOR_OPTIONS } from './creature-options.ts';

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

const SHIELD = /(?:^|,\s*)shield$/i;
const KNOWN_ARMOR = new Set<string>(Object.values(ARMOR).flat());
const OTHER = 'other';

/** The Armor Class note as armor picked from a list, a Shield chip, and a box for anything the list lacks. */
/** The AC's armor and shield. `worn` names the one just picked, when it is from the list. */
export function ArmorPick({ note, onChange }: { note: string | undefined; onChange: (note: string | undefined, worn?: string) => void }) {
  const shield = SHIELD.test(note ?? '');
  const armor = (note ?? '').replace(SHIELD, '');
  const listed = armor === '' || KNOWN_ARMOR.has(armor.toLowerCase());
  const [writing, setWriting] = useState(false);
  const other = writing || !listed;
  const set = (nextArmor: string, nextShield: boolean, worn?: string) => onChange([nextArmor, nextShield && 'shield'].filter(Boolean).join(', ') || undefined, worn);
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
          const picked = next === OTHER ? '' : next;
          set(picked, shield, picked);
        }}
      />
      {other && ' '}
      {other && <EditText label="Other armor" value={armor} placeholder="describe it" onChange={(text) => (setWriting(true), set(text ?? '', shield))} />}
      {' '}
      <ToggleChip label="Shield" value={shield} onChange={(on) => set(armor, on, on ? 'shield' : undefined)} />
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
  return (
    <RefList<SpellRow>
      label="Spells"
      row="Spell"
      path="spellcasting.spells"
      add="Add a spell from the library"
      rows={rows}
      read={(row) => row.spell}
      write={(row, spell) => ({ ...row, spell: spell as RefOrText })}
      // A list is usually entered a budget at a time, so the next spell takes the last one's.
      make={(spell) => ({ spell: spell as RefOrText, uses: rows.at(-1)?.uses ?? 0 })}
      onChange={(next) => {
        setKept(next);
        onChange(spellLists(next));
      }}
      records={records}
      noted
      text={{}}
      extra={(row, name, set) => (
        <Scrub label={`${name} uses per day, 0 for at will`} value={row.uses} min={0} max={99} format={(n) => (n ? `${n}/day` : 'at will')} onChange={(n) => set({ ...row, uses: n })} />
      )}
    />
  );
}

type ConditionRef = NonNullable<NonNullable<CreatureStats['immunities']>['conditions']>[number];

/** The condition immunities as a chip each, in the order they print, and a note for one that's qualified ("with Mind Blank"). */
export function ConditionChips({ value = [], records, onChange }: { value: ConditionRef[] | undefined; records: readonly RefRecord[]; onChange: (conditions: ConditionRef[] | undefined) => void }) {
  /** The one a note was asked for, whose box stays while it's empty. */
  const [asked, setAsked] = useState<string>();
  const listed = records.map((record) => ({ ref: `${record.type}/${record.id}`, name: record.name })).sort((a, b) => a.name.localeCompare(b.name));
  const nameOf = (ref: string) => listed.find((condition) => condition.ref === ref)?.name ?? refName(ref);
  // One the library no longer holds stays a chip, so it can be taken off.
  const all = [...listed, ...value.filter(({ ref }) => !listed.some((each) => each.ref === ref)).map(({ ref }) => ({ ref, name: nameOf(ref) }))];
  const store = (next: ConditionRef[]) => onChange(next.length ? next : undefined);
  const toggle = (ref: string, on: boolean) => {
    if (!on) return store(value.filter((each) => each.ref !== ref));
    const after = value.findIndex((each) => nameOf(each.ref).localeCompare(nameOf(ref)) > 0);
    store(value.toSpliced(after < 0 ? value.length : after, 0, { ref }));
  };
  const noted = value.filter((each) => each.note !== undefined || each.ref === asked);
  const bare = value.filter((each) => !noted.includes(each));
  return (
    <>
      <div class="page-chip-group" role="group" aria-label="Condition immunities" data-control-path="immunities.conditions">
        {all.map(({ ref, name }) => (
          <ToggleChip key={ref} label={name} value={value.some((each) => each.ref === ref)} onChange={(on) => toggle(ref, on)} />
        ))}
      </div>
      {noted.map((each) => (
        <Field key={each.ref} label={`${nameOf(each.ref)} note`}>
          <EditText
            label={`${nameOf(each.ref)} note`}
            value={each.note}
            placeholder="such as with Mind Blank"
            onChange={(note) => {
              setAsked(each.ref);
              store(value.map((other) => (other === each ? { ref: each.ref, ...(note && { note }) } : other)));
            }}
          />
        </Field>
      ))}
      {bare.length > 0 && <ListPick label="Add a note to a condition" value="" placeholder="+ note" options={bare.map(({ ref }) => ({ value: ref, label: nameOf(ref) }))} onChange={setAsked} />}
    </>
  );
}
