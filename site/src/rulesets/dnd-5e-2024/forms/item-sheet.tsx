// The item create form's sheet and margin panels (docs/site/create.md#the-item-form).
import { useContext, useState } from 'preact/hooks';
import { capitalize } from '#lib/wording/grammar.ts';
import { toPlain } from '#lib/wording/phrase.ts';
import type { Ability, BaseItem, ItemSpell, ItemStats, ModifierWeapon, ModifierWhile, Ref } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import Suggest from '#site/components/create/Suggest.tsx';
import { ToggleChip } from '#site/components/create/page/Chips.tsx';
import DiceField from '#site/components/create/page/DiceField.tsx';
import { DICE } from '#site/components/create/page/DiePick.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import { Field, Fields, Optional, Row } from '#site/components/create/page/Field.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import { PageFormContext } from '#site/components/create/page/context.ts';
import ListPick from '#site/components/create/page/ListPick.tsx';
import RangeField from '#site/components/create/page/RangeField.tsx';
import RefPick, { type RefRecord as LibraryRecord } from '#site/components/create/page/RefPick.tsx';
import RefSearch from '#site/components/create/page/RefSearch.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import useKept from '#site/components/create/page/useKept.ts';
import StatBlocksPanel from '#site/components/create/page/StatBlocksPanel.tsx';
import SuggestText from '#site/components/create/page/SuggestText.tsx';
import StatBlockView from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { EditorEnvContext } from '#site/components/create/editor-env.ts';
import { baseItemPhrase, chargesLine, type BaseLookup } from '#site/rulesets/dnd-5e-2024/lib/item.ts';
import type { ModifierDraft, VariantValue } from './item.ts';
import type { PageProps } from './types.ts';

const CATEGORIES = [
  { value: 'armor', label: 'Armor' },
  { value: 'potion', label: 'Potion' },
  { value: 'ring', label: 'Ring' },
  { value: 'rod', label: 'Rod' },
  { value: 'scroll', label: 'Scroll' },
  { value: 'staff', label: 'Staff' },
  { value: 'wand', label: 'Wand' },
  { value: 'weapon', label: 'Weapon' },
  { value: 'wondrous-item', label: 'Wondrous Item' },
] as const;

const RARITIES = [
  { value: 'common', label: 'Common' },
  { value: 'uncommon', label: 'Uncommon' },
  { value: 'rare', label: 'Rare' },
  { value: 'very-rare', label: 'Very Rare' },
  { value: 'legendary', label: 'Legendary' },
  { value: 'artifact', label: 'Artifact' },
] as const;

const RARITY_OPTIONS = [...RARITIES, { value: 'varies', label: 'Rarity Varies' }] as const;
const RARITY_LABEL = new Map<string, string>(RARITY_OPTIONS.map((r) => [r.value, r.label]));
/** A vocabulary value as words: `no-heavy-armor` reads "No heavy armor". */
const words = (value: string): string => capitalize(value.replace(/-/g, ' '));
export const rarityLabel = (rarity: string): string => RARITY_LABEL.get(rarity) ?? words(rarity);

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

type Modifier = ModifierDraft & { ability?: Ability; weapon?: ModifierWeapon; while?: ModifierWhile[]; value?: number };
type Mode = (typeof BASE_MODES)[number];
type Variant = { rarity: string; variant: string };

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** An item spell's printed line. */
export const itemSpellLine = (spell: ItemSpell, library: LibraryRecord[]): string => {
  const value = spell.spell;
  const name = typeof value === 'string' ? value : (library.find((r) => `${r.type}/${r.id}` === value.ref)?.name ?? value.ref);
  const cost = spell.chargeCost === undefined ? '' : spell.maxChargeCost ? `, ${spell.chargeCost}–${spell.maxChargeCost} charges` : `, ${spell.chargeCost} ${spell.chargeCost === 1 ? 'charge' : 'charges'}`;
  return `${name || 'Unnamed spell'}${cost}`;
};

