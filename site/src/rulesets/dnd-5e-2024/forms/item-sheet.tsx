// The item create form's sheet and margin panels (docs/site/create.md#the-item-form).
import { useContext, useState } from 'preact/hooks';
import { capitalize } from '#lib/wording/grammar.ts';
import { toPlain } from '#lib/wording/phrase.ts';
import type { Ability, BaseItem, ItemSpell, ItemStats, ModifierWeapon, ModifierWhile, Ref } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import { move } from '#site/lib/move.ts';
import Suggest from '#site/components/create/Suggest.tsx';
import { ChipSet, ToggleChip } from '#site/components/create/page/Chips.tsx';
import DiceField from '#site/components/create/page/DiceField.tsx';
import { DICE } from '#site/components/create/page/DiePick.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine, { RemoveFromCard } from '#site/components/create/page/EditableLine.tsx';
import { Field, Fields, MoveButtons, Optional, Row } from '#site/components/create/page/Field.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import { PageFormContext } from '#site/components/create/page/context.ts';
import ListPick from '#site/components/create/page/ListPick.tsx';
import RangeField from '#site/components/create/page/RangeField.tsx';
import type { RefRecord as LibraryRecord } from '#site/components/create/page/RefPick.tsx';
import RefList from '#site/components/create/page/RefList.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import useKept from '#site/components/create/page/useKept.ts';
import SuggestText from '#site/components/create/page/SuggestText.tsx';
import StatBlockView from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { EditorEnvContext } from '#site/components/create/editor-env.ts';
import { baseItemPhrase, chargesLine, spellText, type BaseLookup } from '#site/rulesets/dnd-5e-2024/lib/item.ts';
import type { ModifierDraft, VariantValue } from './item.ts';
import type { PageProps } from './types.ts';
import { WEAPON_WORDS, WHILE_WORDS } from '#site/components/create/page/rules-fields.ts';
import { optionsOf, valuesOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { scrollNumbers, signed } from '#rulesets/dnd-5e-2024/derive.ts';
import { SuggestContext } from '#site/components/create/suggest-env.ts';
import { refName } from '#site/lib/create/ref-name.ts';

const CATEGORIES = optionsOf('itemCategory');

const RARITIES = optionsOf('rarity').filter((r) => r.value !== 'varies');

const RARITY_OPTIONS = [...RARITIES, { value: 'varies', label: 'Rarity Varies' }] as const;
const RARITY_LABEL = new Map<string, string>(RARITY_OPTIONS.map((r) => [r.value, r.label]));
/** A vocabulary value as words: `no-heavy-armor` reads "No heavy armor". */
const words = (value: string): string => capitalize(value.replace(/-/g, ' '));
export const rarityLabel = (rarity: string): string => RARITY_LABEL.get(rarity) ?? words(rarity);

const ABILITIES = valuesOf<Ability>('ability');
const WEAPONS = Object.keys(WEAPON_WORDS) as ModifierWeapon[];
const WHILES = Object.keys(WHILE_WORDS) as ModifierWhile[];
/** A modifier's kinds in the item's words and order. */
const KIND_LABELS = {
  'ac-bonus': 'Armor Class bonus',
  'save-bonus': 'Saving throw bonus',
  'check-bonus': 'Ability check bonus',
  'ability-set': 'Sets an ability score',
  'attack-bonus': 'Attack roll bonus',
  'damage-bonus': 'Damage roll bonus',
} as const;
const KINDS = Object.keys(KIND_LABELS) as (keyof typeof KIND_LABELS)[];
const BASE_MODES = ['oneOf', 'any'] as const;

type Modifier = ModifierDraft & { ability?: Ability; weapon?: ModifierWeapon; while?: ModifierWhile[]; value?: number };
type Mode = (typeof BASE_MODES)[number];
type Variant = { rarity: string; variant: string };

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
    // Variants moved, not renamed: their values go with them.
    if (next.length === prev.length && next.every((v) => prev.includes(v))) {
      const places = at.filter((row) => row >= 0).sort((a, b) => a - b);
      const ordered = next.map((v) => variantValues[at[prev.indexOf(v)]!]).filter((row) => row !== undefined);
      return { ...rest, variantValues: variantValues.map((row, i) => (places.includes(i) ? ordered[places.indexOf(i)]! : row)) };
    }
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
        <RefList<Ref>
          path="baseItem.list"
          label={mode === 'oneOf' ? 'Item' : 'Group or item'}
          add={mode === 'oneOf' ? 'Item' : 'Group or item'}
          rows={list}
          records={equipment}
          onChange={(refs) => setList(refs.length ? refs : undefined)}
          noted
        />
      </Field>
      {mode === 'any' && (
        <Field label="Except" stacked>
          <RefList<Ref>
            path="baseItem.except"
            label="Except"
            add="Exception"
            rows={base?.except ?? []}
            records={equipment}
            onChange={(except) => onChange({ any: list, ...(except.length && { except }) })}
            noted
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

/** How charges come back: when first, then dice (or a number, or all of them), or the author's own words. */
function ChargesRecharge({ value, onChange }: { value: string; onChange: (value: string) => void }) {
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
        {time}
        <EditText label="Recharge" wrap path="charges.recharge" value={value} placeholder="1d6 + 1 daily at dawn" onChange={(next) => onChange(next ?? '')} />
      </>
    );
  }
  const [, amount, when] = read;
  return (
    <>
      {time}
      {amount !== 'all' && <DiceField label="Recharge" path="charges.recharge" value={amount!} dice={CHARGE_DICE} flat bonus onChange={(next) => onChange(`${next} ${when}`)} />}
      <ToggleChip label="All" value={amount === 'all'} onChange={(all) => onChange(`${all ? 'all' : '1d6 + 1'} ${when}`)} />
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
          <ChipSet
            label="Only while"
            path={`${path}.while`}
            options={WHILES.map((value) => ({ value, label: words(value) }))}
            value={modifier.while}
            onChange={(next) => set({ while: next.length ? (next as ModifierWhile[]) : undefined })}
          />
        </Field>
      )}
    </Fields>
  );
}

