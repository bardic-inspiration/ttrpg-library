// A rules page's preview list items (docs/site/rules.md#rules-pages "List view"): what a list row and its preview
// show for a primitive, by type. A condition has effects and the entries that cause it; a weapon
// mastery, the weapons that use it; any other text-only primitive (a glossary term), its text.

import { Lexer, type Tokens } from 'marked';
import { foldDiacritics } from '#lib/text.ts';
import { byName, groupHeading, type PageBlock, type Primitive } from '#lib/rules.ts';
import type { EquipmentStats } from '#rulesets/dnd-5e-2024/types.ts';
import { conditionListItems } from '#site/rulesets/dnd-5e-2024/lib/condition.ts';
import { renderInlineMarkdown, renderMarkdown, type TextRefs } from '../entries/markdown.ts';
import { blockPrimitives, tagLabel, type RulesContext } from './data.ts';
import { gearListItems } from '#site/rulesets/dnd-5e-2024/lib/gear.ts';
import { weaponListItems } from '#site/rulesets/dnd-5e-2024/lib/weapon.ts';
import { article, name, nounFor, phrases, pluralOf, sayText } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

/** One entry in a preview's related group: a link to an entry or a rule that refers to the item. */
export interface PreviewListEntry {
  key: string;
  name: string;
  path: string;
  type: string;
  official: boolean;
  keyLine?: string;
  /** An item's rarity, for the color its row reads in. */
  rarity?: string;
  sourceName?: string;
}

export interface PreviewListBucket {
  label: string;
  type: string;
  entries: PreviewListEntry[];
}

/** The preview's related group: "Caused by" a condition, "Used by" a mastery, or none. */
export interface PreviewListRelated {
  title: string;
  totalLabel: string;
  emptyLabel: string;
  buckets: PreviewListBucket[];
  /** A link after the buckets, such as the creatures immune to a condition. */
  link?: { url: string; label: string };
  /** The entries as one plain list, with no categories or bars: the buckets' entries in name order. */
  flat?: boolean;
}

export interface PreviewListItem {
  id: string;
  name: string;
  /** A tag in brackets after the name, as the glossary prints it. */
  tag?: string;
  /** A count at the row's right, such as "2 effects". */
  count?: string;
  /** The line under the name. */
  summary?: string;
  /** The summary as markup, when it draws something (the dice of a weapon's damage); `summary` stays its text, for search. */
  summaryHtml?: string;
  /** Other items of the list this one explicitly includes, as chips in its row and preview. */
  includes: { id: string; name: string }[];
  /** A plain sentence opening the preview. */
  intro?: string;
  /** The preview's body, as rendered blocks. */
  bodyHtml: string[];
  /** A cross-listed primitive: the row links to its own page, with no preview (`path`, relative to the site base). */
  href?: string;
  related?: PreviewListRelated;
  /** A heading over the first row of a run of rows that share it (a campaign's lore by kind, its characters by role). */
  group?: string;
  /** Markup drawn at the row's right, after its name (a campaign's chapter marks). */
  markHtml?: string;
  /** How far the row is indented, as in a tree of maps. */
  depth?: number;
}

