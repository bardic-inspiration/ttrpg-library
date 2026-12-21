// The create page's suggestions (docs/site/create.md#suggestions): chips from the estimators, percentiles among the
// library's own entries, and the nearest neighbours. Pure functions of the draft's numbers, the balance targets, and the
// calibration rows; nothing here changes a value.
import { name as vocabularyWord } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import {
  creatureDpr,
  estimateCr,
  estimateRarity,
  estimateSpellLevel,
  type Balance,
  type CreatureColumn,
  type ItemHints,
  type SpellHints,
} from '#rulesets/dnd-5e-2024/balance.ts';
import { deriveCreature, diceAverage } from '#rulesets/dnd-5e-2024/derive.ts';
import { itemHints, spellHints } from '#rulesets/dnd-5e-2024/hints.ts';
import type { CreatureStats, ItemStats, SpellStats, Tables } from '#rulesets/dnd-5e-2024/types.ts';

/** A calibration row (`data/<ruleset>/calibration/<type>.json`). */
export type Row = { id: string; name: string; official: boolean } & Record<string, unknown>;

export interface SuggestionChip {
  /** Stable for a draft, so a dismissal holds: the field and what it disagrees with. */
  id: string;
  /** The form field the chip sits beside. */
  field: string;
  /** What the chip is about; `components/create/suggestion-text.ts` words it. */
  kind: 'column' | 'level' | 'rarity';
  /** The numbers behind it: the target, the draft's own, and what they read as. */
  facts: { column?: CreatureColumn; target: string; actual: string; estimate: string; chosen: string };
}

export const COLUMN_LABEL: Record<CreatureColumn, string> = { ac: 'AC', hp: 'HP', dpr: 'Damage per round', attackBonus: 'Attack bonus', saveDc: 'Save DC' };
const CR_LABELS: Record<number, string> = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' };
export const crLabel = (cr: number): string => CR_LABELS[cr] ?? String(cr);
const span = ([min, max]: [number, number]): string => (min === max ? String(min) : `${min}–${max}`);

/** The numbers a creature's CR columns are measured on. */
export function creatureNumbers(stats: CreatureStats, tables: Tables): Record<CreatureColumn, number | undefined> {
  const { dpr, kind, roll } = creatureDpr(stats, tables);
  return {
    ac: stats.ac.value,
    hp: deriveCreature(stats, tables).hp.average,
    dpr: kind === 'none' ? undefined : dpr,
    attackBonus: kind === 'attack' ? roll : undefined,
    saveDc: kind === 'save' ? roll : undefined,
  };
}

/** A chip for each column that disagrees with the chosen CR, only where `estimateCr` flags it. */
export function creatureChips(stats: CreatureStats, balance: Balance, tables: Tables): SuggestionChip[] {
  const target = balance.creature.find((row) => row.cr === stats.cr);
  if (!target) return [];
  const estimate = estimateCr(stats, balance, tables);
  const numbers = creatureNumbers(stats, tables);
  return estimate.flags.map((column) => ({
    id: `cr:${column}`,
    field: column,
    kind: 'column',
    facts: { column, target: span(target[column]), actual: String(numbers[column] ?? 'none'), estimate: crLabel(estimate.cr), chosen: crLabel(stats.cr) },
  }));
}

/** A chip when the level the damage reads as is more than 1 from the chosen one. */
export function levelChips(level: number, hints: SpellHints, balance: Balance): SuggestionChip[] {
  const estimate = estimateSpellLevel(hints, balance);
  if (estimate === null || Math.abs(estimate - level) <= 1) return [];
  const target = balance.spell.find((row) => row.level === estimate)!;
  const column = hints.area || (hints.targets ?? 1) > 1 ? target.area : target.oneTarget;
  return [
    {
      id: 'spell:level',
      field: 'level',
      kind: 'level',
      facts: { target: `${column.min}–${column.max}`, actual: hints.dice ?? '', estimate: String(estimate), chosen: String(level) },
    },
  ];
}

/** A chip when the rarity the numbers read as is more than 1 step from the chosen one. */
export function rarityChips(stats: ItemStats, hints: ItemHints, balance: Balance, spellLevel: (ref: string) => number | undefined): SuggestionChip[] {
  const order = balance.item.map((row) => row.rarity as string);
  const chosen = order.indexOf(stats.rarity);
  if (chosen < 0) return [];
  const { rarity, fallback } = estimateRarity(stats, hints, balance, spellLevel);
  if (fallback || Math.abs(order.indexOf(rarity) - chosen) <= 1) return [];
  return [
    {
      id: 'item:rarity',
      field: 'rarity',
      kind: 'rarity',
      facts: { target: rarity, actual: stats.rarity, estimate: rarity, chosen: stats.rarity },
    },
  ];
}

