// The ruleset's balance targets (docs/rulesets.md#the-ruleset-module): this library's own numbers for
// creatures, spells, and magic items, read from balance.json.

import balanceJson from './balance.json' with { type: 'json' };
import { deriveCreature, diceAverage } from './derive.ts';
import type { Action, CreatureStats, DerivedAction, ItemStats, Tables } from './types.ts';

/** `[min, max]`, inclusive. */
export type Range = [number, number];

export interface CreatureTarget {
  cr: number;
  ac: Range;
  hp: Range;
  attackBonus: Range;
  /** Damage per round. */
  dpr: Range;
  saveDc: Range;
}

export interface DamageTarget {
  min: number;
  max: number;
  dice: string;
}

export interface SpellTarget {
  level: number;
  oneTarget: DamageTarget;
  area: DamageTarget;
  typicalArea: string;
}

export interface ItemTarget {
  rarity: 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary';
  flatBonus: number;
  /** The same bonus on armor, which sits a rarity higher. */
  armorBonus: number;
  /** The highest level of the spells it casts; 0 is a cantrip. */
  spellLevel: number;
  saveDc: number;
  spellAttack: number;
  extraDamage: string | null;
  charges: number;
  note?: string;
}

export interface Balance {
  creature: CreatureTarget[];
  spell: SpellTarget[];
  item: ItemTarget[];
}

export const balance = balanceJson as unknown as Balance;

// Estimators: pure functions of an entry's inputs and the balance targets. They suggest; nothing in
// the validator or the stored data depends on them.


const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const COUNT = `(\\d+|${Object.keys(NUMBER_WORDS).join('|')})`;
const countOf = (word: string): number => NUMBER_WORDS[word.toLowerCase()] ?? Number(word);

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A damaging action's average damage when it lands or the save fails, without conditional riders. */
const actionDamage = (derived: DerivedAction, action: Action): number =>
  derived.damage.reduce((sum, d, i) => sum + (action.damage?.[i]?.condition ? 0 : d.average), 0);

/** What an action contributes to a routine round: usable every round, so no recharge and no daily uses. */
const isRoutine = (action: Action): boolean => !action.recharge && !action.uses;

interface Attack {
  action: Action;
  derived: DerivedAction;
  damage: number;
}

/** The attacks a Multiattack's text names, with how many of each ("one Bite and two Claw attacks"). */
function multiattackCounts(text: string, attacks: Attack[]): { attack: Attack; count: number }[] {
  const best = attacks.reduce<Attack | undefined>((a, b) => (a && a.damage >= b.damage ? a : b), undefined);
  // "three attacks, using Bite or Claw in any combination": the count applies to the best of the named.
  const any = new RegExp(`\\b${COUNT}\\b (?:\\w+ )?attacks?,? using\\b`, 'i').exec(text);
  if (any) {
    const names = attacks.filter((a) => new RegExp(`\\b${escapeRegex(a.action.name)}\\b`, 'i').test(text));
    const pick = names.reduce<Attack | undefined>((a, b) => (a && a.damage >= b.damage ? a : b), undefined) ?? best;
    return pick ? [{ attack: pick, count: countOf(any[1]!) }] : [];
  }
  const named = attacks
    .map((attack) => {
      const name = escapeRegex(attack.action.name.toLowerCase());
      const match = new RegExp(`\\b${COUNT}\\b(?:(?!\\b${COUNT}\\b)[^.;])*?\\b${name}\\b`, 'i').exec(text);
      if (match) return { attack, count: countOf(match[1]!) };
      return new RegExp(`\\b${name}\\b`, 'i').test(text) ? { attack, count: 1 } : undefined;
    })
    .filter((x): x is { attack: Attack; count: number } => x !== undefined);
  if (named.length > 0) return named;
  const generic = new RegExp(`\\b${COUNT}\\b (?:\\w+ )?attacks?\\b`, 'i').exec(text);
  return generic && best ? [{ attack: best, count: countOf(generic[1]!) }] : [];
}

