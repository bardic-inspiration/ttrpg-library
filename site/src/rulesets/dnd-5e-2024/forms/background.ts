// The background create form (docs/site/create.md#the-background-form). The draft's `stats` is the
// background's stored stats, every property of `background.schema.json` copied by name: a property
// the model doesn't list is lost, and the round-trip test over every library background says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { BackgroundStats, StartingItem, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import BackgroundSheet from './background-sheet.tsx';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';
import { each, pick } from '#site/lib/create/pick.ts';
import { draftEntry, entryDraft, envelopeControl } from './envelope.ts';

/** Every property of the background's stats, as `background.schema.json` lists them. */
export const BACKGROUND_FIELDS = ['abilities', 'feat', 'skills', 'tool', 'equipment'] as const;

/** Every property of `stats.feat`, as `common.schema.json#/$defs/FeatRef` lists them. */
export const BACKGROUND_FEAT_FIELDS = ['ref', 'note'] as const;

/** Every property of `stats.tool`, as `background.schema.json` lists them. */
export const BACKGROUND_TOOL_FIELDS = ['ref', 'note', 'choose'] as const;

/** Every property of one starting-equipment option, as `common.schema.json#/$defs/StartingOption` lists them. */
export const STARTING_OPTION_FIELDS = ['items', 'gp'] as const;

/** Every property of one starting-equipment ref item, as `common.schema.json#/$defs/StartingItem` lists them. */
export const STARTING_ITEM_FIELDS = ['ref', 'count', 'note'] as const;

/** A new background's stats: empty picks and two starting-equipment options (A and B). */
export const blankBackground = (): BackgroundStats => ({
  abilities: [],
  feat: { ref: '' },
  skills: [],
  tool: { ref: '' },
  equipment: [{ items: [] }, { gp: 50 }],
});

const pickStartingItem = (value: unknown): StartingItem => (typeof value === 'string' ? value : pick(value, STARTING_ITEM_FIELDS));

/** The starting-equipment options of a background or class, each property copied by name. */
export function pickEquipment(value: unknown): StartingOption[] {
  const options = each<StartingOption>(value, STARTING_OPTION_FIELDS);
  if (Array.isArray(options)) for (const option of options) if (Array.isArray(option.items)) option.items = option.items.map(pickStartingItem);
  return options;
}

export function toDraft(entry: Entry): Draft {
  const stats = pick<BackgroundStats>(entry.stats, BACKGROUND_FIELDS);
  if ('feat' in stats) stats.feat = pick(stats.feat, BACKGROUND_FEAT_FIELDS);
  if ('tool' in stats) stats.tool = pick(stats.tool, BACKGROUND_TOOL_FIELDS);
  if ('equipment' in stats) stats.equipment = pickEquipment(stats.equipment);
  return entryDraft(entry, stats);
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  return draftEntry(draft, meta, prune(draft.stats) ?? {});
}

/** A feat ref the schema takes. */
const FEAT_REF = /^feat\/[a-z0-9]+(-[a-z0-9]+)*$/;

/** The library entry the form's checks read: the feat, which must be an origin feat. */
export function links(draft: Draft): string[] {
  const ref = (draft.stats as Partial<BackgroundStats> | undefined)?.feat?.ref;
  return ref && FEAT_REF.test(ref) ? [ref] : [];
}

/** The control path a background problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const equipItemField = /^stats\.equipment\[(\d+)\]\.items\[(\d+)\]\.(ref|count|note)\b/.exec(message);
  if (equipItemField) return `equipment.${equipItemField[1]}.items.${equipItemField[2]}.${equipItemField[3]}`;
  const equipItem = /^stats\.equipment\[(\d+)\]\.items\[(\d+)\]\b/.exec(message);
  if (equipItem) return `equipment.${equipItem[1]}.items.${equipItem[2]}`;
  const equipField = /^stats\.equipment\[(\d+)\]\.(items|gp)\b/.exec(message);
  if (equipField) return `equipment.${equipField[1]}.${equipField[2]}`;
  const equip = /^stats\.equipment\[(\d+)\]\b/.exec(message);
  if (equip) return `equipment.${equip[1]}`;
  if (/^stats\.equipment\b/.test(message)) return 'equipment';
  const featField = /^stats\.feat\.(ref|note)\b/.exec(message);
  if (featField) return `feat.${featField[1]}`;
  if (/^stats\.feat\b/.test(message)) return 'feat';
  const toolField = /^stats\.tool\.(ref|note|choose)\b/.exec(message);
  if (toolField) return `tool.${toolField[1]}`;
  if (/^stats\.tool\b/.test(message)) return 'tool';
  const statField = /^stats\.(abilities|skills)\b/.exec(message);
  if (statField) return statField[1];
  return envelopeControl(message);
}

const module: PageFormModule = {
  layout: 'page',
  blank: () => ({ name: '', summary: '', stats: blankBackground(), rest: {} }),
  toDraft,
  toEntry,
  controlOf,
  links,
  descriptionOnSheet: true,
  Sheet: BackgroundSheet,
};

export default module;
