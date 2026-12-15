// The item form's fields (docs/site/create.md#the-item-form): one section per rail entry, each property of the item
// schema a control. The draft's stats are edited in place, so what the form shows is what is written.
import Suggest from '#site/components/create/Suggest.tsx';
import type { ComponentChildren } from 'preact';
import type { Ability, BaseItem, ItemModifier, ItemSpell, ItemStats, ModifierWeapon, ModifierWhile, Ref } from '#rulesets/dnd-5e-2024/types.ts';
import { OptionalNumber, RefField, SelectField, TextField, cap, type LibraryRecord, type RefValue } from '#site/components/create/fields.tsx';
import { StatBlockList } from '#site/components/create/StatBlockEditor.tsx';
import { Checkbox, Toggle } from '#site/components/shared/Controls.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import { lockItem } from '#site/components/create/LockToggle.tsx';
import RepeatList from '#site/components/shared/RepeatList.tsx';
import type { FormProps } from './types.ts';

const CATEGORIES = ['armor', 'potion', 'ring', 'rod', 'scroll', 'staff', 'wand', 'weapon', 'wondrous-item'] as const;
const RARITIES = ['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact'] as const;
const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const KINDS = ['ac-bonus', 'save-bonus', 'check-bonus', 'ability-set', 'attack-bonus', 'damage-bonus'] as const;
const WEAPONS: readonly ModifierWeapon[] = ['ranged', 'melee', 'one-handed-melee', 'monk'];
const WHILES: readonly ModifierWhile[] = ['unarmored', 'armored', 'no-heavy-armor', 'no-shield'];
const KIND_LABELS: Record<(typeof KINDS)[number], string> = {
  'ac-bonus': 'Armor Class bonus',
  'save-bonus': 'Saving throw bonus',
  'check-bonus': 'Ability check bonus',
  'ability-set': 'Sets an ability score',
  'attack-bonus': 'Attack roll bonus',
  'damage-bonus': 'Damage roll bonus',
};
const BASE_MODES = ['oneOf', 'any'] as const;

type Modifier = ItemModifier & { ability?: Ability; weapon?: ModifierWeapon; while?: ModifierWhile[]; value?: number; byVariant?: Record<string, number> };
type Mode = (typeof BASE_MODES)[number];

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const refValue = (ref: Ref): RefValue => ({ ref: ref.ref, ...(ref.note && { note: ref.note }) });

function Section({ id, title, children }: { id: string; title: string; children: ComponentChildren }) {
  return (
    <section class="create-section" id={`create-${id}`}>
      <h2 class="create-section__title">{title}</h2>
      <div class="create-fields">{children}</div>
    </section>
  );
}

/** A list of equipment refs, each picked from the library by name. */
function EquipmentRefs({ id, label, refs, library, onChange }: { id: string; label: string; refs: Ref[]; library: LibraryRecord[]; onChange: (refs: Ref[] | undefined) => void }) {
  return (
    <RepeatList<Ref>
      label={label}
      noun="equipment"
      items={refs}
      create={() => ({ ref: library.find((r) => r.type === 'equipment') ? `equipment/${library.find((r) => r.type === 'equipment')!.id}` : 'equipment/' })}
      onChange={(next) => onChange(next.length ? next : undefined)}
      summary={(ref) => library.find((r) => `${r.type}/${r.id}` === ref.ref)?.name ?? ref.ref}
      render={(ref, i) => (
        <RefField
          id={`${id}-${i}`}
          label="Equipment"
          value={refValue(ref)}
          types={['equipment']}
          library={library}
          onChange={(next) => onChange(refs.map((r, at) => (at === i ? { ...(typeof next === 'string' ? ref : next) } : r)))}
        />
      )}
    />
  );
}

