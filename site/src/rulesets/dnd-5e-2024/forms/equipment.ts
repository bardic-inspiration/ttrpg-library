// The equipment create form (docs/site/create.md#the-equipment-form). The draft's `stats` is the
// equipment's stored stats, every property of `equipment.schema.json` copied by name: a property
// the model doesn't list is lost, and the round-trip test over every library equipment says so.
import type { GroupTree } from '#lib/rules.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { blockForGroup, type EquipmentBlock } from '#rulesets/dnd-5e-2024/equipment.ts';
import equipmentGroupsData from '#rulesets/dnd-5e-2024/rules/equipment-groups.json' with { type: 'json' };
import type { Cost, EquipmentStats, Ref } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import EquipmentSheet from './equipment-sheet.tsx';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';

/** Every property of equipment stats, as `equipment.schema.json` lists them. */
export const EQUIPMENT_FIELDS = [
  'group',
  'cost',
  'weight',
  'weightNote',
  'text',
  'variants',
  'weapon',
  'armor',
  'tool',
  'mount',
  'vehicle',
] as const;

export const COST_FIELDS = ['amount', 'unit'] as const;
export const VARIANT_FIELDS = ['name', 'cost', 'weight', 'amount', 'storage'] as const;
export const WEAPON_FIELDS = ['damage', 'properties', 'mastery', 'range', 'ammunition', 'versatile'] as const;
export const WEAPON_DAMAGE_FIELDS = ['dice', 'flat', 'type'] as const;
export const WEAPON_RANGE_FIELDS = ['normal', 'long'] as const;
export const REF_FIELDS = ['ref', 'note'] as const;
export const ARMOR_FIELDS = ['ac', 'dex', 'dexMax', 'strength', 'stealthDisadvantage'] as const;
export const TOOL_FIELDS = ['ability', 'utilize', 'craft'] as const;
export const MOUNT_FIELDS = ['carryingCapacity'] as const;
export const VEHICLE_FIELDS = ['speedMph', 'crew', 'passengers', 'cargoTons', 'ac', 'hp', 'damageThreshold'] as const;

const BLOCK_KEYS: readonly EquipmentBlock[] = ['weapon', 'armor', 'tool', 'mount', 'vehicle'];

type GroupNode = GroupTree['byId'] extends Map<string, infer G> ? G : never;
const ALL_GROUPS = equipmentGroupsData as GroupNode[];
const GROUP_TREE = { byId: new Map(ALL_GROUPS.map((g) => [g.id, g])) };
const PARENT_IDS = new Set(ALL_GROUPS.map((g) => g.parent).filter((p): p is string => typeof p === 'string'));

/** The leaf groups of `rules/equipment-groups.json`, in their declared order. */
export const EQUIPMENT_LEAF_GROUPS: readonly { id: string; name: string }[] = ALL_GROUPS.filter(
  (g) => !g.union && !PARENT_IDS.has(g.id),
).map((g) => ({ id: g.id, name: g.name }));

/** Which category block (if any) a leaf group holds, from the ruleset's equipment rules. */
export const equipmentBlockForGroup = (group: string): EquipmentBlock | undefined => blockForGroup(GROUP_TREE, group);

/** The entry-level fields the form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

type Weapon = NonNullable<EquipmentStats['weapon']>;
type Armor = NonNullable<EquipmentStats['armor']>;

/** How much of the Dexterity modifier armor of a group adds: all of it in light armor, at most 2 in medium, none otherwise. */
const armorDex = (group: string): Pick<Armor, 'dex' | 'dexMax'> =>
  group === 'light-armor' ? { dex: true } : group === 'medium-armor' ? { dex: true, dexMax: 2 } : {};

const VERSATILE_DICE = ['d4', 'd6', 'd8', 'd10', 'd12'];

/** The damage two hands deal: the next die up from the weapon's own. */
export const stepUp = (damage: string): string =>
  damage.replace(/d\d+/, (die) => VERSATILE_DICE[Math.min(VERSATILE_DICE.indexOf(die) + 1, VERSATILE_DICE.length - 1)] ?? die);

/** A weapon with its damage changed; versatile damage still a step up from the old damage moves with it. */
export function withDamage(weapon: Weapon, damage: Weapon['damage']): Weapon {
  const follows = weapon.damage.dice !== undefined && weapon.versatile === stepUp(weapon.damage.dice) && damage.dice !== undefined;
  return { ...weapon, damage, ...(follows && { versatile: stepUp(damage.dice!) }) };
}

