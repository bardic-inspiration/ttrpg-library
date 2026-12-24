// Derived values for dnd-5e-2024 (docs/rulesets.md#inputs-and-derived-values, docs/rulesets.md#the-ruleset-module). Pure functions of the
// stored inputs and the rules tables; nothing here is ever written to an entry.

import type {
  Ability,
  Action,
  ChallengeRatingRow,
  CreatureStats,
  Damage,
  DerivedAction,
  DerivedCreature,
  DerivedDamage,
  DerivedStatBlock,
  StatBlock,
  Proficiency,
  Tables,
} from './types.ts';
import { ACTION_LISTS } from './types.ts';
import { proseDamage } from './hints.ts';

export const abilityMod = (score: number): number => Math.floor((score - 10) / 2);

/** An attack bonus: PB plus the ability modifier, plus any adjustment. */
export const attackBonus = (pb: number, mod: number, adjust = 0): number => pb + mod + adjust;

/** A save DC: 8 plus the attack bonus with the same ability and adjustment. */
export const saveDc = (pb: number, mod: number, adjust = 0): number => 8 + attackBonus(pb, mod, adjust);

export const proficiencyMultiplier = (proficiency: Proficiency | undefined): number =>
  proficiency === 'expertise' ? 2 : proficiency === 'proficient' ? 1 : 0;

/** U+2212, the minus sign SRD 5.2 prints (docs/rulesets/dnd-5e-2024.md#creature-display-forms). */
export const MINUS = '\u2212';

/** `+2`, `+0`, `−1`, with U+2212 for negatives. Display only. */
/** The save DC and attack bonus a spell cast from an item has by its level: the SRD's Spell Scroll table. */
export function scrollNumbers(level: number): { saveDc: number; attackBonus: number } {
  const saveDc = level <= 2 ? 13 : level <= 4 ? 15 : level <= 6 ? 17 : level <= 8 ? 18 : 19;
  return { saveDc, attackBonus: saveDc - 8 };
}

export const signed = (n: number): string => (n < 0 ? `${MINUS}${-n}` : `+${n}`);

/**
 * A derived formula or damage display, such as `5 (2d6 - 2)`, with U+2212 for
 * each minus. Display only: the derived values themselves keep ASCII `-`.
 */
export const printMinus = (formula: string): string => formula.replace(/-(?=\s?\d)/g, MINUS);

/** `1d8 + 2`, `1d8 - 1`, or `1d8` when the modifier is 0. */
export const withModifier = (base: string, modifier: number): string =>
  modifier === 0 ? base : `${base} ${modifier < 0 ? '-' : '+'} ${Math.abs(modifier)}`;

export function crRow(cr: number, tables: Tables): { row: ChallengeRatingRow; next: ChallengeRatingRow | undefined } {
  const index = tables.challengeRatings.findIndex((row) => row.cr === cr);
  const row = tables.challengeRatings[index];
  if (!row) throw new Error(`CR ${cr} is not in the CR table`);
  return { row, next: tables.challengeRatings[index + 1] };
}

/** Plain dice such as `3d6`: the count, then the sides. */
export const PLAIN_DICE = /^(\d+)d(\d+)$/;

/** Floor of the average roll of dice such as `3d6`, before any modifier. */
export function diceAverage(dice: string): number {
  const match = PLAIN_DICE.exec(dice);
  if (!match) throw new Error(`Malformed dice "${dice}"`);
  const [count, sides] = [Number(match[1]), Number(match[2])];
  return Math.floor((count * (sides + 1)) / 2);
}

/** Average and display of one damage roll (docs/rulesets.md#the-ruleset-module). */
export function deriveDamage(
  dice: string,
  ability: Ability | undefined,
  bonus: number,
  mods: Record<Ability, number>,
): DerivedDamage {
  const modifier = (ability ? mods[ability] : 0) + bonus;
  const average = diceAverage(dice) + modifier;
  return { modifier, average, display: `${average} (${withModifier(dice, modifier)})` };
}

/** An action's damage, and its attack bonus or save DC when it has an ability. */
export function deriveAction(action: Action, pb: number, mods: Record<Ability, number>): DerivedAction {
  const derived: DerivedAction = {
    damage: (action.damage ?? []).map((d: Damage) =>
      d.dice === undefined
        ? { modifier: 0, average: d.amount ?? 0, display: String(d.amount ?? 0) }
        : deriveDamage(d.dice, d.ability, d.bonus ?? 0, mods),
    ),
  };
  if (action.ability && action.kind !== 'other') {
    const mod = mods[action.ability];
    if (action.kind === 'save') derived.saveDc = saveDc(pb, mod, action.adjust);
    else derived.attackBonus = attackBonus(pb, mod, action.adjust);
  }
  return derived;
}

