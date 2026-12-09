// The rules list's items (docs/site.md#rules-pages "List view"): what a list row and its preview
// show for a primitive, by type. A condition has effects and the entries that cause it; a weapon
// mastery, the weapons that use it; any other text-only primitive (a glossary term), its text.

import type { PageBlock, Primitive } from '../../../lib/rules.ts';
import type { EquipmentStats } from '../../../rulesets/dnd-5e-2024/types.ts';
import { conditionListItems } from './condition.ts';
import { renderInlineMarkdown, renderMarkdown, type TextRefs } from './markdown.ts';
import { blockPrimitives, tagLabel, type RulesContext } from './rules.ts';
import { article, name, nounFor, phrases, pluralOf, sayText } from './wording.ts';

/** One entry in a preview's related group: a link to an entry or a rule that refers to the item. */
export interface RulesListEntry {
  key: string;
  name: string;
  path: string;
  type: string;
  official: boolean;
  keyLine?: string;
  sourceName?: string;
}

export interface RulesListBucket {
  label: string;
  type: string;
  entries: RulesListEntry[];
}

/** The preview's related group: "Caused by" a condition, "Used by" a mastery, or none. */
export interface RulesListRelated {
  title: string;
  totalLabel: string;
  emptyLabel: string;
  buckets: RulesListBucket[];
  /** A link after the buckets, such as the creatures immune to a condition. */
  link?: { url: string; label: string };
  /** The entries as one plain list, with no categories or bars: the buckets' entries in name order. */
  flat?: boolean;
}

export interface RulesListItem {
  id: string;
  name: string;
  /** A tag in brackets after the name, as the glossary prints it. */
  tag?: string;
  /** A count at the row's right, such as "2 effects". */
  count?: string;
  /** The line under the name. */
  summary?: string;
  /** Other items of the list this one explicitly includes, as chips in its row and preview. */
  includes: { id: string; name: string }[];
  /** A plain sentence opening the preview. */
  intro?: string;
  /** The preview's body, as rendered blocks. */
  bodyHtml: string[];
  /** A cross-listed primitive: the row links to its own page, with no preview (`path`, relative to the site base). */
  href?: string;
  related?: RulesListRelated;
}

/** A list's settings: its type (items anchor at `<type>-<id>`), what it holds, and whether it has the A–Z rail. */
export interface RulesListConfig {
  type: string;
  /** What it holds, singular and plural ("term", "terms"), and the singular with its article ("a term"). */
  noun: string;
  nouns: string;
  a: string;
  rail: boolean;
  /** The heading over the list, with its sentence as rendered markup. */
  heading?: { title: string; html: string };
}

/** A list's settings for a rules type, its nouns from the phrase book's `rulesType` vocabulary. */
export function rulesListConfig(type: string, rail: boolean, heading?: RulesListConfig['heading']): RulesListConfig {
  const noun = name('rulesType', type);
  return { type, noun, nouns: pluralOf(noun), a: `${article(noun, phrases.articles)} ${noun}`, rail, ...(heading && { heading }) };
}

/** The first sentence of a markdown text as plain words, for a row's summary line. */
export function firstSentence(text: string, refs: TextRefs): string {
  const plain = renderInlineMarkdown(text.split(/\n\s*\n/)[0] ?? '', { ...refs, plain: true })
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[e] ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(.+?[.!?])(\s|$)/.exec(plain)?.[1] ?? plain;
}

/** A weapon mastery's items: its text, and the weapons that have it, by name. */
function masteryItems(ctx: RulesContext, primitives: Primitive[], refs: TextRefs): RulesListItem[] {
  const tree = ctx.data.groups.get('equipment');
  const weapons = ctx.data.primitives.filter((p) => p.type === 'equipment' && (p.stats as unknown as EquipmentStats).weapon);
  return primitives.map((primitive) => {
    const text = String(primitive.stats.text ?? '');
    const users = weapons.filter((w) => (w.stats as unknown as EquipmentStats).weapon!.mastery.ref === `mastery-property/${primitive.id}`);
    const grouped = new Map<string, RulesListEntry[]>();
    for (const w of users) {
      const group = (w.stats as unknown as EquipmentStats).group;
      const label = tree?.byId.get(group)?.name ?? group;
      const entries = grouped.get(label) ?? [];
      entries.push({ key: `equipment/${w.id}`, name: w.name, path: ctx.paths.get(`equipment/${w.id}`) ?? '', type: 'equipment', official: true });
      grouped.set(label, entries);
    }
    return {
      id: primitive.id,
      name: primitive.name,
      summary: firstSentence(text, refs),
      includes: [],
      bodyHtml: [renderMarkdown(text, refs)],
      related: {
        title: 'Used by',
        totalLabel: sayText('list.entryCount', { count: users.length.toLocaleString('en'), entries: nounFor(users.length, 'weapon') }),
        emptyLabel: sayText('mastery.noUsedBy'),
        buckets: [{ label: '', type: 'equipment', entries: users.length === 0 ? [] : [...grouped.values()].flat().sort((a, b) => a.name.localeCompare(b.name)) }].filter((bucket) => bucket.entries.length > 0),
        flat: true,
      },
    };
  });
}

/** A text-only primitive's items: its tag, its first sentence, and its text. */
function textItems(primitives: Primitive[], refs: TextRefs): RulesListItem[] {
  return primitives.map((primitive) => {
    const text = String(primitive.stats.text ?? '');
    const tag = typeof primitive.stats.tag === 'string' ? tagLabel(primitive.stats.tag) : undefined;
    return {
      id: primitive.id,
      name: primitive.name,
      ...(tag && { tag }),
      summary: firstSentence(text, refs),
      includes: [],
      bodyHtml: [renderMarkdown(text, refs)],
    };
  });
}

/** The items of a rules type's list, in the order of `primitives`. */
function builtItems(ctx: RulesContext, type: string, primitives: Primitive[]): RulesListItem[] {
  const refs: TextRefs = { names: ctx.names, ruleset: ctx.data.ruleset, paths: ctx.paths };
  if (type === 'condition') return conditionListItems(ctx, primitives);
  if (type === 'mastery-property') return masteryItems(ctx, primitives, refs);
  return textItems(primitives, refs);
}

/**
 * The items of a primitives block's list, by name: the block's own primitives, and any cross-listed
 * type's as rows that link to their own page.
 */
export function rulesListItems(ctx: RulesContext, block: Extract<PageBlock, { kind: 'primitives' }>): RulesListItem[] {
  const members = blockPrimitives(ctx.data, block);
  const own = new Map(builtItems(ctx, block.type, members.filter((m) => !m.cross).map((m) => m.primitive)).map((item) => [item.id, item]));
  return members.map(({ primitive, cross }) =>
    cross
      ? {
          id: `cross-${primitive.type}-${primitive.id}`,
          name: primitive.name,
          tag: tagLabel(primitive.type),
          includes: [],
          bodyHtml: [],
          href: ctx.paths.get(`${primitive.type}/${primitive.id}`) ?? '',
        }
      : own.get(primitive.id)!,
  );
}

/** The letter a list item sits under in the A–Z rail: its name's first letter, folded to A–Z, or `#`. */
export function railLetter(name: string): string {
  const letter = name.normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toLocaleUpperCase('en');
  return /[A-Z]/.test(letter) ? letter : '#';
}

