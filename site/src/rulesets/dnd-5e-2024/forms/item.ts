// The item create form (docs/site/create.md#the-item-form). The draft's `stats` is the item's stored stats, each property of
// `item.schema.json` copied by name, and of its parts (base item, charges, spells, modifiers): a property the model doesn't
// list is lost, and the round-trip test over every library item says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { ItemModifier, ItemStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import ItemForm from './item-form.tsx';
import { pickStatBlocks } from './stat-block.ts';
import { TARGETS, sectionOfMessage } from './targets.ts';
import type { Draft, DraftMeta, ClassicFormModule } from './types.ts';

/** Every property of the item's stats, as `item.schema.json` lists them. */
export const ITEM_FIELDS = ['category', 'baseItem', 'rarity', 'rarityVariants', 'attunement', 'charges', 'spells', 'cursed', 'effect', 'modifiers', 'statBlocks'] as const;

/** The properties of each part of the stats that has its own. */
export const BASE_ITEM_FIELDS = ['oneOf', 'any', 'except'] as const;
export const REF_FIELDS = ['ref', 'note'] as const;
export const VARIANT_FIELDS = ['rarity', 'variant'] as const;
export const ATTUNEMENT_FIELDS = ['required', 'requirement'] as const;
export const CHARGES_FIELDS = ['max', 'recharge', 'depletion'] as const;
export const ITEM_SPELL_FIELDS = ['spell', 'chargeCost', 'maxChargeCost', 'saveDc', 'attackBonus'] as const;
export const MODIFIER_FIELDS = ['kind', 'ability', 'value', 'byVariant', 'weapon', 'while'] as const;

/** The entry-level fields the form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

const pick = (source: unknown, keys: readonly string[]): Record<string, unknown> =>
  Object.fromEntries(
    keys.filter((key) => source !== null && typeof source === 'object' && key in (source as object)).map((key) => [key, structuredClone((source as Record<string, unknown>)[key])]),
  );
const each = (list: unknown, keys: readonly string[]) => (Array.isArray(list) ? list.map((item) => pick(item, keys)) : list);

/** A new item's stats: the required properties, at a wondrous item with no attunement. */
export const blankItem = (): ItemStats => ({ category: 'wondrous-item', rarity: 'uncommon', attunement: { required: false }, effect: '' });

/** A modifier opened for editing, each property copied by name. */
export const pickModifier = (modifier: unknown): ItemModifier => pick(modifier, MODIFIER_FIELDS) as unknown as ItemModifier;

function pickStats(source: Record<string, unknown>): ItemStats {
  const out = pick(source, ITEM_FIELDS);
  if (out.baseItem) {
    const base = pick(out.baseItem, BASE_ITEM_FIELDS);
    for (const key of BASE_ITEM_FIELDS) if (key in base) base[key] = each(base[key], REF_FIELDS);
    out.baseItem = base;
  }
  if ('rarityVariants' in out) out.rarityVariants = each(out.rarityVariants, VARIANT_FIELDS);
  if ('attunement' in out) out.attunement = pick(out.attunement, ATTUNEMENT_FIELDS);
  if ('charges' in out) out.charges = pick(out.charges, CHARGES_FIELDS);
  if ('spells' in out) out.spells = each(out.spells, ITEM_SPELL_FIELDS);
  if (Array.isArray(out.modifiers)) out.modifiers = out.modifiers.map(pickModifier);
  if ('statBlocks' in out) out.statBlocks = pickStatBlocks(out.statBlocks);
  return out as unknown as ItemStats;
}

export function toDraft(entry: Entry): Draft {
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats: pickStats((entry.stats ?? {}) as Record<string, unknown>),
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

/** The stats as written: what the form left empty goes, and a `varies` rarity keeps its variants while any other rarity drops them. */
export function toStats(stats: ItemStats): Record<string, unknown> {
  const pruned = (prune(stats) ?? {}) as Record<string, unknown> & Partial<ItemStats>;
  if (stats.attunement) pruned.attunement = { required: stats.attunement.required, ...(stats.attunement.required && stats.attunement.requirement ? { requirement: stats.attunement.requirement } : {}) };
  if (pruned.rarity !== 'varies') delete pruned.rarityVariants;
  if (!stats.cursed) delete pruned.cursed;
  return pruned;
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  return {
    ...draft.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: meta.type,
    id: meta.id,
    name: draft.name,
    summary: draft.summary,
    ...(draft.description !== undefined && draft.description !== '' && { description: draft.description }),
    stats: toStats(draft.stats as ItemStats),
    meta: meta.meta,
  };
}

const module: ClassicFormModule = {
  sections: [
    { id: 'basics', label: 'Basics' },
    { id: 'rarity', label: 'Rarity and attunement' },
    { id: 'charges', label: 'Charges' },
    { id: 'spells', label: 'Spells' },
    { id: 'effect', label: 'Effect' },
    { id: 'modifiers', label: 'Modifiers' },
    { id: 'statBlocks', label: 'Stat blocks' },
    { id: 'description', label: 'Description' },
  ],
  blank: () => ({ name: '', summary: '', stats: blankItem(), rest: {} }),
  toDraft,
  toEntry,
  target: TARGETS.item!,
  sectionOf: (message) => sectionOfMessage('item', message),
  Form: ItemForm,
};

export default module;