export interface CreatureDpr {
  /** Average damage of the routine round. */
  dpr: number;
  /** The kind of roll behind most of it. */
  kind: 'attack' | 'save' | 'none';
  /** The attack bonus or save DC of that roll. */
  roll?: number;
}

/**
 * Damage per round (rulesets/dnd-5e-2024/guidelines/creature.md "Meet the targets by choosing inputs"):
 * the Multiattack or the best action, plus the best bonus action usable every round. A recharge
 * action or a limited-use one doesn't count: the routine round is used.
 */
export function creatureDpr(stats: CreatureStats, tables: Tables): CreatureDpr {
  const derived = deriveCreature(stats, tables);
  const attacks = (list: Action[] | undefined, derivedList: DerivedAction[]): Attack[] =>
    (list ?? []).flatMap((action, i): Attack[] => {
      const d = derivedList[i]!;
      const damage = actionDamage(d, action);
      return action.kind !== 'other' && damage > 0 && isRoutine(action) ? [{ action, derived: d, damage }] : [];
    });
  const mainAttacks = attacks(stats.actions, derived.actions);
  const bonusAttacks = attacks(stats.bonusActions, derived.bonusActions);

  const rounds: { total: number; parts: { attack: Attack; count: number }[] }[] = [];
  const multiattack = (stats.actions ?? []).find((a) => a.kind === 'other' && /^multiattack/i.test(a.name));
  if (multiattack?.text) {
    const parts = multiattackCounts(multiattack.text, mainAttacks);
    rounds.push({ total: parts.reduce((s, p) => s + p.attack.damage * p.count, 0), parts });
  }
  for (const attack of mainAttacks) rounds.push({ total: attack.damage, parts: [{ attack, count: 1 }] });
  const bestBonus = bonusAttacks.reduce<Attack | undefined>((a, b) => (a && a.damage >= b.damage ? a : b), undefined);
  const main = rounds.reduce<(typeof rounds)[number] | undefined>((a, b) => (a && a.total >= b.total ? a : b), undefined);
  const parts = [...(main?.parts ?? []), ...(bestBonus ? [{ attack: bestBonus, count: 1 }] : [])];
  const legendary = Math.max(0, ...(stats.legendaryActions?.items ?? []).map((a, i) => (a.kind !== 'other' ? actionDamage(derived.legendaryActions.items[i]!, a) : 0)));
  const dpr = (main?.total ?? 0) + (bestBonus?.damage ?? 0) + legendary;
  if (dpr === 0) return { dpr: 0, kind: 'none' };

  const share = { attack: 0, save: 0 };
  for (const { attack, count } of parts) share[attack.action.kind === 'save' ? 'save' : 'attack'] += attack.damage * count;
  const kind = share.save > share.attack ? 'save' : 'attack';
  const lead = parts.filter((p) => (p.attack.action.kind === 'save') === (kind === 'save'))[0]?.attack;
  const roll = kind === 'save' ? lead?.derived.saveDc : lead?.derived.attackBonus;
  return roll === undefined ? { dpr, kind } : { dpr, kind, roll };
}

export type CreatureColumn = 'ac' | 'hp' | 'dpr' | 'attackBonus' | 'saveDc';

export interface CrEstimate {
  /** Challenge rating from AC and HP. */
  defensive: number;
  /** Challenge rating from damage per round and attack bonus or save DC; equal to `defensive` for a creature that deals no damage. */
  offensive: number;
  /** The average of the two, on a challenge-rating step. */
  cr: number;
  /** The columns that disagree with the chosen challenge rating, only when `cr` is more than one step from it. */
  flags: CreatureColumn[];
}


/** Where a value falls among the rows' minimums for a column, interpolated between neighbouring rows: a creature reaches a row by meeting its low end. */
function position(rows: CreatureTarget[], column: 'hp' | 'dpr', value: number): number {
  const mins = rows.map((row) => row[column][0]);
  const last = mins.length - 1;
  if (value <= mins[0]!) return 0;
  if (value >= mins[last]!) return last;
  const i = mins.findIndex((m, k) => m <= value && value < mins[k + 1]!);
  return i + (value - mins[i]!) / (mins[i + 1]! - mins[i]!);
}

