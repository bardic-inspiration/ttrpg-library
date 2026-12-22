// The background create form (docs/site/create.md#the-background-form). The draft's `stats` is the
// background's stored stats, every property of `background.schema.json` copied by name: a property
// the model doesn't list is lost, and the round-trip test over every library background says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { BackgroundStats, StartingItem, StartingOption } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import BackgroundSheet from './background-sheet.tsx';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';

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

/** The entry-level fields the form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

/** A new background's stats: empty picks and two starting-equipment options (A and B). */
export const blankBackground = (): BackgroundStats => ({
  abilities: [],
  feat: { ref: '' },
  skills: [],
  tool: { ref: '' },
  equipment: [{ items: [] }, { gp: 50 }],
});

function pickObject<T>(value: unknown, fields: readonly string[]): T | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(
    fields.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]),
  ) as T;
}

function pickStartingItem(value: unknown): StartingItem {
  if (typeof value === 'string') return value;
  return pickObject<Exclude<StartingItem, string>>(value, STARTING_ITEM_FIELDS) ?? { ref: '' };
}

/** The starting-equipment options of a background or class, each property copied by name. */
export function pickEquipment(value: unknown): StartingOption[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.map((option) => {
    const source = (option ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
      STARTING_OPTION_FIELDS.filter((key) => key in source).map((key) => {
        if (key === 'items' && Array.isArray(source.items)) {
          return [key, source.items.map(pickStartingItem)];
        }
        return [key, structuredClone(source[key])];
      }),
    ) as StartingOption;
  });
}

export function toDraft(entry: Entry): Draft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    BACKGROUND_FIELDS.filter((key) => key in source).map((key) => {
      if (key === 'feat') return [key, pickObject(source[key], BACKGROUND_FEAT_FIELDS)];
      if (key === 'tool') return [key, pickObject(source[key], BACKGROUND_TOOL_FIELDS)];
      if (key === 'equipment') return [key, pickEquipment(source[key])];
      return [key, structuredClone(source[key])];
    }),
  ) as unknown as BackgroundStats;
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  const raw = (draft.stats ?? {}) as BackgroundStats;
  const stats = (prune(raw) ?? {}) as Record<string, unknown>;
  return {
    ...draft.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: meta.type,
    id: meta.id,
    name: draft.name,
    summary: draft.summary,
    ...(draft.description !== undefined && draft.description !== '' && { description: draft.description }),
    stats,
    meta: meta.meta,
  };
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
  const own = /^(name|summary|description|author)\b/.exec(message);
  if (own) return own[1];
  return undefined;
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