/** A modifier's printed line: what it adds, and over its variants the least and most: "Attack roll bonus, +1 to +3 by variant". */
export const modifierLine = (modifier: Modifier): string => {
  const label = modifier.kind === 'ability-set' ? `${(modifier.ability ?? '').toUpperCase()} score` : KIND_LABELS[modifier.kind as (typeof KINDS)[number]];
  const say = (value: number) => (modifier.kind === 'ability-set' ? String(value) : signed(value));
  const values = modifier.variantValues?.map(([, value]) => value);
  if (values?.length) {
    const [least, most] = [Math.min(...values), Math.max(...values)];
    return `${label}, ${least === most ? say(least) : `${say(least)} to ${say(most)} by variant`}`;
  }
  return modifier.value === undefined ? label : `${label}, ${say(modifier.value)}`;
};

/** A modifier with its fields following its kind: only an ability-set has an ability, and only an attack or damage bonus has a weapon. */
function withKind(modifier: Modifier, kind: Modifier['kind']): Modifier {
  const has = (field: 'while' | 'weapon') => (field === 'weapon' ? kind === 'attack-bonus' || kind === 'damage-bonus' : kind !== 'ability-set');
  return {
    kind,
    ...(kind === 'ability-set' && { ability: modifier.ability ?? 'str' }),
    ...(modifier.variantValues ? { variantValues: modifier.variantValues } : { value: modifier.value ?? 1 }),
    ...(has('weapon') && modifier.weapon && { weapon: modifier.weapon }),
    ...(has('while') && modifier.while && { while: modifier.while }),
  } as Modifier;
}

/** The index of each variant's row in `rows`: the first row under its name that no earlier variant took, or -1. */
function rowsOf(variants: readonly Variant[], rows: readonly VariantValue[]): number[] {
  const taken = new Set<number>();
  return variants.map((v) => {
    const at = rows.findIndex(([name], i) => name === v.variant && !taken.has(i));
    if (at >= 0) taken.add(at);
    return at;
  });
}

/**
 * The modifiers after the variants change from `prev` to `next`: a renamed variant's value keeps its place under the new
 * name, a removed one's goes, and a new one starts at the last value. One value becomes one per variant at two, and back at one.
 */
function followVariants(modifiers: Modifier[] | undefined, prev: readonly Variant[], next: readonly Variant[]): Modifier[] | undefined {
  if (!modifiers?.length) return modifiers;
  return modifiers.map((modifier) => {
    const { variantValues, value, ...rest } = modifier;
    if (!variantValues) return next.length >= 2 ? { ...rest, variantValues: next.map((v): VariantValue => [v.variant, value ?? 1]) } : modifier;
    const at = rowsOf(prev, variantValues);
    if (next.length === prev.length) {
      const names = new Map(at.map((row, i) => [row, next[i]!.variant]));
      return { ...rest, variantValues: variantValues.map(([name, v], row): VariantValue => [names.get(row) ?? name, v]) };
    }
    if (next.length < prev.length) {
      const gone = new Set(at.filter((_, i) => !next.includes(prev[i]!)));
      const kept = variantValues.filter((_, row) => !gone.has(row));
      return next.length === 1 ? { ...rest, value: (kept[0] ?? variantValues[0])?.[1] ?? 1 } : { ...rest, variantValues: kept };
    }
    return { ...rest, variantValues: [...variantValues, ...next.slice(prev.length).map((v): VariantValue => [v.variant, variantValues.at(-1)?.[1] ?? 1])] };
  });
}