/** What a casting of one of an item's spells costs, and its numbers. */
function ItemSpellCasting({ index, spell, onChange }: { index: number; spell: ItemSpell; onChange: (patch: Partial<ItemSpell>) => void }) {
  const path = `spells.${index}`;
  const level = useContext(SuggestContext)?.spellLevel?.(typeof spell.spell === 'string' ? '' : spell.spell.ref);
  const usual = scrollNumbers(level ?? 0);
  // Each starts from the other when the casting already gives it, and otherwise from the spell's level.
  const saveDc = spell.attackBonus !== undefined ? spell.attackBonus + 8 : usual.saveDc;
  const attackBonus = spell.saveDc !== undefined ? spell.saveDc - 8 : usual.attackBonus;
  return (
    <div class="page-adds">
      <Optional label="Charges" present={spell.chargeCost !== undefined} onAdd={() => onChange({ chargeCost: 1 })} onRemove={() => onChange({ chargeCost: undefined, maxChargeCost: undefined })}>
        <span class="page-field__label" aria-hidden="true">Charges</span>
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
      <Optional label="Save DC" present={spell.saveDc !== undefined} onAdd={() => onChange({ saveDc })} onRemove={() => onChange({ saveDc: undefined })}>
        <span class="page-field__label" aria-hidden="true">Save DC</span>
        <Scrub label="Save DC" path={`${path}.saveDc`} value={spell.saveDc ?? saveDc} min={1} max={30} onChange={(saveDc) => onChange({ saveDc })} />
      </Optional>
      <Optional label="Attack bonus" present={spell.attackBonus !== undefined} onAdd={() => onChange({ attackBonus })} onRemove={() => onChange({ attackBonus: undefined })}>
        <span class="page-field__label" aria-hidden="true">Attack bonus</span>
        <Scrub label="Spell attack bonus" path={`${path}.attackBonus`} value={spell.attackBonus ?? attackBonus} min={-20} max={30} format={signed} onChange={(attackBonus) => onChange({ attackBonus })} />
      </Optional>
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

  const spellControls = spells.map((_, i) => `spells.${i}`);
  const spellRecords = library.filter((r) => r.type === 'spell');
  const names = new Map(library.map((r) => [`${r.type}/${r.id}`, r.name]));
  const spellNames = new Map(spells.flatMap(({ spell }) => (typeof spell === 'string' ? [] : [[spell.ref, refName(spell.ref, names)] as const])));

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
                empty={!stats.baseItem}
                label="Base item"
                editor={<BaseItemEditor base={stats.baseItem} library={library} onChange={(baseItem) => update({ baseItem })} />}
                actions={
                  stats.baseItem && (
                    <RemoveFromCard path="baseItem" onRemove={() => update({ baseItem: undefined })} />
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
                    {variants.length > 1 && <MoveButtons follow name={(at) => `variant ${at + 1}`} index={i} count={variants.length} onMove={(to) => setVariants(move(variants, i, to))} />}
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
                        <ChargesRecharge value={charges.recharge ?? ''} onChange={(recharge) => update({ charges: { ...charges, recharge } })} />
                      </Optional>
                    </Field>
                    <EditText label="When the last charge is spent" path="charges.depletion" prose="note" value={charges.depletion} onChange={(depletion) => update({ charges: { ...charges, depletion } })} />
                  </Fields>
                }
                actions={
                  <RemoveFromCard path="charges" onRemove={() => update({ charges: undefined })} />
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
                  <RefList<ItemSpell>
                    label="Spells"
                    row="Spell"
                    path="spells"
                    keys={{ link: 'spell', note: 'spell.note' }}
                    add="Add a spell from the library"
                    rows={spells}
                    read={(spell) => spell.spell}
                    write={(spell, item) => ({ ...spell, spell: item })}
                    make={(item) => ({ spell: item })}
                    onChange={(next) => update({ spells: next.length ? next : undefined })}
                    records={spellRecords}
                    autoFocus={spells.length === 0}
                    noted
                    text={{}}
                    below={(spell, _name, set) => <ItemSpellCasting index={spells.indexOf(spell)} spell={spell} onChange={(patch) => set({ ...spell, ...patch })} />}
                  />
                }
              >
                {spells.map((spell) => spellText(spell, spellNames) || 'Unnamed spell').join('; ') || <span class="page-placeholder">spells</span>}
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
          prose="rules"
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
            <RemoveFromCard path={`modifiers.${i}`} onRemove={() => setModifiers(modifiers.filter((_, at) => at !== i))} />
          }
        >
          {modifierLine(modifier)}
        </EditableLine>
      ))}
      <GhostAdd label="Modifier" onAdd={addModifier} openPath={`modifiers.${modifiers.length}`} />
    </div>
  );
}
