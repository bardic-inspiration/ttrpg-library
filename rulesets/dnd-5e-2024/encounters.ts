// Encounter checks a JSON schema can't express (docs/rulesets/dnd-5e-2024.md#encounters, docs/rulesets/dnd-5e-2024.md#consistency-checks).
// The parts' shapes are the schema's (docs/content-model.md#arrangements); refs, zones included,
// resolve by the ref check (docs/content-model.md#references). Difficulty (docs/rulesets/dnd-5e-2024.md#encounter-difficulty)
// is derived here: the encounter's XP from its creatures; a party's budgets are `difficulty.ts`'s.

import type { Issue, LinkedLibrary } from '../module.ts';
import { deriveCreature } from './derive.ts';
import { DIFFICULTIES } from './difficulty.ts';
import type { CreatureStats, DerivedCreaturePart, DerivedEncounter, Difficulty, EncounterStats, Part, SpawnRow, Tables, XpSpan } from './types.ts';

/** A count's lowest, average, and highest roll; a fixed count is all three. */
export function countSpan(count: number | string): XpSpan {
  if (typeof count === 'number') return { min: count, average: count, max: count };
  const match = /^(\d+)d(\d+)([+-]\d+)?$/.exec(count);
  if (!match) throw new Error(`encounter: ${count} isn't a dice count`);
  const dice = Number(match[1]);
  const faces = Number(match[2]);
  const modifier = Number(match[3] ?? 0);
  return { min: dice + modifier, average: (dice * (faces + 1)) / 2 + modifier, max: dice * faces + modifier };
}

/** The lowest a dice count can roll: one per die, plus its modifier. */
export const lowestCount = (count: number | string): number => countSpan(count).min;

/** f(Roster) × E: each creature's XP by its CR times its count, summed, times the multiplier, as a span. */
function rosterXp(lines: { ref: string; count: number | string }[], multiplier: number, xpOf: (ref: string) => number): XpSpan {
  const sum = { min: 0, average: 0, max: 0 };
  for (const line of lines) {
    const xp = xpOf(line.ref);
    const span = countSpan(line.count);
    sum.min += xp * span.min;
    sum.average += xp * span.average;
    sum.max += xp * span.max;
  }
  return { min: sum.min * multiplier, average: sum.average * multiplier, max: sum.max * multiplier };
}

/**
 * The encounter's side of difficulty: E, and for each roster or spawn table in page order f(part) × E, a
 * spawn table's by row with the span of the rows. The encounter's XP is `baseXp` plus those. A creature's
 * XP is the one its own derivation gives for its CR. Its creature types are its creatures', each once, in
 * page order (a spawn table's rows in difficulty order), for the Library's facet (docs/site.md#type-registry).
 */
export function deriveEncounterLinked(stats: EncounterStats, library: LinkedLibrary, tables: Tables): DerivedEncounter {
  const multiplier = stats.environment?.multiplier ?? 1;
  const creature = (ref: string) => {
    const found = library.resolve(ref);
    if (!found) throw new Error(`encounter: ${ref} doesn't resolve`);
    return found.stats as CreatureStats;
  };
  const xpOf = (ref: string) => deriveCreature(creature(ref), tables).xp;
  const parts: DerivedCreaturePart[] = [];
  const types: string[] = [];
  stats.parts.forEach((part, at) => {
    if (part.part === 'roster') {
      const { min, max } = rosterXp(part.creatures, multiplier, xpOf);
      parts.push({ at, xp: { min, max } });
      types.push(...part.creatures.map((line) => creature(line.ref).creatureType));
    } else if (part.part === 'spawn-table') {
      const rows: Partial<Record<Difficulty, XpSpan>> = {};
      for (const d of DIFFICULTIES) {
        const row = part.rows[d];
        if (row) {
          rows[d] = rosterXp(row.creatures, multiplier, xpOf);
          types.push(...row.creatures.map((line) => creature(line.ref).creatureType));
        }
      }
      const spans = Object.values(rows);
      const xp = spans.length === 0 ? { min: 0, max: 0 } : { min: Math.min(...spans.map((s) => s.min)), max: Math.max(...spans.map((s) => s.max)) };
      parts.push({ at, xp, rows });
    }
  });
  const base = stats.baseXp ?? 0;
  const xp = { min: base + parts.reduce((sum, p) => sum + p.xp.min, 0), max: base + parts.reduce((sum, p) => sum + p.xp.max, 0) };
  return { multiplier, xp, parts, creatureTypes: [...new Set(types)] };
}

/** A spawn table's ranges fit its roll, dice counts roll at least 1, and E isn't 1 (a warning otherwise). */
export function checkEncounter(stats: EncounterStats): Issue[] {
  const issues: Issue[] = [];
  if (stats.environment) {
    const { multiplier } = stats.environment;
    if (multiplier === 1) {
      issues.push({ level: 'error', path: 'stats.environment.multiplier', message: 'a multiplier of 1 changes nothing; leave `environment` out' });
    } else {
      issues.push({ level: 'warning', path: 'stats.environment.multiplier', message: `the environment multiplies the encounter's XP by ${multiplier}; confirm the deviation` });
    }
  }
  stats.parts.forEach((part, i) => {
    if (part.part === 'spawn-table') issues.push(...checkSpawnTable(`stats.parts[${i}]`, part.roll, part.rows));
  });
  return issues;
}

function checkSpawnTable(at: string, roll: string | undefined, rows: Partial<Record<Difficulty, SpawnRow>>): Issue[] {
  const issues: Issue[] = [];
  const present = DIFFICULTIES.filter((d) => rows[d]);
  for (const d of present) {
    rows[d]!.creatures.forEach((line, j) => {
      if (lowestCount(line.count) < 1) {
        issues.push({ level: 'error', path: `${at}.rows.${d}.creatures[${j}].count`, message: `${line.count} can roll ${lowestCount(line.count)}; a count is at least 1` });
      }
    });
  }
  if (roll === undefined) {
    for (const d of present) {
      if (rows[d]!.range) issues.push({ level: 'error', path: `${at}.rows.${d}.range`, message: 'a range needs the table\'s `roll`, the die it\'s on' });
    }
    return issues;
  }
  const faces = Number(roll.slice('1d'.length));
  const before = issues.length;
  const picks = new Map<number, Difficulty>();
  for (const d of present) {
    const range = rows[d]!.range;
    const path = `${at}.rows.${d}.range`;
    if (!range) {
      issues.push({ level: 'error', path: `${at}.rows.${d}`, message: `the table rolls ${roll}, so every row has a range on it` });
      continue;
    }
    if (range.min > range.max || range.max > faces) {
      issues.push({ level: 'error', path, message: `${range.min}–${range.max} isn't a range of faces on ${roll} (1–${faces})` });
      continue;
    }
    for (let face = range.min; face <= range.max; face++) {
      const taken = picks.get(face);
      if (taken) issues.push({ level: 'error', path, message: `${face} on ${roll} already picks the ${taken} row` });
      else picks.set(face, d);
    }
  }
  if (issues.length === before) {
    const missing = Array.from({ length: faces }, (_, f) => f + 1).filter((f) => !picks.has(f));
    if (missing.length > 0) issues.push({ level: 'error', path: `${at}.rows`, message: `no row's range covers ${missing.join(', ')} on ${roll}; the ranges cover every face` });
  }
  return issues;
}