/** A list's settings: its type (items anchor at `<type>-<id>`), what it holds, and whether it has the A–Z rail. */
export interface PreviewListConfig {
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
export function previewListConfig(type: string, rail: boolean, heading?: PreviewListConfig['heading'], nounOverride?: string): PreviewListConfig {
  const noun = nounOverride ?? name('rulesType', type);
  return { type, noun, nouns: pluralOf(noun), a: `${article(noun, phrases.articles)} ${noun}`, rail, ...(heading && { heading }) };
}

/** Inline Markdown as plain text: rendered with refs as names, tags stripped, entities decoded, spaces collapsed. */
function plainText(text: string, refs: TextRefs): string {
  return renderInlineMarkdown(text, { ...refs, plain: true })
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[e] ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The first sentence of a markdown text as plain words, for a row's summary line. */
export function firstSentence(text: string, refs: TextRefs): string {
  const plain = plainText(text.split(/\n\s*\n/)[0] ?? '', refs);
  return /^(.+?[.!?])(\s|$)/.exec(plain)?.[1] ?? plain;
}

/** A weapon mastery's items: its text, and the weapons that have it, by name. */
function masteryItems(ctx: RulesContext, primitives: Primitive[], refs: TextRefs): PreviewListItem[] {
  const tree = ctx.data.groups.get('equipment');
  const weapons = ctx.data.primitives.filter((p) => p.type === 'equipment' && (p.stats as unknown as EquipmentStats).weapon);
  return primitives.map((primitive) => {
    const text = String(primitive.stats.text ?? '');
    const users = weapons.filter((w) => (w.stats as unknown as EquipmentStats).weapon!.mastery.ref === `mastery-property/${primitive.id}`);
    const grouped = new Map<string, PreviewListEntry[]>();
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
function textItems(primitives: Primitive[], refs: TextRefs): PreviewListItem[] {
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
function builtItems(ctx: RulesContext, type: string, primitives: Primitive[]): PreviewListItem[] {
  const refs: TextRefs = { names: ctx.names, ruleset: ctx.data.ruleset, paths: ctx.paths };
  if (type === 'condition') return conditionListItems(ctx, primitives);
  if (type === 'mastery-property') return masteryItems(ctx, primitives, refs);
  if (type === 'equipment') {
    const isWeapon = (p: Primitive) => Boolean((p.stats as unknown as EquipmentStats).weapon);
    const items = new Map([...weaponListItems(ctx, primitives.filter(isWeapon)), ...gearListItems(ctx, primitives.filter((p) => !isWeapon(p)))].map((item) => [item.id, item]));
    return primitives.map((p) => items.get(p.id)!);
  }
  return textItems(primitives, refs);
}

/** A block shown as a list: a rules type's primitives, or a group's members (`"view": "list"`). */
export type ListBlock = Extract<PageBlock, { kind: 'primitives' | 'group' }>;

/** The rules type a list block holds: the block's own, or its group's. */
export const listBlockType = (block: ListBlock): string => (block.kind === 'primitives' ? block.type : block.group.slice(0, block.group.indexOf('/')));

/** A group block's members, by name: every primitive of its type in the group, at any depth or through a union. */
function groupMembers(ctx: RulesContext, block: Extract<ListBlock, { kind: 'group' }>): Primitive[] {
  const tree = ctx.data.groups.get(listBlockType(block));
  const id = block.group.slice(block.group.indexOf('/') + 1);
  return ctx.data.primitives.filter((p) => p.type === tree?.type && tree.contains(id, p)).sort(byName);
}

/** What a list block shows, by name: its members, and any cross-listed type's marked `cross`, which link to their own page. */
export function listBlockMembers(ctx: RulesContext, block: ListBlock): { primitive: Primitive; cross: boolean }[] {
  return block.kind === 'primitives' ? blockPrimitives(ctx.data, block) : groupMembers(ctx, block).map((primitive) => ({ primitive, cross: false }));
}

/**
 * A list block's settings: a primitives block's `title` and `text` head its list, a group's name does,
 * and a group's noun ("Weapon") names what it holds.
 */
export function listBlockConfig(ctx: RulesContext, block: ListBlock): PreviewListConfig {
  const type = listBlockType(block);
  const refs: TextRefs = { names: ctx.names, ruleset: ctx.data.ruleset, paths: ctx.paths };
  if (block.kind === 'primitives') {
    const heading = block.title ? { title: block.title, html: block.text ? renderMarkdown(block.text, refs) : '' } : undefined;
    return previewListConfig(type, block.rail === 'alpha', heading);
  }
  const group = ctx.data.groups.get(type)?.byId.get(block.group.slice(block.group.indexOf('/') + 1));
  return previewListConfig(type, false, group && { title: groupHeading(group), html: '' }, (group?.noun ?? 'item').toLowerCase());
}

/** The items of a list block, in the order of its members. */
export function listBlockItems(ctx: RulesContext, block: ListBlock): PreviewListItem[] {
  const members = listBlockMembers(ctx, block);
  const own = new Map(builtItems(ctx, listBlockType(block), members.filter((m) => !m.cross).map((m) => m.primitive)).map((item) => [item.id, item]));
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
  const letter = foldDiacritics(name).charAt(0).toLocaleUpperCase('en');
  return /[A-Z]/.test(letter) ? letter : '#';
}


/** The id of a table row's list item: its name as a lowercase slug, `-2`, `-3`… after one used before. */
function itemId(name: string, used: Set<string>): string {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
}

/**
 * The items of a `:::preview-list` directive's pipe table (docs/content-model.md#directives): each row
 * is one item. Its first cell is the name, its second cell's first sentence the row's summary, and
 * its preview the other cells, each under its column's header.
 */
export function tableListItems(body: string, refs: TextRefs): PreviewListItem[] {
  const table = new Lexer().lex(body).find((t): t is Tokens.Table => t.type === 'table');
  if (!table) return [];
  const used = new Set<string>();
  return table.rows.map((row) => {
    const plain = (text: string) => firstSentence(text, refs);
    const name = plainText(row[0]?.text ?? '', refs);
    const summary = row[1] ? plain(row[1].text) : undefined;
    return {
      id: itemId(name, used),
      name,
      ...(summary && { summary }),
      includes: [],
      bodyHtml: row.slice(1).map((cell, i) => renderMarkdown(`**${table.header[i + 1]?.text ?? ''}**\n\n${cell.text}`, refs)),
    };
  });
}
