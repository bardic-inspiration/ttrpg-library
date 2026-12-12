// The encounter page's difficulty section (docs/site/templates.md#difficulty-calculator): the lines it shows
// without JavaScript, the encounter's XP and E, and the calculator island's props. It formats the
// derived values (docs/rulesets/dnd-5e-2024.md#encounter-difficulty); it never computes them.

import tables from '#rulesets/dnd-5e-2024/tables.json' with { type: 'json' };
import { DIFFICULTIES } from '#rulesets/dnd-5e-2024/difficulty.ts';
import type { Budget, DerivedEncounter, DifficultyResult, EncounterStats } from '#rulesets/dnd-5e-2024/types.ts';
import type { DifficultyCalculatorProps, EncounterXp } from '../encounter/DifficultyCalculator.tsx';
import { byDifficulty, creaturePartLabels } from './arrangement.ts';
import type { PartyCharacter } from './party.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { name, sayText } from './wording.ts';

/** Whether an entry's page holds the difficulty calculator: an encounter's does. */
export const hasCalculator = (entry: { ruleset: string; type: string }): boolean => entry.ruleset === 'dnd-5e-2024' && entry.type === 'encounter';

const RESULTS: readonly DifficultyResult[] = [...DIFFICULTIES, 'beyond-high'];

/** Whole XP with thousands separators; the derived values aren't rounded. */
const whole = (xp: number): string => Math.round(xp).toLocaleString('en-US');

/** E as the page says it: "×1.25 (note)", or "×1" without a note. */
export function environmentText(stats: EncounterStats | undefined, derived: DerivedEncounter): string {
  const multiplier = String(derived.multiplier);
  const note = stats?.environment?.note;
  return note ? sayText('encounter.multiplierWithNote', { multiplier, note }) : sayText('encounter.multiplier', { multiplier });
}

/** The section's lines without JavaScript: the encounter's total XP, its base XP and E when set. */
export function difficultyLines(stats: EncounterStats, derived: DerivedEncounter): PropertyLine[] {
  const { min, max } = derived.xp;
  const xp = min === max ? sayText('encounter.xp', { xp: whole(min) }) : sayText('encounter.xpSpan', { min: whole(min), max: whole(max) });
  return [
    { label: 'XP', value: xp },
    ...(stats.baseXp !== undefined ? [{ label: 'Base XP', value: sayText('encounter.baseXp', { xp: whole(stats.baseXp) }) }] : []),
    ...(stats.environment ? [{ label: 'Environment', value: environmentText(stats, derived) }] : []),
  ];
}

/** The library's characters, by name, as the party can take them: each one's total level. */
export function partyCharacters(loaded: { entry: { ruleset: string; type: string; id: string; name: string }; derived: Record<string, unknown> }[]): PartyCharacter[] {
  return loaded
    .filter(({ entry }) => entry.ruleset === 'dnd-5e-2024' && entry.type === 'character')
    .map(({ entry, derived }) => ({ id: entry.id, name: entry.name, level: Number(derived.level) }))
    .filter((c) => Number.isInteger(c.level) && c.level >= 1)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The calculator's props: the budget table, the encounter's side with E, the difficulties' names, and the characters on offer. */
export function calculatorProps(
  derived: DerivedEncounter,
  stats?: EncounterStats,
  characters: PartyCharacter[] = [],
): Omit<DifficultyCalculatorProps, 'level' | 'ready'> {
  const names = stats ? creaturePartLabels(stats.parts) : new Map<number, string>();
  const encounter: EncounterXp = {
    parts: derived.parts.map((part) => ({
      label: names.get(part.at) ?? sayText('part.heading.roster'),
      xp: part.xp,
      ...(part.rows ? { rows: byDifficulty(part.rows).map(({ difficulty, row }) => ({ difficulty, xp: row })) } : {}),
    })),
    total: derived.xp,
    totalLabel: sayText('encounter.totalXp'),
  };
  const labels = Object.fromEntries(RESULTS.map((r) => [r, name('difficulty', r)])) as Record<DifficultyResult, string>;
  return { budgets: tables.xpBudgetPerCharacter as Budget[], encounter, environment: environmentText(stats, derived), labels, characters };
}
