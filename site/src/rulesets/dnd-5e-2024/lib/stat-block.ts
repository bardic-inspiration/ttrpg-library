// Display lines for a stat block embedded in a spell or magic item
// (docs/rulesets/dnd-5e-2024.md#embedded-stat-blocks, docs/site/templates.md#templates). Its lines are authored as printed, so they display as
// written; only the ability modifiers and saves come from the ruleset module.

import { ACTION_LISTS, type StatBlock } from '#rulesets/dnd-5e-2024/types.ts';
import type { ActionBlock } from './creature.ts';
import { present } from '#site/lib/entries/display.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';

/** The ability table's rows, as a creature's are. */
export { abilityRows } from './creature.ts';

/** The lines above the ability table, each with its label. */
export const CORE_LINES = [
  ['ac', 'AC'],
  ['initiative', 'Initiative'],
  ['hp', 'HP'],
  ['speed', 'Speed'],
] as const;

/** The lines below the ability table, each with its label. */
export const DETAIL_LINES = [
  ['skills', 'Skills'],
  ['vulnerabilities', 'Vulnerabilities'],
  ['resistances', 'Resistances'],
  ['immunities', 'Immunities'],
  ['gear', 'Gear'],
  ['senses', 'Senses'],
  ['languages', 'Languages'],
  ['cr', 'CR'],
] as const;

/** The title of each list of named blocks, a creature's and an embedded stat block's alike. */
export const LIST_TITLES: Record<(typeof ACTION_LISTS)[number], string> = { traits: 'Traits', actions: 'Actions', bonusActions: 'Bonus Actions', reactions: 'Reactions' };

/** The labeled lines of `keys` that the block has, in order (docs/content-model.md#situational-fields). */
const lines = (block: StatBlock, keys: readonly (readonly [keyof StatBlock, string])[]): PropertyLine[] =>
  keys.flatMap(([key, label]) => {
    const value = block[key];
    return present(value) && typeof value === 'string' ? [{ label, value }] : [];
  });

/** AC, Initiative, HP, and Speed: the lines above the ability table. */
export const coreLines = (block: StatBlock): PropertyLine[] => lines(block, CORE_LINES);

/** The lines below the ability table. */
export const detailLines = (block: StatBlock): PropertyLine[] => lines(block, DETAIL_LINES);

/** Traits, Actions, Bonus Actions, and Reactions that the block has, each as named blocks of text. */
export const itemSections = (block: StatBlock): { title: string; items: ActionBlock[] }[] =>
  ACTION_LISTS.flatMap((list) => {
    const items = block[list];
    return present(items) ? [{ title: LIST_TITLES[list], items: items.map(({ name, text }) => ({ name, body: text })) }] : [];
  });