export interface Percentile {
  /** 0 to 100: the share of peers below the value, ties counting half. */
  percentile: number;
  /** Each peer's value, sorted, for the dot strip. */
  values: number[];
  peers: number;
}

/** Peers need this many to say anything about where a value sits. */
export const MIN_PEERS = 3;

/** Where `value` falls among `rows` that satisfy `same`, leaving out the rows named in `exclude`. */
export function percentileOf(rows: Row[], same: (row: Row) => boolean, field: string | ((row: Row) => number | undefined), value: number, exclude: readonly string[] = []): Percentile | undefined {
  const read = typeof field === 'function' ? field : (row: Row) => (typeof row[field] === 'number' ? (row[field] as number) : undefined);
  const values = rows
    .filter((row) => same(row) && !exclude.includes(row.id))
    .flatMap((row) => read(row) ?? [])
    .sort((a, b) => a - b);
  if (values.length < MIN_PEERS) return undefined;
  const below = values.filter((v) => v < value).length;
  const equal = values.filter((v) => v === value).length;
  return { percentile: Math.round(((below + equal / 2) / values.length) * 100), values, peers: values.length };
}

const ordinal = (n: number): string => {
  const tail = n % 100;
  const suffix = tail >= 11 && tail <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
};

/** "HP 94 · 30th percentile at CR 5". */
export const percentileText = (label: string, value: number, p: Percentile, group: string): string => `${label} ${value} · ${ordinal(p.percentile)} percentile ${group}`;

export interface Neighbour {
  row: Row;
  /** The row's numbers beside the draft's, with the ones that differ marked. */
  facts: { label: string; value: string; differs: boolean }[];
}

/** What orders a type's rows by nearness: smaller is nearer. */
export type Distance = (row: Row) => number;

/** The `count` rows nearest by `distance`, leaving out `exclude`; ties keep the library's order. */
export function nearest(rows: Row[], distance: Distance, exclude: readonly string[] = [], count = 3): Row[] {
  return rows
    .filter((row) => !exclude.includes(row.id))
    .map((row, at) => ({ row, at, d: distance(row) }))
    .sort((a, b) => a.d - b.d || a.at - b.at)
    .slice(0, count)
    .map((n) => n.row);
}

export interface Draftful {
  /** The draft's numbers by calibration column. */
  numbers: Record<string, number | string | undefined>;
  /** Columns the distance reads, most significant first, each with its scale. */
  distance: Distance;
  facts: { label: string; column: string; show?: (value: unknown) => string }[];
}

/** A neighbour's facts, with those that differ from the draft's own marked. */
export function neighbour(row: Row, draftful: Draftful): Neighbour {
  return {
    row,
    facts: draftful.facts.map(({ label, column, show }) => {
      const theirs = row[column];
      return { label, value: show ? show(theirs) : String(theirs ?? '—'), differs: theirs !== draftful.numbers[column] };
    }),
  };
}

const rarityOrder = (balance: Balance): string[] => balance.item.map((row) => row.rarity as string);

/** A creature's neighbours: nearest challenge rating, then nearest HP. */
export function creatureNeighbourhood(stats: CreatureStats, tables: Tables, rows: Row[], exclude: readonly string[]): Neighbour[] {
  const numbers = creatureNumbers(stats, tables);
  const draftful: Draftful = {
    numbers: { cr: stats.cr, ac: numbers.ac, hp: numbers.hp, dpr: numbers.dpr },
    distance: (row) => Math.abs(Math.log2(((row.cr as number) || 0.0625) / (stats.cr || 0.0625))) * 1000 + Math.abs((row.hp as number) - (numbers.hp ?? 0)),
    facts: [
      { label: 'CR', column: 'cr', show: (v) => crLabel(v as number) },
      { label: 'AC', column: 'ac' },
      { label: 'HP', column: 'hp' },
      { label: 'Damage', column: 'dpr' },
    ],
  };
  return nearest(rows, draftful.distance, exclude).map((row) => neighbour(row, draftful));
}

/** A spell's neighbours: same level first, then same school. */
export function spellNeighbourhood(stats: { level: number; school: string }, rows: Row[], exclude: readonly string[]): Neighbour[] {
  const draftful: Draftful = {
    numbers: { level: stats.level, school: stats.school },
    distance: (row) => Math.abs((row.level as number) - stats.level) * 10 + (row.school === stats.school ? 0 : 1),
    facts: [
      { label: 'Level', column: 'level' },
      { label: 'School', column: 'school', show: (v) => vocabularyWord('school', v as string) },
    ],
  };
  return nearest(rows, draftful.distance, exclude).map((row) => neighbour(row, draftful));
}