function BaseItemFields({ base, library, onChange }: { base: BaseItem | undefined; library: LibraryRecord[]; onChange: (base: BaseItem | undefined) => void }) {
  const mode: Mode | undefined = base ? (base.oneOf ? 'oneOf' : 'any') : undefined;
  const list = (base?.oneOf ?? base?.any ?? []) as Ref[];
  const setList = (refs: Ref[] | undefined) => {
    if (!mode) return;
    if (!refs) return onChange(undefined);
    onChange(mode === 'oneOf' ? { oneOf: refs } : { any: refs, ...(base?.except && { except: base.except }) });
  };
  return (
    <>
      <div class="create-optional">
        <Checkbox id="create-base-on" checked={base !== undefined} onChange={(on) => onChange(on ? { oneOf: [] } : undefined)}>
          Built on equipment
        </Checkbox>
      </div>
      {base && (
        <>
          <SelectField
            label="Base items are"
            value={mode}
            options={BASE_MODES}
            format={(m) => (m === 'oneOf' ? 'A list of items' : 'Any of some groups or items')}
            onChange={(next) => next && onChange(next === 'oneOf' ? { oneOf: list } : { any: list })}
          />
          <EquipmentRefs id="create-base" label={mode === 'oneOf' ? 'Items' : 'Groups or items'} refs={list} library={library} onChange={(refs) => (refs ? setList(refs) : onChange({ ...base, [mode!]: [] } as BaseItem))} />
          {mode === 'any' && (
            <EquipmentRefs id="create-except" label="Except" refs={base.except ?? []} library={library} onChange={(except) => onChange({ any: list, ...(except && { except }) })} />
          )}
        </>
      )}
    </>
  );
}

/** An item spell's printed line. */
const spellLine = (spell: ItemSpell, library: LibraryRecord[]): string => {
  const value = spell.spell;
  const name = typeof value === 'string' ? value : (library.find((r) => `${r.type}/${r.id}` === value.ref)?.name ?? value.ref);
  const cost = spell.chargeCost === undefined ? '' : spell.maxChargeCost ? `, ${spell.chargeCost}–${spell.maxChargeCost} charges` : `, ${spell.chargeCost} ${spell.chargeCost === 1 ? 'charge' : 'charges'}`;
  return `${name || 'Unnamed spell'}${cost}`;
};

/** A modifier's printed line: what it adds, and for each variant. */
export const modifierLine = (modifier: Modifier): string => {
  const label = modifier.kind === 'ability-set' ? `${(modifier.ability ?? '').toUpperCase()} score` : KIND_LABELS[modifier.kind as (typeof KINDS)[number]];
  const amount = modifier.byVariant
    ? Object.entries(modifier.byVariant).map(([variant, value]) => `${variant}: ${modifier.kind === 'ability-set' ? value : signed(value)}`).join(', ')
    : modifier.value === undefined ? '' : modifier.kind === 'ability-set' ? String(modifier.value) : signed(modifier.value);
  return `${label}${amount ? `, ${amount}` : ''}`;
};

/** A modifier with its fields following its kind: only an ability-set has an ability, and only an attack or damage bonus has a weapon. */
function withKind(modifier: Modifier, kind: Modifier['kind']): Modifier {
  const has = (field: 'while' | 'weapon') => (field === 'weapon' ? kind === 'attack-bonus' || kind === 'damage-bonus' : kind !== 'ability-set');
  return {
    kind,
    ...(kind === 'ability-set' && { ability: modifier.ability ?? 'str' }),
    ...(modifier.byVariant ? { byVariant: modifier.byVariant } : { value: modifier.value ?? 1 }),
    ...(has('weapon') && modifier.weapon && { weapon: modifier.weapon }),
    ...(has('while') && modifier.while && { while: modifier.while }),
  } as Modifier;
}