/** How far a value is outside a row's range for a column, in points; 0 inside it. */
const outside = (row: CreatureTarget, column: CreatureColumn, value: number): number =>
  value < row[column][0] ? value - row[column][0] : value > row[column][1] ? value - row[column][1] : 0;

const clamp = (n: number, max: number): number => Math.min(max, Math.max(0, n));

/** Each point of AC, attack bonus, or save DC off the row moves the position by half a step. */
const POINTS_PER_STEP = 3;

/**
 * Challenge rating by the guideline's columns: HP sets the defensive position and AC off that
 * row shifts it, half a step a point; damage per round sets the offensive one, shifted the same
 * way by the attack bonus or save DC. The composite is their average, rounded to a step.
 */
export function estimateCr(stats: CreatureStats, balance: Balance, tables: Tables): CrEstimate {
  const rows = balance.creature;
  const last = rows.length - 1;
  const index = (cr: number): number => Math.max(0, rows.findIndex((r) => r.cr === cr));
  const rowAt = (at: number): CreatureTarget => rows[Math.round(at)]!;
  const hp = deriveCreature(stats, tables).hp.average;
  const hpAt = position(rows, 'hp', hp);
  const acShift = outside(rowAt(hpAt), 'ac', stats.ac.value) / POINTS_PER_STEP;
  const defensive = clamp(hpAt + acShift, last);

  const { dpr, kind, roll } = creatureDpr(stats, tables);
  let offensive = defensive;
  const parts: [CreatureColumn, number][] = [
    ['hp', hpAt],
    ['ac', clamp(hpAt + acShift, last)],
  ];
  if (kind !== 'none') {
    const column = kind === 'save' ? 'saveDc' : 'attackBonus';
    const dprAt = position(rows, 'dpr', dpr);
    const rollShift = roll === undefined ? 0 : outside(rowAt(dprAt), column, roll) / POINTS_PER_STEP;
    offensive = clamp(dprAt + rollShift, last);
    parts.push(['dpr', dprAt]);
    if (roll !== undefined) parts.push([column, offensive]);
  }
  const cr = Math.round((defensive + offensive) / 2);
  const chosen = index(stats.cr);
  const flags: CreatureColumn[] = [];
  if (Math.abs(cr - chosen) > 1) {
    for (const [column, at] of parts) if (Math.abs(at - chosen) > 1) flags.push(column);
  }
  return { defensive: rowAt(defensive).cr, offensive: rowAt(offensive).cr, cr: rows[cr]!.cr, flags };
}

export interface SpellHints {
  /** The damage dice at the spell's own level, such as `8d6`; several rolls are summed ("2d6+1d6"). */
  dice?: string;
  /** The spell hits an area or several targets. */
  area?: boolean;
  save?: boolean;
  attack?: boolean;
  /** How many targets; more than one reads as an area. */
  targets?: number;
  /** How many conditions the spell also imposes, or halves of Speed: each costs about a level of damage (guidelines/spell.md). */
  rider?: number;
  /** The damage repeats each turn, at about half the table's value per turn (guidelines/spell.md). */
  repeating?: boolean;
}

/**
 * Repeating damage counts this many times its single-turn value. The guideline's "about half the
 * table's value per turn" would be 2, which overshoots the SRD's own repeating spells.
 */
const REPEAT_WEIGHT = 1.4;

const diceTotal = (dice: string): number =>
  dice
    .split('+')
    .map((d) => d.trim())
    .reduce((sum, d) => sum + (/^\d+$/.test(d) ? Number(d) : diceAverage(d)), 0);

/**
 * The level whose damage target is nearest the spell's average damage, or `null` for a spell
 * without damage. An area spell is compared with the area column. A rider adds a level and
 * repeating damage counts double, the guideline's own discounts run backwards.
 */
