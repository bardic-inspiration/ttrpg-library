// An entry's key line (docs/site/gallery.md#key-lines): a short line naming its key stats, "CR 10 ·
// Aberration", composed from its type's `keyLine.<type>` sentence in the phrase book, with each slot
// a facet read through the facet's format. A type without one, or an entry missing a slot's facet,
// reads as the type's label.

import { list, sentence, sentenceSlots, toPlain, type PhraseBook } from '#lib/wording/index.ts';
import type { FilterDef } from '../gallery/config.ts';
import { displayValue, isSpan } from '../gallery/values.ts';

/** A facet's slot in a key line: the last part of its path, `stats.creatureType` → `creatureType`. */
export const slotName = (path: string): string => path.slice(path.lastIndexOf('.') + 1);

/** The phrase book key of a type's key line. */
export const keyLineKey = (type: string, prefix = 'keyLine'): string => `${prefix}.${type}`;

const grouped = (n: number): string => n.toLocaleString('en');

/**
 * How a facet's stored value reads in a key line: by its vocabulary, ref names, groups, or format,
 * as a card reads it; a number with none of those grouped by thousands ("1,250"); a list joined
 * with "and".
 */
function slotValue(def: FilterDef, stored: unknown): string | undefined {
  if (stored === undefined || stored === null) return undefined;
  if (Array.isArray(stored)) {
    const items = stored.map((item) => slotValue(def, item)).filter((item): item is string => item !== undefined);
    return items.length > 0 ? toPlain(list(items, 'and')) : undefined;
  }
  if (def.format === undefined && def.labels === undefined) {
    if (typeof stored === 'number') return grouped(stored);
    if (isSpan(stored)) return stored.min === stored.max ? grouped(stored.min) : `${grouped(stored.min)}–${grouped(stored.max)}`;
  }
  return displayValue(def, stored);
}

/** What a key line reads of a type: its label, the fallback, and its facets, card-only ones included. */
export interface KeyLineType {
  type: string;
  label: string;
  fields: FilterDef[];
}

/**
 * An entry's key line from its facet values, keyed by path as library.json holds them. A variant
 * sentence `keyLine.<type>.<slot>.<value>` takes the place of the type's when a facet's stored value
 * matches, as `keyLine.spell.level.0` reads a cantrip.
 */
export function keyLine(book: PhraseBook | undefined, info: KeyLineType, facets: Record<string, unknown>, prefix = 'keyLine'): string {
  const key = keyLineKey(info.type, prefix);
  if (book?.sentences[key] === undefined) return info.label;
  const slots = new Map<string, { value: string; stored: unknown }>();
  for (const def of info.fields) {
    const value = slotValue(def, facets[def.path]);
    if (value !== undefined && !slots.has(slotName(def.path))) slots.set(slotName(def.path), { value, stored: facets[def.path] });
  }
  const variant = [...slots]
    .filter(([, { stored }]) => ['string', 'number', 'boolean'].includes(typeof stored))
    .map(([slot, { stored }]) => `${key}.${slot}.${String(stored)}`)
    .find((k) => book.sentences[k] !== undefined);
  const chosen = variant ?? key;
  const wanted = sentenceSlots(book, chosen);
  if (wanted.some((slot) => !slots.has(slot))) return info.label;
  return toPlain(sentence(book, chosen, Object.fromEntries(wanted.map((slot) => [slot, slots.get(slot)!.value]))));
}
