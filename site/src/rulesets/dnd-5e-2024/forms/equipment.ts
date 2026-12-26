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
import { each, pick } from '#site/lib/create/pick.ts';
import { draftEntry, entryDraft, envelopeControl } from './envelope.ts';
import { valuesOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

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

type Weapon = NonNullable<EquipmentStats['weapon']>;
type Armor = NonNullable<EquipmentStats['armor']>;

/** How much of the Dexterity modifier armor of a group adds: all of it in light armor, at most 2 in medium, none otherwise. */
const armorDex = (group: string): Pick<Armor, 'dex' | 'dexMax'> =>
  group === 'light-armor' ? { dex: true } : group === 'medium-armor' ? { dex: true, dexMax: 2 } : {};

const VERSATILE_DICE = valuesOf('hitDie');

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
  const properties: Ref[] = !on ? current.filter((p) => p.ref !== ref) : hasProperty(weapon, id) ? current : [...current, { ref }].sort((a, b) => a.ref.localeCompare(b.ref));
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
 * the one it needs (keeping an existing block when the new group holds the same kind; armor and a shield are two kinds).
 */
export function changeGroup(stats: EquipmentStats, nextGroup: string): EquipmentStats {
  const expected = equipmentBlockForGroup(nextGroup);
  const next: EquipmentStats = { ...stats, group: nextGroup };
  // A shield's AC is a bonus and armor's is a base, so neither carries over to the other.
  const acChanges = (stats.group === 'shields') !== (nextGroup === 'shields');
  for (const key of BLOCK_KEYS) {
    if (key !== expected || (key === 'armor' && acChanges)) delete next[key];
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

const pickCost = (value: unknown): Cost => pick<Cost>(value, COST_FIELDS);

function pickVariants(value: unknown): EquipmentStats['variants'] {
  const variants = each<NonNullable<EquipmentStats['variants']>[number]>(value, VARIANT_FIELDS);
  if (Array.isArray(variants)) for (const variant of variants) if ('cost' in variant) variant.cost = pickCost(variant.cost);
  return variants;
}

function pickWeapon(value: unknown): Weapon {
  const weapon = pick<Weapon>(value, WEAPON_FIELDS);
  if ('damage' in weapon) weapon.damage = pick(weapon.damage, WEAPON_DAMAGE_FIELDS);
  if ('range' in weapon) weapon.range = pick(weapon.range, WEAPON_RANGE_FIELDS);
  if ('mastery' in weapon) weapon.mastery = pick(weapon.mastery, REF_FIELDS);
  if ('properties' in weapon) weapon.properties = each(weapon.properties, REF_FIELDS);
  return weapon;
}

export function toDraft(entry: Entry): Draft {
  const stats = pick<EquipmentStats>(entry.stats, EQUIPMENT_FIELDS);
  if ('cost' in stats) stats.cost = pickCost(stats.cost);
  if ('variants' in stats) stats.variants = pickVariants(stats.variants);
  if ('weapon' in stats) stats.weapon = pickWeapon(stats.weapon);
  if ('armor' in stats) stats.armor = pick(stats.armor, ARMOR_FIELDS);
  if ('tool' in stats) stats.tool = pick(stats.tool, TOOL_FIELDS);
  if ('mount' in stats) stats.mount = pick(stats.mount, MOUNT_FIELDS);
  if ('vehicle' in stats) stats.vehicle = pick(stats.vehicle, VEHICLE_FIELDS);
  return entryDraft(entry, stats);
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  return draftEntry(draft, meta, prune(draft.stats) ?? {});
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

  return envelopeControl(message);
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
