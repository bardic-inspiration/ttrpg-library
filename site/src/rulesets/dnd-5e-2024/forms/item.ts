// The item create form (docs/site/create.md#the-item-form). The draft's `stats` is the item's stored stats, each property of
// `item.schema.json` copied by name, and of its parts (base item, charges, spells, modifiers): a property the model doesn't
// list is lost, and the round-trip test over every library item says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { ItemModifier, ItemStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import ItemSheet, { ItemModifiersMargin, ItemStatBlocksMargin } from './item-sheet.tsx';
import { pickStatBlocks } from './stat-block.ts';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';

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

/** A modifier's value for each variant, in the variants' order: the draft's own form of `byVariant`, so two variants may read the same while one is typed. */
export type VariantValue = [variant: string, value: number];
/** An item modifier as the draft edits it: `byVariant` as rows. */
export type ModifierDraft = Omit<ItemModifier, 'byVariant'> & { variantValues?: VariantValue[] };

/** A modifier opened for editing, each property copied by name. */
export function pickModifier(modifier: unknown): ModifierDraft {
  const { byVariant, ...rest } = pick(modifier, MODIFIER_FIELDS) as unknown as ItemModifier;
  return { ...rest, ...(byVariant && { variantValues: Object.entries(byVariant) }) };
}

const firstOfEach = (rows: readonly VariantValue[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [variant, value] of rows) if (!Object.hasOwn(out, variant)) out[variant] = value;
  return out;
};

/** A draft's modifier as written. Without variants to choose from (`single`), the first variant's value is its value. */
function modifierEntry({ variantValues, ...rest }: ModifierDraft, single: boolean): ItemModifier {
  if (!variantValues) return rest as ItemModifier;
  if (single) return { ...rest, ...(variantValues[0] && { value: variantValues[0][1] }) } as ItemModifier;
  // The first of two that read the same is written; the entry has a problem until they differ.
  return { ...rest, byVariant: firstOfEach(variantValues) } as ItemModifier;
}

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

/**
 * The stats as written: what the form left empty goes, a `varies` rarity with one variant saves as
 * that variant's rarity with no `rarityVariants` and single modifier values, and any other rarity
 * drops `rarityVariants`.
 */
export function toStats(stats: ItemStats): Record<string, unknown> {
  const pruned = (prune(stats) ?? {}) as Record<string, unknown> & Partial<ItemStats>;
  if (stats.attunement) pruned.attunement = { required: stats.attunement.required, ...(stats.attunement.required && stats.attunement.requirement ? { requirement: stats.attunement.requirement } : {}) };
  const variants = Array.isArray(pruned.rarityVariants) ? pruned.rarityVariants : [];
  if (pruned.rarity === 'varies' && variants.length === 1) {
    pruned.rarity = variants[0]!.rarity;
    delete pruned.rarityVariants;
  } else if (pruned.rarity !== 'varies') {
    delete pruned.rarityVariants;
  }
  // Read off the draft, since pruning would drop a variant's empty name from its row.
  if (Array.isArray(pruned.modifiers)) pruned.modifiers = (stats.modifiers as ModifierDraft[]).map((m) => prune(modifierEntry(m, pruned.rarity !== 'varies')) as ItemModifier);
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

/** The control path an item problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const statBlock = /^stats\.statBlocks\[(\d+)\]/.exec(message);
  if (statBlock) return `statBlocks.${statBlock[1]}`;
  if (/^stats\.statBlocks\b/.test(message)) return 'statBlocks.0';

  const modifier = /^stats\.modifiers\[(\d+)\]/.exec(message);
  if (modifier) return `modifiers.${modifier[1]}`;
  if (/^stats\.modifiers\b/.test(message)) return 'modifiers.0';

  const spell = /^stats\.spells\[(\d+)\]/.exec(message);
  if (spell) return `spells.${spell[1]}`;
  if (/^stats\.spells\b/.test(message)) return 'spells';

  if (/^stats\.rarityVariants\b/.test(message)) return 'rarityVariants';
  if (/^stats\.baseItem\b/.test(message)) return 'baseItem';
  if (/^stats\.attunement\.requirement\b/.test(message)) return 'attunement.requirement';
  if (/^stats\.attunement\b/.test(message)) return 'attunement';
  if (/^stats\.charges\b/.test(message)) return 'charges';

  const statField = /^stats\.(category|rarity|cursed|effect)\b/.exec(message);
  if (statField) return statField[1];

  const own = /^(name|summary|description|author)\b/.exec(message);
  if (own) return own[1];
  return undefined;
}

const module: PageFormModule = {
  layout: 'page',
  blank: () => ({ name: '', summary: '', stats: blankItem(), rest: {} }),
  toDraft,
  toEntry,
  controlOf,
  takesParts: true,
  Sheet: ItemSheet,
  marginPanels: [
    { id: 'rules', title: 'Rules data', Panel: ItemModifiersMargin },
    { id: 'stat-blocks', title: 'Stat blocks', Panel: ItemStatBlocksMargin },
  ],
};

export default module;
