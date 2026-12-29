// Text for the dnd-5e-2024 magic item card in SRD 5.2 form (docs/rulesets/dnd-5e-2024.md#items,
// docs/site/templates.md#templates). Items have no derived values: charge costs, save DCs, and attack
// bonuses are authored, and are only formatted here. Optional fields display
// by presence alone (docs/content-model.md#situational-fields).

import { signed } from '#rulesets/dnd-5e-2024/derive.ts';
import { textRefs } from '#lib/refs.ts';
import { present, whenPresent } from '#site/lib/entries/display.ts';
import { refOrTextName } from '#site/lib/entries/ref-groups.ts';
import { concat, countOf, forField, omitFields, whenOmitted, joinWith, link, list, name, pluralOf, say, sayText, text, toMarkdown, toPlain, withNote, type Phrase } from './wording.ts';
import type { BaseItem, ItemSpell, ItemStats } from '#rulesets/dnd-5e-2024/types.ts';

/** The rarity as SRD 5.2 prints it: "Very Rare", "Rarity Varies", or each variant's rarity: "Uncommon (+1), Rare (+2), or Very Rare (+3)". */
function rarityText(s: ItemStats): Phrase {
  if (present(s.rarityVariants)) return list(s.rarityVariants.map(({ rarity, variant }) => withNote(name('rarity', rarity), variant)), 'or');
  return s.rarity === 'varies' ? say('item.rarityVaries') : text(name('rarity', s.rarity));
}

/** What wording a base item needs to know about each equipment key. */
export type BaseLookup = (key: string) => { name: string; qualifier?: string; noun?: string; group: boolean } | undefined;

/** An extension can itself be a base item. Only rules groups carry qualifiers and category nouns. */
export const withEquipmentNames = (lookup: BaseLookup, names: ReadonlyMap<string, string>): BaseLookup => (key) => {
  const found = lookup(key);
  if (found) return found;
  const name = names.get(key);
  return name === undefined ? undefined : { name, group: false };
};

/**
 * A base item's words (docs/rulesets/dnd-5e-2024.md#items), each target a link. `oneOf` reads its names joined
 * by "or"; `any` reads "Any", then each target's qualifier (a group's) or name, joined by "or", with
 * the category's noun after a lone qualified group ("Any Melee Weapon"); `except` adds ", Except"
 * and its names, joined by "and". A link to a group reads its qualifier as display text.
 */
export function baseItemPhrase(base: BaseItem, lookup: BaseLookup): Phrase {
  const named = (ref: string): Phrase => link(ref, lookup(ref)?.name ?? ref.slice(ref.indexOf('/') + 1));
  if (base.oneOf) return list(base.oneOf.map((r) => named(r.ref)), 'or');
  const targets = base.any.map((r) => {
    const found = lookup(r.ref);
    return { phrase: link(r.ref, found?.qualifier ?? found?.name ?? r.ref.slice(r.ref.indexOf('/') + 1)), found };
  });
  const lone = targets.length === 1 && targets[0]!.found?.group && targets[0]!.found.qualifier ? targets[0]!.found.noun : undefined;
  const any = say('item.any', { targets: concat(list(targets.map((t) => t.phrase), 'or'), lone ? ` ${lone}` : '') });
  return base.except ? say('item.except', { base: any, items: list(base.except.map((r) => named(r.ref)), 'and') }) : any;
}

const noLookup: BaseLookup = () => undefined;

/** The field path the subtitle's rarity stands for: a table column's `path`. */
const RARITY = 'stats.rarity';

/**
 * "Wand, Uncommon (Requires Attunement by a Spellcaster)", "Weapon (Longsword), Rare", with the base
 * item's targets as links. A view that shows a field on its own passes its path in `omit`:
 * with the rarity omitted, "Wand, Requires Attunement by a Spellcaster" and "Weapon (Longsword)".
 */
export function subtitlePhrase(s: ItemStats, lookup: BaseLookup = noLookup, omit: Iterable<string> = []): Phrase {
  const attunement = s.attunement.required
    ? concat(
        whenOmitted(RARITY, ', '),
        forField(RARITY, ' ('),
        whenPresent(s.attunement.requirement, (requirement) => say('item.attunementBy', { requirement })) ?? say('item.attunement'),
        forField(RARITY, ')'),
      )
    : [];
  const base = s.baseItem ? concat(' (', baseItemPhrase(s.baseItem, lookup), ')') : [];
  return omitFields(concat(name('itemCategory', s.category), base, forField(RARITY, concat(', ', rarityText(s))), attunement), omit);
}

/** The subtitle as markdown, its base item's targets as links. */
export const subtitleMarkdown = (s: ItemStats, lookup: BaseLookup = noLookup, omit: Iterable<string> = []): string => toMarkdown(subtitlePhrase(s, lookup, omit));

/** The subtitle as plain text. */
export const subtitleLine = (s: ItemStats, lookup: BaseLookup = noLookup, omit: Iterable<string> = []): string => toPlain(subtitlePhrase(s, lookup, omit));

/**
 * "7; regains 1d6 + 1 daily at dawn", or just "12" for charges that never
 * come back; `undefined` when the item has no charges.
 */
export const chargesLine = (s: ItemStats): string | undefined =>
  whenPresent(s.charges, (c) => whenPresent(c.recharge, (recharge) => sayText('item.charges', { max: String(c.max), recharge })) ?? String(c.max));

/** The effect already links every spell. The list can still add costs, a save DC, or an attack bonus. */
export function effectLinksSpells(stats: ItemStats): boolean {
  if (!stats.spells?.length) return false;
  const linked = new Set(textRefs(stats.effect, 'stats.effect').refs.map(({ ref }) => ref));
  return stats.spells.every(({ spell }) => typeof spell !== 'string' && linked.has(spell.ref));
}

/** "1 charge", "3 charges", or a variable cost's range, "1–3 charges". */
const chargeCost = (least: number, most: number | undefined): string => (most === undefined ? countOf(least, 'charge') : `${least}–${most} ${pluralOf('charge')}`);

/** A spell's name, a ref with its note after. */
const spellName = (spell: ItemSpell): Phrase => (typeof spell.spell === 'string' ? text(spell.spell) : withNote(link(spell.spell.ref), spell.spell.note));

/** "1 charge; save DC 13; +5 to hit" for what's present, or undefined. */
const spellNotes = (spell: ItemSpell): Phrase | undefined => {
  const notes = [
    whenPresent(spell.chargeCost, (n) => chargeCost(n, spell.maxChargeCost)),
    whenPresent(spell.saveDc, (dc) => sayText('item.saveDc', { dc: String(dc) })),
    whenPresent(spell.attackBonus, (bonus) => sayText('item.toHit', { bonus: signed(bonus) })),
  ].filter(present);
  return notes.length ? joinWith(notes, '; ') : undefined;
};

/** One spell the item casts: its name, that name as inline markdown (a ref a link to the spell; plain text escaped), and its notes. */
export function spellLine(spell: ItemSpell, names: Map<string, string>): { name: string; markdown: string; notes?: string } {
  const notes = spellNotes(spell);
  return { name: refOrTextName(spell.spell, names), markdown: toMarkdown(spellName(spell)), ...(notes && { notes: toPlain(notes) }) };
}

/** The same line in plain text, its name and then its notes: "Faerie Gold, 1 charge; save DC 13". */
export function spellText(spell: ItemSpell, names: Map<string, string>): string {
  const notes = spellNotes(spell);
  return toPlain(concat(spellName(spell), notes ? concat(', ', notes) : ''), names);
}