/** A list of equipment refs, each picked from the library by name, with its note. */
function EquipmentRefs({ path, label, add, refs, equipment, onChange }: { path: string; label: string; add: string; refs: Ref[]; equipment: LibraryRecord[]; onChange: (refs: Ref[] | undefined) => void }) {
  const set = (next: Ref[]) => onChange(next.length ? next : undefined);
  const at = (i: number, ref: Ref) => set(refs.map((r, j) => (j === i ? ref : r)));
  return (
    <div class="page-rows" role="group" aria-label={label} data-control-path={path}>
      {refs.map((ref, i) => (
        <Row key={i} remove={`Remove ${label.toLowerCase()} ${i + 1}`} onRemove={() => set(refs.filter((_, j) => j !== i))}>
          <RefPick label={`${label} ${i + 1}`} path={`${path}.${i}`} value={ref.ref} records={equipment} placeholder="Choose equipment…" onChange={(next) => at(i, { ...ref, ref: next })} />
          <EditText
            label={`${label} ${i + 1} note`}
            path={`${path}.${i}.note`}
            value={ref.note}
            placeholder="note"
            onChange={(note) => at(i, { ref: ref.ref, ...(note && { note }) })}
          />
        </Row>
      ))}
      <RefSearch label={add} records={equipment} onRef={(ref) => set([...refs, { ref }])} />
    </div>
  );
}

/** The base item as the item's type line words it ("Any Medium or Heavy Armor"). */
function baseItemSummary(base: BaseItem | undefined, lookup: BaseLookup): string {
  if (!base) return 'base item';
  const refs = base.oneOf ?? base.any;
  if (!refs.some((r) => r.ref)) return 'choose equipment';
  const chosen = (list: Ref[]) => list.filter((r) => r.ref);
  const except = base.except && chosen(base.except);
  return toPlain(baseItemPhrase(base.oneOf ? { oneOf: chosen(base.oneOf) } : { any: chosen(base.any), ...(except?.length && { except }) }, lookup));
}

function BaseItemEditor({ base, library, onChange }: { base: BaseItem | undefined; library: LibraryRecord[]; onChange: (base: BaseItem | undefined) => void }) {
  const mode: Mode = base?.any ? 'any' : 'oneOf';
  const list = (base?.oneOf ?? base?.any ?? []) as Ref[];
  const equipment = library.filter((r) => r.type === 'equipment');
  const setList = (refs: Ref[] | undefined) => {
    const next = refs ?? [];
    onChange(mode === 'oneOf' ? { oneOf: next } : { any: next, ...(base?.except && { except: base.except }) });
  };
  return (
    <Fields>
      <Field label="Made from">
        <ListPick
          label="Base items are"
          path="baseItem.mode"
          value={mode}
          options={BASE_MODES.map((m) => ({ value: m, label: m === 'oneOf' ? 'one of these items' : 'any of these groups or items' }))}
          onChange={(next) => onChange(next === 'oneOf' ? { oneOf: list } : { any: list })}
        />
      </Field>
      <Field label={mode === 'oneOf' ? 'Items' : 'Groups or items'} stacked>
        <EquipmentRefs path="baseItem.list" label={mode === 'oneOf' ? 'Item' : 'Group or item'} add={mode === 'oneOf' ? 'Item' : 'Group or item'} refs={list} equipment={equipment} onChange={setList} />
      </Field>
      {mode === 'any' && (
        <Field label="Except" stacked>
          <EquipmentRefs
            path="baseItem.except"
            label="Except"
            add="Exception"
            refs={base?.except ?? []}
            equipment={equipment}
            onChange={(except) => onChange({ any: list, ...(except && { except }) })}
          />
        </Field>
      )}
    </Fields>
  );
}

/** The recharge as amount and time, for the ones that read "1d6 + 1 daily at dawn"; undefined for one worded some other way. */
const RECHARGE = /^(all|\d+(?:d\d+(?: \+ \d+)?)?) (daily at (?:dawn|dusk))$/;
const RECHARGE_TIMES = ['daily at dawn', 'daily at dusk'];
const OTHER = 'other';