function ModifierFields({ id, modifier, onChange }: { id: string; modifier: Modifier; onChange: (modifier: Modifier) => void }) {
  const set = (patch: Partial<Modifier>) => onChange({ ...modifier, ...patch } as Modifier);
  const byVariant = modifier.byVariant;
  const rows = Object.entries(byVariant ?? {});
  const setRows = (next: [string, number][]) => set({ byVariant: Object.fromEntries(next) });
  return (
    <>
      <SelectField label="Effect" value={modifier.kind} options={KINDS} format={(k) => KIND_LABELS[k]} onChange={(kind) => kind && onChange(withKind(modifier, kind))} />
      {modifier.kind === 'ability-set' && <SelectField label="Ability" value={modifier.ability} options={ABILITIES} format={(a) => a.toUpperCase()} onChange={(ability) => ability && set({ ability })} />}
      {(modifier.kind === 'attack-bonus' || modifier.kind === 'damage-bonus') && (
        <SelectField label="Applies to" value={modifier.weapon} options={WEAPONS} none="This weapon" onChange={(weapon) => set({ weapon })} />
      )}
      <Toggle checked={byVariant !== undefined} onChange={(on) => onChange({ ...modifier, value: on ? undefined : 1, byVariant: on ? { '+1': 1, '+2': 2 } : undefined } as Modifier)}>
        A value for each variant
      </Toggle>
      {byVariant === undefined ? (
        <NumberField id={`${id}-value`} label="Value" value={modifier.value ?? 1} min={modifier.kind === 'ability-set' ? 1 : -20} max={modifier.kind === 'ability-set' ? 30 : 20} onChange={(value) => set({ value })} />
      ) : (
        <RepeatList<[string, number]>
          label="Values by variant"
          noun="variant value"
          items={rows}
          create={() => [`+${rows.length + 1}`, rows.length + 1]}
          onChange={setRows}
          summary={([variant, value]) => `${variant || 'Unnamed'}: ${value}`}
          render={([variant, value], i) => (
            <>
              <TextField label="Variant" hint="As the item's rarity variants name it, such as +1" value={variant} onChange={(next) => setRows(rows.map((row, at) => (at === i ? [next ?? '', value] : row)))} />
              <NumberField id={`${id}-v${i}`} label="Value" value={value} min={-20} max={30} onChange={(next) => setRows(rows.map((row, at) => (at === i ? [variant, next] : row)))} />
            </>
          )}
        />
      )}
      {modifier.kind !== 'ability-set' && (
        <div class="create-field" role="group" aria-label="While">
          <span class="create-field__label">Only while</span>
          {WHILES.map((w) => (
            <Checkbox key={w} id={`${id}-while-${w}`} checked={modifier.while?.includes(w) ?? false} onChange={(on) => set({ while: WHILES.filter((x) => (x === w ? on : modifier.while?.includes(x))).length ? WHILES.filter((x) => (x === w ? on : modifier.while?.includes(x))) : undefined })}>
              {cap(w)}
            </Checkbox>
          ))}
        </div>
      )}
    </>
  );
}

