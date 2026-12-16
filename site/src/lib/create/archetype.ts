// Archetype starts (docs/site/create.md#archetype-starts): a new creature begun from the library's own data. A role is read from each
// calibration row (damage per round and Armor Class against the row of its challenge rating, and whether it casts); a start crosses
// a creature type's profile with a role and a challenge rating, takes the action set of the nearest creature of that type and
// role, and places its numbers in the target row. No profile or role is written by hand.
import type { Balance } from '#rulesets/dnd-5e-2024/balance.ts';
import type { Ability, Action, CreatureStats, Tables } from '#rulesets/dnd-5e-2024/types.ts';
import { rescale } from '#site/lib/create/rescale.ts';
import { blankStats } from '#site/rulesets/dnd-5e-2024/forms/creature.ts';

export const ROLES = ['skirmisher', 'brute', 'caster', 'controller'] as const;
export type Role = (typeof ROLES)[number];

/** A creature calibration row (`data/<ruleset>/calibration/creature.json`), as far as roles read it. */
export interface CreatureRow {
  id: string;
  name: string;
  creatureType: string;
  cr: number;
  ac: number;
  dpr: number;
  attackBonus: number | null;
  saveDc: number | null;
  spellcasting?: boolean;
}

/** A creature type's profile (`profiles` of the same file). */
export interface Profile {
  count: number;
  abilities: Record<Ability, number>;
  senses: Record<string, number>;
  damageImmunities: Record<string, number>;
  conditionImmunities: Record<string, number>;
  actionKinds: string[];
}

const middle = ([min, max]: [number, number]): number => (min + max) / 2;

/**
 * The role a row reads as. A creature with spellcasting is a caster, and one whose damage comes from saves is a controller. Of the
 * rest, a creature that hits harder than its row's middle by more than its Armor Class is above it is a brute, and the others
 * are skirmishers.
 */
export function roleOf(row: CreatureRow, balance: Balance): Role {
  if (row.spellcasting) return 'caster';
  if (row.saveDc !== null && row.attackBonus === null) return 'controller';
  const target = balance.creature.find((t) => t.cr === row.cr);
  if (!target) return 'skirmisher';
  const offence = row.dpr / middle(target.dpr) - 1;
  const defence = row.ac / middle(target.ac) - 1;
  return offence > defence ? 'brute' : 'skirmisher';
}

/** Every creature type that has a profile, with the roles the library has creatures of in it, in the order of `ROLES`. */
export function startChoices(rows: CreatureRow[], profiles: Record<string, Profile>, balance: Balance): { type: string; roles: Role[] }[] {
  return Object.keys(profiles).map((type) => {
    const found = new Set(rows.filter((r) => r.creatureType === type).map((r) => roleOf(r, balance)));
    return { type, roles: ROLES.filter((role) => found.has(role)) };
  });
}

/** The rows nearest `cr` in the type and role, nearest first (then by name); with none in the role, the type's nearest. */
export function donorRows(rows: CreatureRow[], balance: Balance, type: string, role: Role, cr: number, count = 3): CreatureRow[] {
  const ofType = rows.filter((r) => r.creatureType === type);
  const ofRole = ofType.filter((r) => roleOf(r, balance) === role);
  return (ofRole.length ? ofRole : ofType)
    .sort((a, b) => Math.abs(a.cr - cr) - Math.abs(b.cr - cr) || (a.name < b.name ? -1 : 1))
    .slice(0, count);
}

/** The senses and immunities at least this share of the type's creatures have. */
const COMMON = 0.5;
const common = (shares: Record<string, number>): string[] => Object.entries(shares).filter(([, share]) => share >= COMMON).map(([name]) => name);

/**
 * The stats of a start. The type's ability shape, its common senses and immunities, and the action set of the nearest donor
 * come from the library; the numbers are moved to the target row by `rescale`. A field or item the author locked is left as it
 * is by the caller's `keepLocked`.
 */
export function startFrom(options: { type: string; cr: number; profile: Profile; donors: CreatureStats[]; balance: Balance; tables: Tables }): CreatureStats {
  const { type, cr, profile, donors, balance, tables } = options;
  const donor = donors[0];
  const stats: CreatureStats = { ...blankStats(), creatureType: type as CreatureStats['creatureType'], cr, abilities: Object.fromEntries(Object.entries(profile.abilities).map(([ability, score]) => [ability, Math.round(score)])) as CreatureStats['abilities'] };
  if (donor) {
    stats.size = structuredClone(donor.size);
    stats.alignment = structuredClone(donor.alignment);
    stats.speed = structuredClone(donor.speed);
    stats.ac = { value: donor.ac.value };
    stats.hitDice = donor.hitDice;
    if (donor.actions?.length) stats.actions = structuredClone(donor.actions) as Action[];
  }
  const senses = Object.fromEntries(
    common(profile.senses).flatMap((sense) => {
      const value = donors.map((d) => (d.senses as Record<string, unknown> | undefined)?.[sense]).find((v): v is number => typeof v === 'number');
      return value === undefined ? [] : [[sense, value]];
    }),
  );
  if (Object.keys(senses).length) stats.senses = senses;
  const damage = common(profile.damageImmunities);
  const conditions = common(profile.conditionImmunities);
  if (damage.length || conditions.length) {
    stats.immunities = {
      ...(damage.length && { damage: damage as never }),
      ...(conditions.length && { conditions: conditions.map((ref) => ({ ref })) as never }),
    };
  }
  return rescale(stats, cr, balance, tables).stats;
}