/** How charges come back: dice (or a number, or all of them) and when, or the author's own words. */
function RechargeField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const read = RECHARGE.exec(value);
  /** Whether the author asked for their own words, though these still read as dice and a time. */
  const [own, setOwn] = useState(false);
  const time = (
    <ListPick
      label="Recharge time"
      value={read && !own ? read[2]! : OTHER}
      options={[...RECHARGE_TIMES, { value: OTHER, label: 'in other words' }]}
      onChange={(next) => {
        setOwn(next === OTHER);
        if (next !== OTHER) onChange(`${read?.[1] ?? '1d6 + 1'} ${next}`);
      }}
    />
  );
  if (!read || own) {
    return (
      <>
        <EditText label="Recharge" wrap path="charges.recharge" value={value} placeholder="1d6 + 1 daily at dawn" onChange={(next) => onChange(next ?? '')} />
        {time}
      </>
    );
  }
  const [, amount, when] = read;
  return (
    <>
      {amount !== 'all' && <DiceField label="Recharge" path="charges.recharge" value={amount!} dice={CHARGE_DICE} flat bonus onChange={(next) => onChange(`${next} ${when}`)} />}
      <ToggleChip label="All" value={amount === 'all'} onChange={(all) => onChange(`${all ? 'all' : '1d6 + 1'} ${when}`)} />
      {time}
    </>
  );
}

/** The dice a count of charges may roll (`item.schema.json`). */
const CHARGE_DICE = ['d2', 'd3', ...DICE];

/** The usual wordings for who may attune, the library's classes among them. */
const attunementOptions = (library: readonly LibraryRecord[]): string[] => ['by a Spellcaster', ...library.filter((r) => r.type === 'class').map((r) => `by a ${r.name}`).sort()];

function ModifierEditor({ path, modifier, multiVariant, variants, onChange }: { path: string; modifier: Modifier; multiVariant: boolean; variants: Variant[]; onChange: (modifier: Modifier) => void }) {
  const set = (patch: Partial<Modifier>) => onChange({ ...modifier, ...patch } as Modifier);
  const rows: VariantValue[] = modifier.variantValues ?? variants.map((v) => [v.variant, modifier.value ?? 1]);
  const setRows = (next: VariantValue[]) => set({ variantValues: next, value: undefined });
  const setRow = (i: number, row: VariantValue) => setRows(rows.map((r, at) => (at === i ? row : r)));

  return (
    <Fields>
      <Field label="Effect">
        <ListPick
          label="Effect"
          path={`${path}.kind`}
          value={modifier.kind}
          options={KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }))}
          onChange={(kind) => onChange(withKind(modifier, kind as Modifier['kind']))}
        />
        {modifier.kind === 'ability-set' && (
          <ListPick
            label="Ability"
            path={`${path}.ability`}
            value={modifier.ability ?? 'str'}
            options={ABILITIES.map((a) => ({ value: a, label: a.toUpperCase() }))}
            onChange={(ability) => set({ ability: ability as Ability })}
          />
        )}
      </Field>
      {(modifier.kind === 'attack-bonus' || modifier.kind === 'damage-bonus') && (
        <Field label="Applies to">
          <ListPick
            label="Applies to"
            path={`${path}.weapon`}
            value={modifier.weapon ?? ''}
            placeholder="This weapon"
            options={WEAPONS.map((w) => ({ value: w, label: words(w) }))}
            onChange={(weapon) => set({ weapon: (weapon || undefined) as ModifierWeapon | undefined })}
          />
        </Field>
      )}
      {multiVariant ? (
        <Field label="Value by variant" stacked>
          <div class="page-rows" role="group" aria-label="Values by variant" data-control-path={`${path}.byVariant`}>
            {rows.map(([variant, value], i) => (
              <Row key={i} remove={`Remove variant value ${i + 1}`} onRemove={() => setRows(rows.filter((_, at) => at !== i))}>
                <EditText label={`Variant ${i + 1} name`} path={`${path}.byVariant.${i}`} value={variant} placeholder="+1" onChange={(next) => setRow(i, [next ?? '', value])} />
                <Scrub label={`Variant ${i + 1} value`} value={value} min={-20} max={30} format={(n) => (modifier.kind === 'ability-set' ? String(n) : signed(n))} onChange={(next) => setRow(i, [variant, next])} />
              </Row>
            ))}
            <GhostAdd label="Variant value" onAdd={() => setRows([...rows, [`+${rows.length + 1}`, rows.length + 1]])} />
          </div>
        </Field>
      ) : (
        <Field label="Value">
          <Scrub
            label="Value"
            path={`${path}.value`}
            value={modifier.value ?? modifier.variantValues?.[0]?.[1] ?? 1}
            min={modifier.kind === 'ability-set' ? 1 : -20}
            max={modifier.kind === 'ability-set' ? 30 : 20}
            format={(n) => (modifier.kind === 'ability-set' ? String(n) : signed(n))}
            onChange={(value) => onChange({ ...modifier, value, variantValues: undefined })}
          />
        </Field>
      )}
      {modifier.kind !== 'ability-set' && (
        <Field label="Only while">
          <div class="page-chip-group" role="group" aria-label="Only while" data-control-path={`${path}.while`}>
            {WHILES.map((w) => (
              <ToggleChip
                key={w}
                label={words(w)}
                value={modifier.while?.includes(w) ?? false}
                onChange={(on) => {
                  const next = WHILES.filter((x) => (x === w ? on : modifier.while?.includes(x)));
                  set({ while: next.length ? next : undefined });
                }}
              />
            ))}
          </div>
        </Field>
      )}
    </Fields>
  );
}

