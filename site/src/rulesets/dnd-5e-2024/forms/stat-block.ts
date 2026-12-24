// The embedded stat block's model (docs/site/create.md#the-stat-block-editor), shared by spells and items. Each property
// of the `StatBlock` def is copied by name, so nothing rides along unseen and the round-trip test says what is lost.
import type { StatBlock } from '#rulesets/dnd-5e-2024/types.ts';
import { each, pick } from '#site/lib/create/pick.ts';

/** Every property of the schema's `StatBlock`. */
export const STAT_BLOCK_FIELDS = [
  'name', 'typeLine', 'ac', 'initiative', 'hp', 'speed', 'abilities', 'skills', 'vulnerabilities', 'resistances', 'immunities',
  'gear', 'senses', 'languages', 'cr', 'traits', 'actions', 'bonusActions', 'reactions',
] as const;

/** The stat block's lists of named items, in the order it prints them. */
export const STAT_BLOCK_LISTS = ['traits', 'actions', 'bonusActions', 'reactions'] as const;

/** The stat block's one-line fields, as printed. */
export const STAT_BLOCK_LINES = ['ac', 'initiative', 'hp', 'speed', 'skills', 'vulnerabilities', 'resistances', 'immunities', 'gear', 'senses', 'languages', 'cr'] as const;

/** Every property of one of a list's named items, as the schema's `StatBlockItem` lists them. */
export const STAT_BLOCK_ITEM_FIELDS = ['name', 'text'] as const;

/** A stat block opened for editing: each property of the schema and of its items, copied by name. */
export function pickStatBlock(block: unknown): StatBlock {
  const out = pick(block, STAT_BLOCK_FIELDS);
  for (const list of STAT_BLOCK_LISTS) if (list in out) out[list] = each(out[list], STAT_BLOCK_ITEM_FIELDS);
  return out as unknown as StatBlock;
}

/** The stat blocks of a stored `statBlocks` list, opened for editing. */
export const pickStatBlocks = (blocks: unknown): StatBlock[] | undefined => (Array.isArray(blocks) ? blocks.map(pickStatBlock) : undefined);

/** A new stat block: the required properties, at a middling Medium creature's scores. */
export const blankStatBlock = (): StatBlock => ({
  name: '',
  typeLine: 'Medium Beast, Unaligned',
  abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
});