export default function ItemForm({ draft, onChange, library = [] }: FormProps) {
  const stats = draft.stats as ItemStats;
  const update = (patch: Partial<ItemStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
  const { attunement } = stats;
  const variants = stats.rarityVariants ?? [];
  const spells = stats.spells ?? [];
  const setSpell = (i: number, patch: Partial<ItemSpell>) => update({ spells: spells.map((s, at) => (at === i ? { ...s, ...patch } : s)) });
  const charges = stats.charges;
  const maxIsDice = typeof charges?.max === 'string';

  return (
    <>
      <Section id="basics" title="Basics">
        <TextField label="Name" isName maxLength={80} value={draft.name} onChange={(name) => onChange({ ...draft, name: name ?? '' })} />
        <TextField label="Summary" maxLength={160} value={draft.summary} onChange={(summary) => onChange({ ...draft, summary: summary ?? '' })} />
        <SelectField label="Category" value={stats.category as (typeof CATEGORIES)[number]} options={CATEGORIES} onChange={(category) => category && update({ category })} />
        <BaseItemFields base={stats.baseItem} library={library} onChange={(baseItem) => update({ baseItem })} />
        <Toggle checked={stats.cursed === true} onChange={(on) => update({ cursed: on ? true : undefined })}>Cursed</Toggle>
      </Section>

      <Section id="rarity" title="Rarity and attunement">
        <SelectField label="Rarity" value={stats.rarity as (typeof RARITIES)[number] | 'varies'} options={[...RARITIES, 'varies'] as const} onChange={(rarity) => rarity && update({ rarity, ...(rarity === 'varies' && !variants.length && { rarityVariants: [{ rarity: 'uncommon', variant: '+1' }, { rarity: 'rare', variant: '+2' }] }) })} />
        <Suggest field="rarity" />
        {stats.rarity === 'varies' && (
          <RepeatList<{ rarity: string; variant: string }>
            label="Rarity variants"
            noun="variant"
            items={variants}
            create={() => ({ rarity: 'rare', variant: '' })}
            onChange={(rarityVariants) => update({ rarityVariants: rarityVariants.length ? rarityVariants : undefined })}
            summary={(v) => `${cap(v.rarity)}${v.variant ? ` (${v.variant})` : ''}`}
            render={(v, i) => (
              <>
                <SelectField label="Rarity" value={v.rarity as (typeof RARITIES)[number]} options={RARITIES} onChange={(rarity) => rarity && update({ rarityVariants: variants.map((x, at) => (at === i ? { ...x, rarity } : x)) })} />
                <TextField label="Variant" hint="Printed in parentheses, such as +1" value={v.variant} onChange={(variant) => update({ rarityVariants: variants.map((x, at) => (at === i ? { ...x, variant: variant ?? '' } : x)) })} />
              </>
            )}
          />
        )}
        <Toggle checked={attunement.required} onChange={(required) => update({ attunement: { required, ...(required && attunement.requirement && { requirement: attunement.requirement }) } })}>Requires attunement</Toggle>
        {attunement.required && <TextField label="Who may attune" hint="Such as by a spellcaster" value={attunement.requirement} onChange={(requirement) => update({ attunement: { required: true, requirement } })} />}
      </Section>

      <Section id="charges" title="Charges">
        <div class="create-optional">
          <Checkbox id="create-charges-on" checked={charges !== undefined} onChange={(on) => update({ charges: on ? { max: 3 } : undefined })}>
            Has charges
          </Checkbox>
        </div>
        {charges && (
          <>
            <Toggle checked={maxIsDice} onChange={(dice) => update({ charges: { ...charges, max: dice ? '1d4' : 3 } })}>A rolled count</Toggle>
            {maxIsDice ? (
              <TextField label="Charges" hint="Such as 1d6 + 1" value={charges.max as string} onChange={(max) => update({ charges: { ...charges, max: max ?? '' } })} />
            ) : (
              <NumberField id="create-charges" label="Charges" value={charges.max as number} min={1} max={999} onChange={(max) => update({ charges: { ...charges, max } })} />
            )}
            <TextField label="Recharge" hint="Such as regains 1d6 + 1 daily at dawn" value={charges.recharge} onChange={(recharge) => update({ charges: { ...charges, recharge } })} />
            <TextField label="When the last charge is spent" rows={2} value={charges.depletion} onChange={(depletion) => update({ charges: { ...charges, depletion } })} />
          </>
        )}
      </Section>

      <Section id="spells" title="Spells">
        <RepeatList<ItemSpell>
          label="Spells"
          field="spells"
          lock={lockItem('spells', 'spell')}
          noun="spell"
          items={spells}
          create={() => ({ spell: '' })}
          onChange={(next) => update({ spells: next.length ? next : undefined })}
          summary={(spell) => spellLine(spell, library)}
          render={(spell, i) => (
            <>
              <RefField id={`create-spell-${i}`} label="Spell" value={spell.spell} types={['spell']} library={library} text onChange={(value) => setSpell(i, { spell: value as ItemSpell['spell'] })} />
              <OptionalNumber id={`create-spell-${i}-cost`} label="Charges per casting" value={spell.chargeCost} min={1} max={99} start={1} onChange={(chargeCost) => setSpell(i, { chargeCost, ...(chargeCost === undefined && { maxChargeCost: undefined }) })} />
              {spell.chargeCost !== undefined && <OptionalNumber id={`create-spell-${i}-max`} label="Most charges for a variable cost" value={spell.maxChargeCost} min={2} max={99} start={spell.chargeCost + 1} onChange={(maxChargeCost) => setSpell(i, { maxChargeCost })} />}
              <OptionalNumber id={`create-spell-${i}-dc`} label="Save DC" value={spell.saveDc} min={1} max={30} start={13} onChange={(saveDc) => setSpell(i, { saveDc })} />
              <OptionalNumber id={`create-spell-${i}-attack`} label="Spell attack bonus" value={spell.attackBonus} min={-20} max={30} start={5} onChange={(attackBonus) => setSpell(i, { attackBonus })} />
            </>
          )}
        />
      </Section>

      <Section id="effect" title="Effect">
        <TextField label="Effect" rows={10} value={stats.effect} onChange={(effect) => update({ effect: effect ?? '' })} />
      </Section>

      <Section id="modifiers" title="Modifiers">
        <RepeatList<Modifier>
          label="Modifiers"
          field="modifiers"
          lock={lockItem('modifiers', 'modifier')}
          noun="modifier"
          items={(stats.modifiers ?? []) as Modifier[]}
          create={() => ({ kind: 'attack-bonus', value: 1 }) as Modifier}
          onChange={(next) => update({ modifiers: next.length ? next : undefined })}
          summary={modifierLine}
          render={(modifier, i) => (
            <ModifierFields id={`create-modifier-${i}`} modifier={modifier} onChange={(next) => update({ modifiers: ((stats.modifiers ?? []) as Modifier[]).map((m, at) => (at === i ? next : m)) })} />
          )}
        />
      </Section>

      <Section id="statBlocks" title="Stat blocks">
        <StatBlockList id="create-stat-block" blocks={stats.statBlocks} onChange={(statBlocks) => update({ statBlocks })} />
      </Section>

      <Section id="description" title="Description">
        <TextField label="Description" lore rows={5} value={draft.description} onChange={(description) => onChange({ ...draft, description })} />
      </Section>
    </>
  );
}