/** One of an item's spells in the Spells card: a library spell with its note, or one named in text, then what a casting costs and its numbers. */
function ItemSpellFields({ index, spell, spells, onChange, onRemove }: { index: number; spell: ItemSpell; spells: LibraryRecord[]; onChange: (patch: Partial<ItemSpell>) => void; onRemove: () => void }) {
  const path = `spells.${index}`;
  const value = spell.spell;
  const named = typeof value === 'string';
  return (
    <div class="page-row-block" role="group" aria-label={`Spell ${index + 1}`} data-control-path={path}>
      <Row remove={`Remove spell ${index + 1}`} onRemove={onRemove}>
        <RefPick
          label={`Spell ${index + 1}`}
          path={`${path}.spell`}
          value={named ? '' : value.ref}
          records={spells}
          placeholder="Choose a spell…"
          onChange={(ref) => onChange({ spell: named ? { ref } : { ...value, ref } })}
          onText={(name) => onChange({ spell: name })}
          {...(named && { text: value })}
        />
        {!named && (
          <EditText
            label={`Spell ${index + 1} note`}
            path={`${path}.spell.note`}
            value={value.note}
            placeholder="note"
            onChange={(note) => onChange({ spell: { ref: value.ref, ...(note && { note }) } })}
          />
        )}
      </Row>
      <div class="page-adds">
        <Optional label="Charges" present={spell.chargeCost !== undefined} onAdd={() => onChange({ chargeCost: 1 })} onRemove={() => onChange({ chargeCost: undefined, maxChargeCost: undefined })}>
          <span class="page-field__label">Charges</span>
          <RangeField
            label="Charges per casting"
            path={`${path}.chargeCost`}
            mostPath={`${path}.maxChargeCost`}
            least={spell.chargeCost ?? 1}
            most={spell.maxChargeCost}
            min={1}
            max={99}
            onChange={(chargeCost, maxChargeCost) => onChange({ chargeCost, maxChargeCost })}
          />
        </Optional>
        <Optional label="Save DC" present={spell.saveDc !== undefined} onAdd={() => onChange({ saveDc: 13 })} onRemove={() => onChange({ saveDc: undefined })}>
          <span class="page-field__label">Save DC</span>
          <Scrub label="Save DC" path={`${path}.saveDc`} value={spell.saveDc ?? 13} min={1} max={30} onChange={(saveDc) => onChange({ saveDc })} />
        </Optional>
        <Optional label="Attack bonus" present={spell.attackBonus !== undefined} onAdd={() => onChange({ attackBonus: 5 })} onRemove={() => onChange({ attackBonus: undefined })}>
          <span class="page-field__label">Attack bonus</span>
          <Scrub label="Spell attack bonus" path={`${path}.attackBonus`} value={spell.attackBonus ?? 5} min={-20} max={30} format={signed} onChange={(attackBonus) => onChange({ attackBonus })} />
        </Optional>
      </div>
    </div>
  );
}

