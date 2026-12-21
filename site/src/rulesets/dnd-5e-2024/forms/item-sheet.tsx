// The item create form's sheet and margin panels (docs/site/create.md#the-item-form).
import { capitalize } from '#lib/wording/grammar.ts';
import type { Ability, BaseItem, ItemModifier, ItemSpell, ItemStats, ModifierWeapon, ModifierWhile, Ref, StatBlock } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import { StatBlockEditor } from '#site/components/create/StatBlockEditor.tsx';
import Suggest from '#site/components/create/Suggest.tsx';
import { ToggleChip } from '#site/components/create/page/Chips.tsx';
import EditText from '#site/components/create/page/EditText.tsx';
import EditableLine from '#site/components/create/page/EditableLine.tsx';
import GhostAdd from '#site/components/create/page/GhostAdd.tsx';
import ListPick from '#site/components/create/page/ListPick.tsx';
import RefPick, { type RefRecord as LibraryRecord } from '#site/components/create/page/RefPick.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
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

type Modifier = ItemModifier & { ability?: Ability; weapon?: ModifierWeapon; while?: ModifierWhile[]; value?: number; byVariant?: Record<string, number> };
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

/**
 * The `byVariant` key each variant's value is stored under. Two variants that read the same, as happens while one name is typed
 * through another, keep keys of their own, so neither value is lost.
 */
function variantKeys(variants: readonly Variant[]): string[] {
  const seen = new Map<string, number>();
  return variants.map((v, i) => {
    const name = v.variant || `+${i + 1}`;
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    return name + '\u0000'.repeat(count);
  });
}

/** The modifiers with their `byVariant` keys following variants that were renamed. */
function renameVariantKeys(modifiers: ItemModifier[] | undefined, prev: readonly Variant[], next: readonly Variant[]): ItemModifier[] | undefined {
  const after = variantKeys(next);
  const renamed = new Map(variantKeys(prev).flatMap((key, i): [string, string][] => (key === after[i] ? [] : [[key, after[i]!]])));
  if (!modifiers?.length || !renamed.size) return modifiers;
  return modifiers.map((m) => {
    const mod = m as Modifier;
    if (!mod.byVariant) return m;
    const byVariant = Object.fromEntries(Object.entries(mod.byVariant).map(([key, value]) => [renamed.get(key) ?? key, value]));
    return { ...mod, byVariant } as ItemModifier;
  });
}

/** A list of equipment refs, each picked from the library by name, with its note. */
function EquipmentRefs({ path, label, refs, equipment, onChange }: { path: string; label: string; refs: Ref[]; equipment: LibraryRecord[]; onChange: (refs: Ref[] | undefined) => void }) {
  const set = (next: Ref[]) => onChange(next.length ? next : undefined);
  const at = (i: number, ref: Ref) => set(refs.map((r, j) => (j === i ? ref : r)));
  return (
    <div class="page-card-fields" role="group" aria-label={label} data-control-path={path}>
      {refs.map((ref, i) => (
        <div key={i} class="page-inline-row">
          <RefPick label={`${label} ${i + 1}`} path={`${path}.${i}`} value={ref.ref} records={equipment} placeholder="Choose equipment…" onChange={(next) => at(i, { ...ref, ref: next })} />
          <EditText
            label={`${label} ${i + 1} note`}
            path={`${path}.${i}.note`}
            value={ref.note}
            placeholder="note"
            onChange={(note) => at(i, { ref: ref.ref, ...(note && { note }) })}
          />
          <Button variant="ghost" label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => set(refs.filter((_, j) => j !== i))}>
            ×
          </Button>
        </div>
      ))}
      <GhostAdd label={label} onAdd={() => set([...refs, { ref: '' }])} />
    </div>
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
  const equipment = library.filter((r) => r.type === 'equipment');
  const setList = (refs: Ref[] | undefined) => {
    const next = refs ?? [];
    onChange(mode === 'oneOf' ? { oneOf: next } : { any: next, ...(base?.except && { except: base.except }) });
  };
  return (
    <div class="page-card-fields">
      <ListPick
        label="Base items are"
        path="baseItem.mode"
        value={mode}
        options={BASE_MODES.map((m) => ({ value: m, label: m === 'oneOf' ? 'A list of items' : 'Any of some groups or items' }))}
        onChange={(next) => onChange(next === 'oneOf' ? { oneOf: list } : { any: list })}
      />
      <EquipmentRefs path="baseItem.list" label={mode === 'oneOf' ? 'Item' : 'Group or item'} refs={list} equipment={equipment} onChange={setList} />
      {mode === 'any' && (
        <EquipmentRefs
          path="baseItem.except"
          label="Except"
          refs={base?.except ?? []}
          equipment={equipment}
          onChange={(except) => onChange({ any: list, ...(except && { except }) })}
        />
      )}
    </div>
  );
}