const allActions = (stats: CreatureStats): Action[] => [
  ...ACTION_LISTS.flatMap((list) => stats[list] ?? []),
  ...(stats.legendaryActions?.items ?? []),
];

/**
 * The XP of a CR 0 creature is 0 or 10 (Appendix A): 10 when any of its
 * traits or actions deals damage, else 0.
 */
function xpFor(row: ChallengeRatingRow, stats: CreatureStats): number {
  if (row.xpWithDamage !== undefined && allActions(stats).some((a) => (a.damage ?? []).length > 0 || proseDamage(a).length > 0)) {
    return row.xpWithDamage;
  }
  return row.xp;
}

export function deriveCreature(stats: CreatureStats, tables: Tables): DerivedCreature {
  const mods = Object.fromEntries(
    tables.abilities.map((ability) => [ability, abilityMod(stats.abilities[ability])]),
  ) as Record<Ability, number>;
  const { row, next } = crRow(stats.cr, tables);
  const pb = row.pb;

  const initiativeBonus =
    mods.dex + pb * proficiencyMultiplier(stats.initiative?.proficiency) + (stats.initiative?.adjust ?? 0);

  const firstSize = stats.size[0];
  if (!firstSize) throw new Error('size is empty');
  const die = tables.sizes[firstSize].hitDie;
  const hpModifier = stats.hitDice * mods.con;
  const hp = {
    die,
    modifier: hpModifier,
    formula: withModifier(`${stats.hitDice}d${die}`, hpModifier),
    average: Math.max(1, Math.floor((stats.hitDice * (die + 1)) / 2) + hpModifier),
  };

  const saveProficiencies = new Set(stats.saveProficiencies ?? []);
  const saves = Object.fromEntries(
    tables.abilities.map((ability) => [ability, mods[ability] + (saveProficiencies.has(ability) ? pb : 0)]),
  ) as Record<Ability, number>;

  const skills: Record<string, number> = {};
  for (const [skill, value] of Object.entries(stats.skills ?? {})) {
    const ability = tables.skills[skill];
    if (!ability) throw new Error(`Unknown skill "${skill}"`);
    const { proficiency, adjust = 0 } = typeof value === 'string' ? { proficiency: value } : value;
    skills[skill] = mods[ability] + pb * proficiencyMultiplier(proficiency) + adjust;
  }

  const derived: DerivedCreature = {
    abilityMods: mods,
    pb,
    xp: xpFor(row, stats),
    initiative: { bonus: initiativeBonus, score: 10 + initiativeBonus },
    hp,
    saves,
    skills,
    passivePerception: 10 + (skills.perception ?? mods.wis),
    traits: (stats.traits ?? []).map((a) => deriveAction(a, pb, mods)),
    actions: (stats.actions ?? []).map((a) => deriveAction(a, pb, mods)),
    bonusActions: (stats.bonusActions ?? []).map((a) => deriveAction(a, pb, mods)),
    reactions: (stats.reactions ?? []).map((a) => deriveAction(a, pb, mods)),
    legendaryActions: { items: (stats.legendaryActions?.items ?? []).map((a) => deriveAction(a, pb, mods)) },
  };
  if (stats.lair && next) derived.xpInLair = next.xp;
  if (stats.spellcasting) {
    const { ability, adjust } = stats.spellcasting;
    derived.spellcasting = { dc: saveDc(pb, mods[ability], adjust), attackBonus: attackBonus(pb, mods[ability], adjust) };
  }
  return derived;
}

/**
 * The ability modifiers and saves of each stat block embedded in a spell or
 * magic item (docs/rulesets/dnd-5e-2024.md#items, docs/rulesets/dnd-5e-2024.md#spells). Everything else in one is authored as
 * printed. These blocks have no save proficiencies, so a save is the modifier.
 */
export function deriveStatBlocks(blocks: StatBlock[] | undefined, tables: Tables): { statBlocks?: DerivedStatBlock[] } {
  if (!blocks) return {};
  return {
    statBlocks: blocks.map((block) => {
      const mods = Object.fromEntries(
        tables.abilities.map((ability) => [ability, abilityMod(block.abilities[ability])]),
      ) as Record<Ability, number>;
      return { abilityMods: mods, saves: { ...mods } };
    }),
  };
}