export default function ItemSheet({ draft, onChange, library = [] }: PageProps) {
  const stats = draft.stats as ItemStats;
  const update = (patch: Partial<ItemStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
  const { attunement } = stats;
  const keptAttunement = useKept(attunement.required ? attunement : undefined);
  const { open } = useContext(PageFormContext);
  const rulesBase = useContext(EditorEnvContext)?.baseItem;
  const baseLookup: BaseLookup = (key) => {
    const found = rulesBase?.(key);
    const name = found?.name ?? library.find((r) => `${r.type}/${r.id}` === key)?.name;
    return name === undefined ? undefined : { group: false, ...found, name };
  };
  const variants = (stats.rarityVariants ?? []) as Variant[];
  const isVaries = stats.rarity === 'varies';
  const oneVariant = isVaries && variants.length === 1 ? variants[0] : undefined;
  const charges = stats.charges;
  const spells = stats.spells ?? [];
  const showBaseItem = stats.baseItem !== undefined || stats.category === 'weapon' || stats.category === 'armor';

  const setVariants = (next: Variant[]) => {
    const synced = followVariants(stats.modifiers as Modifier[] | undefined, variants, next);
    update({
      rarityVariants: next.length ? next : undefined,
      ...(synced && { modifiers: synced as ItemStats['modifiers'] }),
    });
  };

  const setSpell = (i: number, patch: Partial<ItemSpell>) => {
    update({ spells: spells.map((s, at) => (at === i ? { ...s, ...patch } : s)) });
  };

  const spellControls = spells.map((_, i) => `spells.${i}`);
  const spellRecords = library.filter((r) => r.type === 'spell');

  return (
    <StatBlockView name={`${draft.name || 'Item'} magic item`} type="item" rarity={stats.rarity}>
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText
            label="Name"
            path="name"
            value={draft.name}
            placeholder="Item name"
            onChange={(name) => onChange({ ...draft, name: name ?? '' })}
          />
        </h2>
        <div class="statblock-header__subtitle">
          <ListPick
            label="Category"
            path="category"
            value={stats.category}
            options={CATEGORIES}
            onChange={(category) => update({ category: category as ItemStats['category'] })}
          />
          {showBaseItem && (
            <>
              {' '}
              <EditableLine
                path="baseItem"
                inline
                label="Base item"
                editor={<BaseItemEditor base={stats.baseItem} library={library} onChange={(baseItem) => update({ baseItem })} />}
                actions={
                  stats.baseItem && (
                    <Button variant="ghost" onClick={() => update({ baseItem: undefined })}>
                      Remove
                    </Button>
                  )
                }
              >
                ({baseItemSummary(stats.baseItem, baseLookup)})
              </EditableLine>
            </>
          )}
          {', '}
          <ListPick
            label="Rarity"
            path="rarity"
            value={stats.rarity}
            options={RARITY_OPTIONS}
            onChange={(rarity) => {
              const nextRarity = rarity as ItemStats['rarity'];
              const nextVariants = nextRarity === 'varies' && !variants.length
                ? [{ rarity: 'uncommon', variant: '+1' }, { rarity: 'rare', variant: '+2' }]
                : variants;
              const synced = nextRarity === 'varies' ? followVariants(stats.modifiers as Modifier[] | undefined, variants, nextVariants) : undefined;
              update({
                rarity: nextRarity,
                ...(nextRarity === 'varies' && { rarityVariants: nextVariants }),
                ...(synced && { modifiers: synced as ItemStats['modifiers'] }),
              });
            }}
          />
          {oneVariant && (
            <span class="page-inline-note">{` (${rarityLabel(oneVariant.rarity)} when saved)`}</span>
          )}
          <Suggest field="rarity" only="chips" />
          {' '}
          <ToggleChip
            label="Requires attunement"
            path="attunement"
            value={attunement.required}
            onChange={(required) =>
              update({ attunement: required ? (keptAttunement ?? { required }) : { required } })
            }
          />
          {attunement.required && (
            <>
              {' '}
              <SuggestText
                label="Who may attune"
                path="attunement.requirement"
                value={attunement.requirement}
                options={attunementOptions(library)}
                placeholder="by whom…"
                onChange={(requirement) => update({ attunement: { required: true, requirement } })}
              />
            </>
          )}
          {' '}
          <ToggleChip
            label="Cursed"
            path="cursed"
            value={stats.cursed === true}
            onChange={(on) => update({ cursed: on ? true : undefined })}
          />
        </div>
      </header>

      <Facts>
        {isVaries && (
          <>
            <dt>By variant</dt>
            <dd data-control-path="rarityVariants">
              <div class="page-rows">
                {variants.map((v, i) => (
                  <Row key={i} remove={`Remove variant ${i + 1}`} onRemove={() => setVariants(variants.filter((_, at) => at !== i))}>
                    <EditText
                      label={`Variant ${i + 1} label`}
                      path={`rarityVariants.${i}.variant`}
                      value={v.variant}
                      placeholder="+1"
                      onChange={(variant) => setVariants(variants.map((x, at) => (at === i ? { ...x, variant: variant ?? '' } : x)))}
                    />
                    <ListPick
                      label={`Variant ${i + 1} rarity`}
                      path={`rarityVariants.${i}.rarity`}
                      value={v.rarity}
                      options={RARITIES}
                      onChange={(rarity) => setVariants(variants.map((x, at) => (at === i ? { ...x, rarity } : x)))}
                    />
                  </Row>
                ))}
                {oneVariant && (
                  <p class="page-inline-note">{`one variant: saved as ${rarityLabel(oneVariant.rarity)}`}</p>
                )}
                <GhostAdd label="Variant" onAdd={() => setVariants([...variants, { rarity: 'rare', variant: `+${variants.length + 1}` }])} />
              </div>
            </dd>
          </>
        )}

        <>
          <dt>Charges</dt>
          <dd>
            {charges ? (
              <EditableLine
                path="charges"
                label="Charges"
                editor={
                  <Fields>
                    <Field label="Charges">
                      <DiceField label="Charges" path="charges.max" value={charges.max} dice={CHARGE_DICE} flat bonus onChange={(max) => update({ charges: { ...charges, max } })} />
                    </Field>
                    <Field label="Regains">
                      <Optional
                        label="Recharge"
                        present={charges.recharge !== undefined}
                        onAdd={() => update({ charges: { ...charges, recharge: '1d6 + 1 daily at dawn' } })}
                        onRemove={() => update({ charges: { ...charges, recharge: undefined } })}
                      >
                        <RechargeField value={charges.recharge ?? ''} onChange={(recharge) => update({ charges: { ...charges, recharge } })} />
                      </Optional>
                    </Field>
                    <EditText label="When the last charge is spent" path="charges.depletion" prose value={charges.depletion} onChange={(depletion) => update({ charges: { ...charges, depletion } })} />
                  </Fields>
                }
                actions={
                  <Button variant="ghost" onClick={() => update({ charges: undefined })}>
                    Remove
                  </Button>
                }
              >
                {chargesLine(stats) ?? String(charges.max)}
              </EditableLine>
            ) : (
              <GhostAdd label="Charges" onAdd={() => update({ charges: { max: 3, recharge: '1d3 daily at dawn' } })} openPath="charges" />
            )}
            <Suggest field="rarity" only="percentile" />
          </dd>
        </>

        <>
          <dt>Spells</dt>
          <dd>
            {spells.length > 0 || open === 'spells' ? (
              <EditableLine
                path="spells"
                label="Spells"
                controls={spellControls}
                editor={
                  <div class="page-rows">
                    {spells.map((spell, i) => (
                      <ItemSpellFields
                        key={i}
                        index={i}
                        spell={spell}
                        spells={spellRecords}
                        onChange={(patch) => setSpell(i, patch)}
                        onRemove={() => {
                          const next = spells.filter((_, at) => at !== i);
                          update({ spells: next.length ? next : undefined });
                        }}
                      />
                    ))}
                    <RefSearch
                      autoFocus={spells.length === 0}
                      label="Add a spell from the library"
                      records={spellRecords}
                      onRef={(ref) => update({ spells: [...spells, { spell: { ref } }] })}
                      onText={(typed) => update({ spells: [...spells, { spell: typed }] })}
                    />
                  </div>
                }
              >
                {spells.map((spell) => itemSpellLine(spell, library)).join('; ') || <span class="page-placeholder">spells</span>}
              </EditableLine>
            ) : (
              <GhostAdd label="Spells" onAdd={() => {}} openPath="spells" path="spells" />
            )}
          </dd>
        </>
      </Facts>

      <div class="flow">
        <EditText
          label="Effect"
          path="effect"
          prose
          value={stats.effect}
          onChange={(effect) => update({ effect: effect ?? '' })}
        />
      </div>
    </StatBlockView>
  );
}

/** Margin: Rules data panel (item modifiers). */
export function ItemModifiersMargin({ draft, onChange, focus }: PageProps) {
  const stats = draft.stats as ItemStats;
  const variants = (stats.rarityVariants ?? []) as Variant[];
  // An item may give a value per variant it names only in its text, with no rarity of its own to list.
  const perVariant = (modifier: Modifier) => stats.rarity === 'varies' && (variants.length >= 2 || (variants.length === 0 && modifier.variantValues !== undefined));
  const multiVariant = stats.rarity === 'varies' && variants.length >= 2;
  const modifiers = (stats.modifiers ?? []) as Modifier[];

  const setModifiers = (next: Modifier[]) => {
    onChange({
      ...draft,
      stats: { ...stats, modifiers: next.length > 0 ? (next as ItemStats['modifiers']) : undefined },
    });
  };

  const addModifier = () => {
    const nextIndex = modifiers.length;
    const created: Modifier = multiVariant
      ? ({ kind: 'attack-bonus', variantValues: variants.map((v, i): VariantValue => [v.variant, i + 1]) } as Modifier)
      : ({ kind: 'attack-bonus', value: 1 } as Modifier);
    setModifiers([...modifiers, created]);
    focus(`modifiers.${nextIndex}`);
  };

  return (
    <div class="page-rows">
      {modifiers.map((modifier, i) => (
        <EditableLine
          key={i}
          path={`modifiers.${i}`}
          label={modifierLine(modifier)}
          editor={
            <ModifierEditor
              path={`modifiers.${i}`}
              modifier={modifier}
              multiVariant={perVariant(modifier)}
              variants={variants}
              onChange={(next) => setModifiers(modifiers.map((m, at) => (at === i ? next : m)))}
            />
          }
          actions={
            <Button variant="ghost" onClick={() => setModifiers(modifiers.filter((_, at) => at !== i))}>
              Remove
            </Button>
          }
        >
          {modifierLine(modifier)}
        </EditableLine>
      ))}
      <GhostAdd label="Modifier" onAdd={addModifier} openPath={`modifiers.${modifiers.length}`} />
    </div>
  );
}

/** Margin: Stat blocks panel (embedded creature stat blocks). */
export function ItemStatBlocksMargin({ draft, onChange }: PageProps) {
  const stats = draft.stats as ItemStats;
  return <StatBlocksPanel blocks={stats.statBlocks} onChange={(statBlocks) => onChange({ ...draft, stats: { ...stats, statBlocks } })} />;
}