/** A number that may be absent: a ghost add starts it, a scrub sets it, and × takes it away. */
function OptionalScrub({ label, path, value, min, max, start, onChange }: { label: string; path: string; value: number | undefined; min: number; max: number; start: number; onChange: (value: number | undefined) => void }) {
  if (value === undefined) return <GhostAdd label={label} onAdd={() => onChange(start)} />;
  return (
    <span class="page-inline-row">
      <span class="page-card-label">{label}</span>
      <Scrub label={label} path={path} value={value} min={min} max={max} onChange={onChange} />
      <Button variant="ghost" label={`Remove ${label.toLowerCase()}`} onClick={() => onChange(undefined)}>
        ×
      </Button>
    </span>
  );
}

function ModifierEditor({ path, modifier, multiVariant, variants, onChange }: { path: string; modifier: Modifier; multiVariant: boolean; variants: Variant[]; onChange: (modifier: Modifier) => void }) {
  const set = (patch: Partial<Modifier>) => onChange({ ...modifier, ...patch } as Modifier);
  const byVariant = modifier.byVariant;
  const rows: [string, number][] = byVariant ? Object.entries(byVariant) : variants.map((v, i) => [v.variant || `+${i + 1}`, modifier.value ?? 1]);
  const setRows = (next: [string, number][]) => set({ byVariant: Object.fromEntries(next), value: undefined });
  const setRow = (i: number, row: [string, number]) => setRows(rows.map((r, at) => (at === i ? row : r)));

  return (
    <div class="page-card-fields">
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
      {(modifier.kind === 'attack-bonus' || modifier.kind === 'damage-bonus') && (
        <ListPick
          label="Applies to"
          path={`${path}.weapon`}
          value={modifier.weapon ?? ''}
          placeholder="This weapon"
          options={WEAPONS.map((w) => ({ value: w, label: words(w) }))}
          onChange={(weapon) => set({ weapon: (weapon || undefined) as ModifierWeapon | undefined })}
        />
      )}
      {multiVariant ? (
        <div class="page-card-fields" role="group" aria-label="Values by variant" data-control-path={`${path}.byVariant`}>
          {rows.map(([variant, value], i) => (
            <div key={i} class="page-inline-row">
              <EditText label={`Variant ${i + 1} name`} path={`${path}.byVariant.${i}`} value={variant} placeholder="+1" onChange={(next) => setRow(i, [next ?? '', value])} />
              <Scrub label={`Variant ${i + 1} value`} value={value} min={-20} max={30} onChange={(next) => setRow(i, [variant, next])} />
              <Button variant="ghost" label={`Remove variant value ${i + 1}`} onClick={() => setRows(rows.filter((_, at) => at !== i))}>
                ×
              </Button>
            </div>
          ))}
          <GhostAdd label="Variant value" onAdd={() => setRows([...rows, [`+${rows.length + 1}`, rows.length + 1]])} />
        </div>
      ) : (
        <span class="page-inline-row">
          <span class="page-card-label">Value</span>
          <Scrub
            label="Value"
            path={`${path}.value`}
            value={modifier.value ?? (byVariant ? (Object.values(byVariant)[0] ?? 1) : 1)}
            min={modifier.kind === 'ability-set' ? 1 : -20}
            max={modifier.kind === 'ability-set' ? 30 : 20}
            format={(n) => (modifier.kind === 'ability-set' ? String(n) : signed(n))}
            onChange={(value) => onChange({ ...modifier, value, byVariant: undefined } as Modifier)}
          />
        </span>
      )}
      {modifier.kind !== 'ability-set' && (
        <div class="page-inline-row" role="group" aria-label="Only while" data-control-path={`${path}.while`}>
          <span class="page-card-label">Only while</span>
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
      )}
    </div>
  );
}