const hasProperty = (weapon: Weapon, id: string): boolean => (weapon.properties ?? []).some((p) => p.ref === `weapon-property/${id}`);

/** A weapon with a property turned on or off, and the fields that property needs started or dropped. */
export function withProperty(weapon: Weapon, id: string, on: boolean): Weapon {
  const ref = `weapon-property/${id}`;
  const current = weapon.properties ?? [];
  const properties: Ref[] = !on ? current.filter((p) => p.ref !== ref) : hasProperty(weapon, id) ? current : [...current, { ref }];
  const next: Weapon = { ...weapon, properties };
  if (properties.length === 0) delete next.properties;

  const ammo = hasProperty(next, 'ammunition');
  const thrown = hasProperty(next, 'thrown');
  if ((ammo || thrown) && !next.range) next.range = ammo ? { normal: 80, long: 320 } : { normal: 20, long: 60 };
  else if (!ammo && !thrown) delete next.range;
  if (ammo && !next.ammunition) next.ammunition = 'Arrow';
  else if (!ammo) delete next.ammunition;
  if (hasProperty(next, 'versatile') && !next.versatile) next.versatile = next.damage.dice === undefined ? '1d8' : stepUp(next.damage.dice);
  else if (!hasProperty(next, 'versatile')) delete next.versatile;
  return next;
}

/** Starter block for a category when switching to a group that needs one. */
export function starterBlock(block: EquipmentBlock, group: string): Partial<EquipmentStats> {
  switch (block) {
    case 'weapon':
      return { weapon: { damage: { dice: '1d6', type: 'slashing' }, mastery: { ref: 'mastery-property/vex' } } };
    case 'armor':
      if (group === 'shields') return { armor: { ac: 2 } };
      return { armor: { ac: group === 'light-armor' ? 11 : group === 'medium-armor' ? 12 : 14, ...armorDex(group) } };
    case 'tool':
      return { tool: { ability: 'dex', utilize: '' } };
    case 'mount':
      return { mount: { carryingCapacity: 480 } };
    case 'vehicle':
      return { vehicle: { speedMph: 2, crew: 1, ac: 11, hp: 100 } };
  }
}

/**
 * Change an equipment's group: drops any category block the new group can't hold and starts
 * the one it needs (keeping an existing block when the new group holds the same kind).
 */
export function changeGroup(stats: EquipmentStats, nextGroup: string): EquipmentStats {
  const expected = equipmentBlockForGroup(nextGroup);
  const next: EquipmentStats = { ...stats, group: nextGroup };
  for (const key of BLOCK_KEYS) {
    if (key !== expected) delete next[key];
  }
  if (expected && next[expected] === undefined) {
    Object.assign(next, starterBlock(expected, nextGroup));
  }
  if (next.armor) {
    const { dex: _dex, dexMax: _dexMax, ...armor } = next.armor;
    next.armor = { ...armor, ...armorDex(nextGroup) };
  }
  if (next.weapon && nextGroup.endsWith('-ranged-weapons') && !hasProperty(next.weapon, 'thrown')) {
    next.weapon = withProperty(next.weapon, 'ammunition', true);
  }
  if (next.weapon && nextGroup.endsWith('-melee-weapons') && hasProperty(next.weapon, 'ammunition')) {
    next.weapon = withProperty(next.weapon, 'ammunition', false);
  }
  return next;
}

/** A new equipment's stats: Adventuring Gear with a 1 GP cost. */
export const blankEquipment = (): EquipmentStats => ({
  group: 'adventuring-gear',
  cost: { amount: 1, unit: 'gp' },
});

function pickObject<T>(value: unknown, fields: readonly string[]): T | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(
    fields.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]),
  ) as T;
}

function pickRef(value: unknown): Ref | undefined {
  return pickObject<Ref>(value, REF_FIELDS);
}

function pickVariant(value: unknown): NonNullable<EquipmentStats['variants']>[number] {
  const source = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(
    VARIANT_FIELDS.filter((key) => key in source).map((key) => {
      if (key === 'cost') return [key, pickObject<Cost>(source.cost, COST_FIELDS)];
      return [key, structuredClone(source[key])];
    }),
  ) as NonNullable<EquipmentStats['variants']>[number];
}