export function estimateSpellLevel(hints: SpellHints, balance: Balance): number | null {
  if (!hints.dice) return null;
  const damage = diceTotal(hints.dice) * (hints.repeating ? REPEAT_WEIGHT : 1);
  const column = hints.area || (hints.targets ?? 1) > 1 ? 'area' : 'oneTarget';
  const distance = (row: SpellTarget): number => {
    const { min, max } = row[column];
    return damage < min ? min - damage : damage > max ? damage - max : 0;
  };
  const centre = (row: SpellTarget): number => (row[column].min + row[column].max) / 2;
  const level = balance.spell.reduce((best, row) =>
    distance(row) < distance(best) || (distance(row) === distance(best) && Math.abs(centre(row) - damage) < Math.abs(centre(best) - damage))
      ? row
      : best,
  ).level;
  return Math.min(level + (hints.rider ?? 0), balance.spell.length - 1);
}

export interface ItemHints {
  /** The flat bonus to attack rolls, AC, or saves. */
  flatBonus?: number;
  /** Extra damage dice on a hit, such as `1d6`. */
  extraDamage?: string;
}

export type Rarity = ItemTarget['rarity'];

export interface RarityEstimate {
  rarity: Rarity;
  /** True when the item states none of the numbers the table has columns for, so `rarity` is the table's middle row. */
  fallback: boolean;
}

/** The bonuses of the Rules data that the flat bonus columns are about. */
const FLAT_BONUSES: readonly string[] = ['ac-bonus', 'attack-bonus', 'damage-bonus', 'save-bonus'];

/** Armor other than a shield, whose bonus has a column of its own. */
const isArmor = (stats: ItemStats): boolean =>
  stats.category === 'armor' && ![...(stats.baseItem?.oneOf ?? []), ...(stats.baseItem?.any ?? [])].some((r) => /\/shields?$/.test(r.ref ?? ''));

/** An item's flat bonus: the largest the Rules data gives, or else the one its text states. */
export const flatBonus = (stats: ItemStats, hints: ItemHints): number | undefined =>
  Math.max(0, ...(stats.modifiers ?? []).flatMap((m) => (FLAT_BONUSES.includes(m.kind) && typeof m.value === 'number' ? [m.value] : []))) || hints.flatBonus;

/**
 * The lowest rarity whose row covers each of the item's numbers, and the highest of those:
 * charges, the highest spell level it casts (`spellLevel` looks a ref up), a spell's save DC or
 * attack bonus, a flat bonus (the Rules data's, or else the text's; armor has its own column), and extra damage. An item with none of them is a utility item,
 * whose rarity the table can't tell, so it gets the middle row and `fallback` is set.
 */
export function estimateRarity(
  stats: ItemStats,
  hints: ItemHints,
  balance: Balance,
  spellLevel: (ref: string) => number | undefined,
): RarityEstimate {
  const rows = balance.item;
  const covering = (covers: (row: ItemTarget) => boolean): number => {
    const i = rows.findIndex(covers);
    return i < 0 ? rows.length - 1 : i;
  };
  const found: number[] = [];
  const charges = typeof stats.charges?.max === 'number' ? stats.charges.max : undefined;
  if (charges !== undefined) found.push(covering((r) => r.charges >= charges));
  let highest: number | undefined;
  for (const { spell, saveDc, attackBonus } of stats.spells ?? []) {
    if (typeof spell !== 'string') {
      const level = spellLevel(spell.ref);
      if (level !== undefined) highest = Math.max(highest ?? 0, level);
    }
    if (saveDc !== undefined) found.push(covering((r) => r.saveDc >= saveDc));
    if (attackBonus !== undefined) found.push(covering((r) => r.spellAttack >= attackBonus));
  }
  if (highest !== undefined) found.push(covering((r) => r.spellLevel >= highest!));
  const bonus = flatBonus(stats, hints);
  if (bonus) {
    const column = isArmor(stats) ? 'armorBonus' : 'flatBonus';
    found.push(covering((r) => r[column] >= bonus));
  }
  if (hints.extraDamage) {
    const damage = diceTotal(hints.extraDamage);
    found.push(covering((r) => r.extraDamage !== null && diceTotal(r.extraDamage) >= damage));
  }
  if (found.length === 0) return { rarity: rows[Math.floor(rows.length / 2)]!.rarity, fallback: true };
  return { rarity: rows[Math.max(...found)]!.rarity, fallback: false };
}