/** One of an item's spells in the Spells card: a library spell with its note, or a spell named in text, and its charges and numbers. */
function ItemSpellFields({ index, spell, spells, onChange, onRemove }: { index: number; spell: ItemSpell; spells: LibraryRecord[]; onChange: (patch: Partial<ItemSpell>) => void; onRemove: () => void }) {
  const path = `spells.${index}`;
  const value = spell.spell;
  return (
    <div class="page-card-fields" role="group" aria-label={`Spell ${index + 1}`} data-control-path={path}>
      <div class="page-inline-row">
        {typeof value === 'string' ? (
          <>
            <EditText label={`Spell ${index + 1}`} path={`${path}.spell`} value={value} placeholder="Spell name" onChange={(name) => onChange({ spell: name ?? '' })} />
            <Button variant="ghost" onClick={() => onChange({ spell: { ref: '' } })}>
              From the library
            </Button>
          </>
        ) : (
          <>
            <RefPick label={`Spell ${index + 1}`} path={`${path}.spell`} value={value.ref} records={spells} placeholder="Choose a spell…" onChange={(ref) => onChange({ spell: { ...value, ref } })} />
            <EditText
              label={`Spell ${index + 1} note`}
              path={`${path}.spell.note`}
              value={value.note}
              placeholder="note"
              onChange={(note) => onChange({ spell: { ref: value.ref, ...(note && { note }) } })}
            />
            <Button variant="ghost" onClick={() => onChange({ spell: '' })}>
              Name it instead
            </Button>
          </>
        )}
      </div>
      <div class="page-inline-row">
        <OptionalScrub
          label="Charges per casting"
          path={`${path}.chargeCost`}
          value={spell.chargeCost}
          min={1}
          max={99}
          start={1}
          onChange={(chargeCost) => onChange({ chargeCost, ...(chargeCost === undefined && { maxChargeCost: undefined }) })}
        />
        {spell.chargeCost !== undefined && (
          <OptionalScrub
            label="Most charges"
            path={`${path}.maxChargeCost`}
            value={spell.maxChargeCost}
            min={2}
            max={99}
            start={spell.chargeCost + 1}
            onChange={(maxChargeCost) => onChange({ maxChargeCost })}
          />
        )}
        <OptionalScrub label="Save DC" path={`${path}.saveDc`} value={spell.saveDc} min={1} max={30} start={13} onChange={(saveDc) => onChange({ saveDc })} />
        <OptionalScrub label="Spell attack bonus" path={`${path}.attackBonus`} value={spell.attackBonus} min={-20} max={30} start={5} onChange={(attackBonus) => onChange({ attackBonus })} />
      </div>
      <Button variant="ghost" class="page-card-remove" onClick={onRemove}>
        Remove spell
      </Button>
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
    // The same count is an edit in place, so a changed name is a rename.
    const renamed = next.length === variants.length ? renameVariantKeys(stats.modifiers, variants, next) : stats.modifiers;
    const synced = syncModifiersForVariants(renamed, variants.length, next);
    update({
      rarityVariants: next.length ? next : undefined,
      ...(synced !== stats.modifiers && { modifiers: synced }),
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
              {' ('}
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
                  <div class="page-card-fields">
                    <div class="page-inline-row">
                      {maxIsDice ? (
                        <EditText label="Charges" path="charges.max" value={charges.max as string} placeholder="1d6 + 1" onChange={(max) => update({ charges: { ...charges, max: max ?? '' } })} />
                      ) : (
                        <Scrub label="Charges" path="charges.max" value={charges.max as number} min={1} max={999} onChange={(max) => update({ charges: { ...charges, max } })} />
                      )}
                      <ToggleChip label="Rolled" path="charges.rolled" value={maxIsDice} onChange={(dice) => update({ charges: { ...charges, max: dice ? '1d4' : 3 } })} />
                    </div>
                    <EditText label="Recharge" path="charges.recharge" value={charges.recharge} placeholder="regains 1d6 + 1 daily at dawn" onChange={(recharge) => update({ charges: { ...charges, recharge } })} />
                    <EditText label="When the last charge is spent" path="charges.depletion" prose value={charges.depletion} onChange={(depletion) => update({ charges: { ...charges, depletion } })} />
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
                  <div class="page-card-fields">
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
              path={`modifiers.${i}`}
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
