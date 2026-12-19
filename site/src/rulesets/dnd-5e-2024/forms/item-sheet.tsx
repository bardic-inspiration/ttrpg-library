// The item create form's sheet and margin panels (docs/site/create.md#the-item-form).
import type { Ability, BaseItem, ItemModifier, ItemSpell, ItemStats, ModifierWeapon, ModifierWhile, Ref, StatBlock } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import { Checkbox, Toggle } from '#site/components/shared/Controls.tsx';
import NumberField from '#site/components/shared/NumberField.tsx';
import RepeatList from '#site/components/shared/RepeatList.tsx';
import { OptionalNumber, RefField, SelectField, TextField, cap, type LibraryRecord, type RefValue } from '#site/components/create/fields.tsx';
import { StatBlockEditor } from '#site/components/create/StatBlockEditor.tsx';
import Suggest from '#site/components/create/Suggest.tsx';
import { ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import StatBlockView from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { chargesLine } from '#site/rulesets/dnd-5e-2024/lib/item.ts';
import { blankStatBlock } from './stat-block.ts';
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
export const rarityLabel = (rarity: string): string => RARITY_LABEL.get(rarity) ?? cap(rarity);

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
type Variant = { rarity: string; variant: string };

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const refValue = (ref: Ref): RefValue => ({ ref: ref.ref, ...(ref.note && { note: ref.note }) });

/** An item spell's printed line. */
export const itemSpellLine = (spell: ItemSpell, library: LibraryRecord[]): string => {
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

/** Adjust modifiers when variant count crosses between single-value and multi-variant. */
function syncModifiersForVariants(modifiers: ItemModifier[] | undefined, prevCount: number, nextVariants: Variant[]): ItemModifier[] | undefined {
  if (!modifiers?.length) return modifiers;
  const nextCount = nextVariants.length;
  if (prevCount >= 2 && nextCount === 1) {
    return modifiers.map((m) => {
      const mod = m as Modifier;
      if (!mod.byVariant) return m;
      const firstVal = Object.values(mod.byVariant)[0] ?? 1;
      const { byVariant: _, ...rest } = mod;
      return { ...rest, value: firstVal } as ItemModifier;
    });
  }
  if (prevCount < 2 && nextCount >= 2) {
    return modifiers.map((m) => {
      const mod = m as Modifier;
      if (mod.byVariant) return m;
      const base = mod.value ?? 1;
      const { value: _, ...rest } = mod;
      const byVariant = Object.fromEntries(nextVariants.map((v, i) => [v.variant || `+${i + 1}`, base]));
      return { ...rest, byVariant } as ItemModifier;
    });
  }
  return modifiers;
}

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

function baseItemSummary(base: BaseItem | undefined, library: LibraryRecord[]): string {
  if (!base) return 'any';
  const nameOf = (ref: string) => library.find((r) => `${r.type}/${r.id}` === ref)?.name ?? ref.replace(/^equipment\//, '');
  if (base.oneOf) return base.oneOf.length ? base.oneOf.map((r) => nameOf(r.ref)).join(' or ') : 'choose equipment';
  const anyText = base.any.length ? `Any ${base.any.map((r) => nameOf(r.ref)).join(' or ')}` : 'Any';
  if (base.except?.length) return `${anyText}, except ${base.except.map((r) => nameOf(r.ref)).join(' and ')}`;
  return anyText;
}

function BaseItemEditor({ base, library, onChange }: { base: BaseItem | undefined; library: LibraryRecord[]; onChange: (base: BaseItem | undefined) => void }) {
  const mode: Mode = base?.any ? 'any' : 'oneOf';
  const list = (base?.oneOf ?? base?.any ?? []) as Ref[];
  const setList = (refs: Ref[] | undefined) => {
    const next = refs ?? [];
    onChange(mode === 'oneOf' ? { oneOf: next } : { any: next, ...(base?.except && { except: base.except }) });
  };
  return (
    <div class="create-fields">
      <SelectField
        label="Base items are"
        value={mode}
        options={BASE_MODES}
        format={(m) => (m === 'oneOf' ? 'A list of items' : 'Any of some groups or items')}
        onChange={(next) => next && onChange(next === 'oneOf' ? { oneOf: list } : { any: list })}
      />
      <EquipmentRefs
        id="create-base"
        label={mode === 'oneOf' ? 'Items' : 'Groups or items'}
        refs={list}
        library={library}
        onChange={setList}
      />
      {mode === 'any' && (
        <EquipmentRefs
          id="create-except"
          label="Except"
          refs={base?.except ?? []}
          library={library}
          onChange={(except) => onChange({ any: list, ...(except && { except }) })}
        />
      )}
    </div>
  );
}

function ModifierEditor({ id, modifier, multiVariant, variants, onChange }: { id: string; modifier: Modifier; multiVariant: boolean; variants: Variant[]; onChange: (modifier: Modifier) => void }) {
  const set = (patch: Partial<Modifier>) => onChange({ ...modifier, ...patch } as Modifier);
  const byVariant = modifier.byVariant;
  const rows = Object.entries(byVariant ?? {});
  const setRows = (next: [string, number][]) => set({ byVariant: Object.fromEntries(next), value: undefined });

  return (
    <div class="create-fields">
      <SelectField label="Effect" value={modifier.kind} options={KINDS} format={(k) => KIND_LABELS[k]} onChange={(kind) => kind && onChange(withKind(modifier, kind))} />
      {modifier.kind === 'ability-set' && (
        <SelectField label="Ability" value={modifier.ability} options={ABILITIES} format={(a) => a.toUpperCase()} onChange={(ability) => ability && set({ ability })} />
      )}
      {(modifier.kind === 'attack-bonus' || modifier.kind === 'damage-bonus') && (
        <SelectField label="Applies to" value={modifier.weapon} options={WEAPONS} none="This weapon" onChange={(weapon) => set({ weapon })} />
      )}
      {multiVariant ? (
        <RepeatList<[string, number]>
          label="Values by variant"
          noun="variant value"
          items={rows.length ? rows : variants.map((v, i) => [v.variant || `+${i + 1}`, modifier.value ?? 1])}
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
      ) : (
        <NumberField
          id={`${id}-value`}
          label="Value"
          value={modifier.value ?? (byVariant ? Object.values(byVariant)[0] ?? 1 : 1)}
          min={modifier.kind === 'ability-set' ? 1 : -20}
          max={modifier.kind === 'ability-set' ? 30 : 20}
          onChange={(value) => onChange({ ...modifier, value, byVariant: undefined } as Modifier)}
        />
      )}
      {modifier.kind !== 'ability-set' && (
        <div class="create-field" role="group" aria-label="While">
          <span class="create-field__label">Only while</span>
          {WHILES.map((w) => (
            <Checkbox
              key={w}
              id={`${id}-while-${w}`}
              checked={modifier.while?.includes(w) ?? false}
              onChange={(on) => {
                const next = WHILES.filter((x) => (x === w ? on : modifier.while?.includes(x)));
                set({ while: next.length ? next : undefined });
              }}
            >
              {cap(w)}
            </Checkbox>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ItemSheet({ draft, onChange, library = [] }: PageProps) {
  const stats = draft.stats as ItemStats;
  const update = (patch: Partial<ItemStats>) => onChange({ ...draft, stats: { ...stats, ...patch } });
  const { attunement } = stats;
  const variants = (stats.rarityVariants ?? []) as Variant[];
  const isVaries = stats.rarity === 'varies';
  const oneVariant = isVaries && variants.length === 1 ? variants[0] : undefined;
  const charges = stats.charges;
  const maxIsDice = typeof charges?.max === 'string';
  const spells = stats.spells ?? [];
  const showBaseItem = stats.baseItem !== undefined || stats.category === 'weapon' || stats.category === 'armor';

  const setVariants = (next: Variant[]) => {
    const synced = syncModifiersForVariants(stats.modifiers, variants.length, next);
    update({
      rarityVariants: next.length ? next : undefined,
      ...(synced !== stats.modifiers && { modifiers: synced }),
    });
  };

  const setSpell = (i: number, patch: Partial<ItemSpell>) => {
    update({ spells: spells.map((s, at) => (at === i ? { ...s, ...patch } : s)) });
  };

  const spellControls = spells.map((_, i) => `spells.${i}`);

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
              {' ('}
              <EditableLine
                path="baseItem"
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
                {baseItemSummary(stats.baseItem, library)}
              </EditableLine>
              {')'}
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
              const synced = nextRarity === 'varies' ? syncModifiersForVariants(stats.modifiers, variants.length, nextVariants) : stats.modifiers;
              update({
                rarity: nextRarity,
                ...(nextRarity === 'varies' && { rarityVariants: nextVariants }),
                ...(synced !== stats.modifiers && { modifiers: synced }),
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
              update({ attunement: { required, ...(required && attunement.requirement && { requirement: attunement.requirement }) } })
            }
          />
          {attunement.required && (
            <>
              {' '}
              <EditText
                label="Who may attune"
                path="attunement.requirement"
                value={attunement.requirement}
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

      <dl class="property-list">
        {isVaries && (
          <div class="property-list__item" data-control-path="rarityVariants">
            <dt>By variant</dt>
            <dd>
              <div class="page-margin__fields">
                {variants.map((v, i) => (
                  <div key={i} class="page-inline-row">
                    <ListPick
                      label={`Variant ${i + 1} rarity`}
                      path={`rarityVariants.${i}.rarity`}
                      value={v.rarity}
                      options={RARITIES}
                      onChange={(rarity) => setVariants(variants.map((x, at) => (at === i ? { ...x, rarity } : x)))}
                    />
                    {' ('}
                    <EditText
                      label={`Variant ${i + 1} label`}
                      path={`rarityVariants.${i}.variant`}
                      value={v.variant}
                      placeholder="+1"
                      onChange={(variant) => setVariants(variants.map((x, at) => (at === i ? { ...x, variant: variant ?? '' } : x)))}
                    />
                    {') '}
                    <Button variant="ghost" onClick={() => setVariants(variants.filter((_, at) => at !== i))}>
                      Remove
                    </Button>
                  </div>
                ))}
                {oneVariant && (
                  <p class="page-inline-note">{`one variant: saved as ${rarityLabel(oneVariant.rarity)}`}</p>
                )}
                <GhostAdd
                  label="Variant"
                  onAdd={() => setVariants([...variants, { rarity: 'rare', variant: '' }])}
                />
              </div>
            </dd>
          </div>
        )}

        {charges ? (
          <div class="property-list__item">
            <dt>Charges</dt>
            <dd>
              <EditableLine
                path="charges"
                label="Charges"
                editor={
                  <div class="create-fields">
                    <Toggle checked={maxIsDice} onChange={(dice) => update({ charges: { ...charges, max: dice ? '1d4' : 3 } })}>
                      A rolled count
                    </Toggle>
                    {maxIsDice ? (
                      <TextField label="Charges" hint="Such as 1d6 + 1" value={charges.max as string} onChange={(max) => update({ charges: { ...charges, max: max ?? '' } })} />
                    ) : (
                      <NumberField id="create-charges" label="Charges" value={charges.max as number} min={1} max={999} onChange={(max) => update({ charges: { ...charges, max } })} />
                    )}
                    <TextField label="Recharge" hint="Such as regains 1d6 + 1 daily at dawn" value={charges.recharge} onChange={(recharge) => update({ charges: { ...charges, recharge } })} />
                    <TextField label="When the last charge is spent" rows={2} value={charges.depletion} onChange={(depletion) => update({ charges: { ...charges, depletion } })} />
                  </div>
                }
                actions={
                  <Button variant="ghost" onClick={() => update({ charges: undefined })}>
                    Remove
                  </Button>
                }
              >
                {chargesLine(stats) ?? String(charges.max)}
              </EditableLine>
              <Suggest field="rarity" only="percentile" />
            </dd>
          </div>
        ) : (
          <div class="property-list__item">
            <dt>Charges</dt>
            <dd>
              <GhostAdd label="Charges" onAdd={() => update({ charges: { max: 3 } })} openPath="charges" />
              <Suggest field="rarity" only="percentile" />
            </dd>
          </div>
        )}

        {spells.length > 0 ? (
          <div class="property-list__item">
            <dt>Spells</dt>
            <dd>
              <EditableLine
                path="spells"
                label="Spells"
                controls={spellControls}
                editor={
                  <div class="create-fields">
                    {spells.map((spell, i) => (
                      <div key={i} class="create-fields" data-control-path={`spells.${i}`}>
                        <RefField
                          id={`create-spell-${i}`}
                          label={`Spell ${i + 1}`}
                          value={spell.spell}
                          types={['spell']}
                          library={library}
                          text
                          onChange={(value) => setSpell(i, { spell: value as ItemSpell['spell'] })}
                        />
                        <OptionalNumber
                          id={`create-spell-${i}-cost`}
                          label="Charges per casting"
                          value={spell.chargeCost}
                          min={1}
                          max={99}
                          start={1}
                          onChange={(chargeCost) => setSpell(i, { chargeCost, ...(chargeCost === undefined && { maxChargeCost: undefined }) })}
                        />
                        {spell.chargeCost !== undefined && (
                          <OptionalNumber
                            id={`create-spell-${i}-max`}
                            label="Most charges for a variable cost"
                            value={spell.maxChargeCost}
                            min={2}
                            max={99}
                            start={spell.chargeCost + 1}
                            onChange={(maxChargeCost) => setSpell(i, { maxChargeCost })}
                          />
                        )}
                        <OptionalNumber
                          id={`create-spell-${i}-dc`}
                          label="Save DC"
                          value={spell.saveDc}
                          min={1}
                          max={30}
                          start={13}
                          onChange={(saveDc) => setSpell(i, { saveDc })}
                        />
                        <OptionalNumber
                          id={`create-spell-${i}-attack`}
                          label="Spell attack bonus"
                          value={spell.attackBonus}
                          min={-20}
                          max={30}
                          start={5}
                          onChange={(attackBonus) => setSpell(i, { attackBonus })}
                        />
                        <Button
                          variant="ghost"
                          onClick={() => {
                            const next = spells.filter((_, at) => at !== i);
                            update({ spells: next.length ? next : undefined });
                          }}
                        >
                          Remove spell
                        </Button>
                      </div>
                    ))}
                    <GhostAdd label="Spell" onAdd={() => update({ spells: [...spells, { spell: '' }] })} />
                  </div>
                }
              >
                {spells.map((spell) => itemSpellLine(spell, library)).join('; ')}
              </EditableLine>
            </dd>
          </div>
        ) : (
          <div class="property-list__item">
            <dt>Spells</dt>
            <dd>
              <GhostAdd label="Spells" onAdd={() => update({ spells: [{ spell: '' }] })} openPath="spells" />
            </dd>
          </div>
        )}
      </dl>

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
  const multiVariant = stats.rarity === 'varies' && variants.length >= 2;
  const modifiers = (stats.modifiers ?? []) as Modifier[];

  const setModifiers = (next: Modifier[]) => {
    onChange({
      ...draft,
      stats: { ...stats, modifiers: next.length > 0 ? next : undefined },
    });
  };

  const addModifier = () => {
    const nextIndex = modifiers.length;
    const created: Modifier = multiVariant
      ? ({ kind: 'attack-bonus', byVariant: Object.fromEntries(variants.map((v, i) => [v.variant || `+${i + 1}`, i + 1])) } as Modifier)
      : ({ kind: 'attack-bonus', value: 1 } as Modifier);
    setModifiers([...modifiers, created]);
    focus(`modifiers.${nextIndex}`);
  };

  return (
    <div class="page-margin__fields">
      {modifiers.map((modifier, i) => (
        <EditableLine
          key={i}
          path={`modifiers.${i}`}
          label={modifierLine(modifier)}
          editor={
            <ModifierEditor
              id={`create-modifier-${i}`}
              modifier={modifier}
              multiVariant={multiVariant}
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

/** Margin: Stat blocks panel (embedded creature stat blocks + links to the item's spells). */
export function ItemStatBlocksMargin({ draft, onChange, library = [], focus }: PageProps) {
  const stats = draft.stats as ItemStats;
  const blocks = stats.statBlocks ?? [];
  const spells = stats.spells ?? [];

  const setBlocks = (next: StatBlock[]) => {
    onChange({
      ...draft,
      stats: { ...stats, statBlocks: next.length > 0 ? next : undefined },
    });
  };

  const addBlock = () => {
    const nextIndex = blocks.length;
    setBlocks([...blocks, blankStatBlock()]);
    focus(`statBlocks.${nextIndex}`);
  };

  const addSpell = () => {
    const nextIndex = spells.length;
    onChange({
      ...draft,
      stats: { ...stats, spells: [...spells, { spell: '' }] },
    });
    focus(`spells.${nextIndex}`);
  };

  return (
    <div class="page-margin__fields">
      {blocks.map((block, i) => (
        <EditableLine
          key={i}
          path={`statBlocks.${i}`}
          label={block.name || `Stat block ${i + 1}`}
          editor={
            <StatBlockEditor
              id={`create-stat-block-${i}`}
              block={block}
              onChange={(next) => setBlocks(blocks.map((b, at) => (at === i ? next : b)))}
            />
          }
          actions={
            <Button variant="ghost" onClick={() => setBlocks(blocks.filter((_, at) => at !== i))}>
              Remove
            </Button>
          }
        >
          {block.name || 'Unnamed'}
          {block.typeLine ? `, ${block.typeLine}` : ''}
        </EditableLine>
      ))}
      {spells.map((spell, i) => (
        <Button key={i} variant="link" onClick={() => focus(`spells.${i}`)}>
          {itemSpellLine(spell, library)}
        </Button>
      ))}
      <div class="page-inline-row">
        <GhostAdd label="Stat block" onAdd={addBlock} openPath={`statBlocks.${blocks.length}`} />
        <GhostAdd label="Spell" onAdd={addSpell} openPath={`spells.${spells.length}`} />
      </div>
    </div>
  );
}