/** An item's neighbours: same category first, then nearest rarity. */
export function itemNeighbourhood(stats: ItemStats, balance: Balance, rows: Row[], exclude: readonly string[]): Neighbour[] {
  const order = rarityOrder(balance);
  const at = order.indexOf(stats.rarity);
  const draftful: Draftful = {
    numbers: { rarity: stats.rarity, category: stats.category },
    distance: (row) => (row.category === stats.category ? 0 : 100) + Math.abs(order.indexOf(row.rarity as string) - at),
    facts: [
      { label: 'Rarity', column: 'rarity', show: (v) => vocabularyWord('rarity', v as string) },
      { label: 'Category', column: 'category', show: (v) => vocabularyWord('itemCategory', v as string) },
    ],
  };
  return nearest(rows, draftful.distance, exclude).map((row) => neighbour(row, draftful));
}

/** The average of a spell row's damage dice ("8d6", or "2d6+1d6" summed), when it has any. */
export function spellRowDamage(row: Row): number | undefined {
  const dice = (row.damageHints as { dice?: string } | undefined)?.dice;
  if (!dice) return undefined;
  return dice.split('+').reduce((sum, d) => sum + (/^\d+$/.test(d.trim()) ? Number(d) : diceAverage(d.trim())), 0);
}

/** A spell's average damage as the hints give it. */
export const spellDamage = (hints: SpellHints): number | undefined => (hints.dice ? spellRowDamage({ id: '', name: '', official: false, damageHints: { dice: hints.dice } }) : undefined);

export interface FieldSuggestion {
  chips: SuggestionChip[];
  /** Where the field's value falls among the library's entries at the same CR, level, or rarity. */
  percentile?: { text: string; value: number; result: Percentile };
}

export interface SuggestionContext {
  balance: Balance;
  tables?: Tables;
  /** Each type's calibration rows. */
  rows: Record<string, Row[]>;
  /** Ids the draft must not count itself against: the entry it was opened from, and its own. */
  exclude: readonly string[];
}

export interface Suggestions {
  fields: Record<string, FieldSuggestion>;
  neighbours: Neighbour[];
}

const NONE: Suggestions = { fields: {}, neighbours: [] };

/** The suggestions for a draft's stats: chips and percentiles by field, and the nearest library entries. */
export function suggestionsFor(type: string, stats: unknown, ctx: SuggestionContext): Suggestions {
  const { balance, tables, rows, exclude } = ctx;
  const fields: Record<string, FieldSuggestion> = {};
  const add = (field: string, chips: SuggestionChip[], percentile?: FieldSuggestion['percentile']): void => {
    const entry = fields[field] ?? { chips: [] };
    entry.chips.push(...chips);
    if (percentile) entry.percentile = percentile;
    fields[field] = entry;
  };
  if (type === 'creature' && tables) {
    const creature = stats as CreatureStats;
    const own = rows.creature ?? [];
    for (const chip of creatureChips(creature, balance, tables)) add(chip.field, [chip]);
    const numbers = creatureNumbers(creature, tables);
    for (const [column, value] of Object.entries(numbers) as [CreatureColumn, number | undefined][]) {
      if (value === undefined) continue;
      const result = percentileOf(own, (row) => row.cr === creature.cr, column, value, exclude);
      if (result) add(column, [], { text: percentileText(COLUMN_LABEL[column], value, result, `at CR ${crLabel(creature.cr)}`), value, result });
    }
    return { fields, neighbours: creatureNeighbourhood(creature, tables, own, exclude) };
  }
  if (type === 'spell') {
    const spell = stats as SpellStats;
    const own = rows.spell ?? [];
    const hints = spellHints(spell);
    add('level', levelChips(spell.level, hints, balance));
    const damage = spellDamage(hints);
    if (damage !== undefined) {
      const result = percentileOf(own, (row) => row.level === spell.level, spellRowDamage, damage, exclude);
      if (result) add('level', [], { text: percentileText('Damage', damage, result, `at level ${spell.level}`), value: damage, result });
    }
    return { fields, neighbours: spellNeighbourhood(spell, own, exclude) };
  }
  if (type === 'item') {
    const item = stats as ItemStats;
    const own = rows.item ?? [];
    const levels = new Map((rows.spell ?? []).map((row) => [`spell/${row.id}`, row.level as number]));
    add('rarity', rarityChips(item, itemHints(item), balance, (ref) => levels.get(ref)));
    if (typeof item.charges?.max === 'number') {
      const result = percentileOf(own, (row) => row.rarity === item.rarity, 'charges', item.charges.max, exclude);
      if (result) add('rarity', [], { text: percentileText('Charges', item.charges.max, result, `at ${item.rarity.replace('-', ' ')}`), value: item.charges.max, result });
    }
    return { fields, neighbours: itemNeighbourhood(item, balance, own, exclude) };
  }
  return NONE;
}