function pickWeapon(value: unknown): EquipmentStats['weapon'] {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(
    WEAPON_FIELDS.filter((key) => key in source).map((key) => {
      if (key === 'damage') return [key, pickObject(source.damage, WEAPON_DAMAGE_FIELDS)];
      if (key === 'range') return [key, pickObject(source.range, WEAPON_RANGE_FIELDS)];
      if (key === 'mastery') return [key, pickRef(source.mastery)];
      if (key === 'properties' && Array.isArray(source.properties)) {
        return [key, source.properties.map(pickRef).filter((r): r is Ref => r !== undefined)];
      }
      return [key, structuredClone(source[key])];
    }),
  ) as EquipmentStats['weapon'];
}

export function toDraft(entry: Entry): Draft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    EQUIPMENT_FIELDS.filter((key) => key in source).map((key) => {
      if (key === 'cost') return [key, pickObject<Cost>(source.cost, COST_FIELDS)];
      if (key === 'variants' && Array.isArray(source.variants)) return [key, source.variants.map(pickVariant)];
      if (key === 'weapon') return [key, pickWeapon(source.weapon)];
      if (key === 'armor') return [key, pickObject(source.armor, ARMOR_FIELDS)];
      if (key === 'tool') return [key, pickObject(source.tool, TOOL_FIELDS)];
      if (key === 'mount') return [key, pickObject(source.mount, MOUNT_FIELDS)];
      if (key === 'vehicle') return [key, pickObject(source.vehicle, VEHICLE_FIELDS)];
      return [key, structuredClone(source[key])];
    }),
  ) as unknown as EquipmentStats;
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  const raw = (draft.stats ?? {}) as EquipmentStats;
  const stats = (prune(raw) ?? {}) as Record<string, unknown>;
  return {
    ...draft.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: meta.type,
    id: meta.id,
    name: draft.name,
    summary: draft.summary,
    ...(draft.description !== undefined && draft.description !== '' && { description: draft.description }),
    stats,
    meta: meta.meta,
  };
}

/** The control path an equipment problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const variantField = /^stats\.variants\[(\d+)\]\.(name|cost|weight|amount|storage)\b/.exec(message);
  if (variantField) return `variants.${variantField[1]}.${variantField[2]}`;
  const variant = /^stats\.variants\[(\d+)\]\b/.exec(message);
  if (variant) return `variants.${variant[1]}`;
  if (/^stats\.variants\b/.test(message)) return 'variants';

  const weaponDamage = /^stats\.weapon\.damage\.(dice|flat|type)\b/.exec(message);
  if (weaponDamage) return `weapon.damage.${weaponDamage[1]}`;
  const weaponRange = /^stats\.weapon\.range\.(normal|long)\b/.exec(message);
  if (weaponRange) return `weapon.range.${weaponRange[1]}`;
  const weaponField = /^stats\.weapon\.(damage|properties|mastery|range|ammunition|versatile)\b/.exec(message);
  if (weaponField) return `weapon.${weaponField[1]}`;
  if (/^stats\.weapon\b/.test(message)) return 'weapon';

  const armorField = /^stats\.armor\.(ac|dex|dexMax|strength|stealthDisadvantage)\b/.exec(message);
  if (armorField) return `armor.${armorField[1]}`;
  if (/^stats\.armor\b/.test(message)) return 'armor';

  const toolField = /^stats\.tool\.(ability|utilize|craft)\b/.exec(message);
  if (toolField) return `tool.${toolField[1]}`;
  if (/^stats\.tool\b/.test(message)) return 'tool';

  const mountField = /^stats\.mount\.(carryingCapacity)\b/.exec(message);
  if (mountField) return `mount.${mountField[1]}`;
  if (/^stats\.mount\b/.test(message)) return 'mount';

  const vehicleField = /^stats\.vehicle\.(speedMph|crew|passengers|cargoTons|ac|hp|damageThreshold)\b/.exec(message);
  if (vehicleField) return `vehicle.${vehicleField[1]}`;
  if (/^stats\.vehicle\b/.test(message)) return 'vehicle';

  const costField = /^stats\.cost\.(amount|unit)\b/.exec(message);
  if (costField) return `cost.${costField[1]}`;
  const statField = /^stats\.(group|cost|weight|weightNote|text)\b/.exec(message);
  if (statField) return statField[1];

  const own = /^(name|summary|description|author)\b/.exec(message);
  if (own) return own[1];
  return undefined;
}

const module: PageFormModule = {
  layout: 'page',
  blank: () => ({ name: '', summary: '', stats: blankEquipment(), rest: {} }),
  toDraft,
  toEntry,
  controlOf,
  Sheet: EquipmentSheet,
};

export default module;
