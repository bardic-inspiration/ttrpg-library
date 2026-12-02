// The contents sidebar's model (docs/site.md#the-frame): a ruleset's chapters, rules pages, and
// sources, with their counts, and which link the page marks current. Pure, so tests can build it
// from fixtures; `site/src/components/shell/Contents.astro` builds it once from the library.

import type { Chapter, Registry } from '../../../../scripts/build-index/index.ts';

/** The group a type with entries goes under when no `chapters` group names it, so a new type always shows. */
export const MORE_CHAPTER = 'More';

/** The source an entry with no `source` counts under, when it's homebrew. */
export const UNCOLLECTED = 'Uncollected homebrew';

/** What the sidebar counts of an entry with a card: its type, and whose it is. */
export interface CountedEntry {
  type: string;
  source?: string;
  author: string;
}

export interface ContentsRulesPage {
  id: string;
  title: string;
  href: string;
  /** Its sections, as its table of contents lists them; none for the Extensions page. */
  sections?: number;
}

export interface ContentsType {
  type: string;
  plural: string;
  count: number;
  href: string;
}

export interface ContentsChapter {
  label: string;
  types: ContentsType[];
}

export interface ContentsSource {
  name: string;
  official: boolean;
  /** Who it's by: the ruleset's publisher for official content, else the entries' author. */
  author: string;
  count: number;
}

export interface ContentsModel {
  ruleset: string;
  /** The site name's line under it: the ruleset's label, then its edition when it has one. */
  label: string;
  home: string;
  chapters: ContentsChapter[];
  rules: ContentsRulesPage[];
  sources: ContentsSource[];
}

export interface ContentsInput {
  registry: Registry;
  ruleset: string;
  /** The ruleset's entries and primitives with cards. Entries of a type the registry doesn't list (components) are left out. */
  entries: CountedEntry[];
  /** The ruleset's rules pages, in `rules/pages.json` order, then its Extensions page when it has one. */
  rules: ContentsRulesPage[];
  /** The ruleset's publisher, whom official content is by. */
  publisher: string;
  /** The landing page, under the site base. */
  home: string;
  /** A type's link, under the site base. */
  typeHref: (type: string) => string;
}

/**
 * The `chapters` groups, each type by the registry's order within its group, a type with entries
 * that no group names under a last "More" group, and a group or type with no entries left out.
 */
export function chapterGroups(chapters: Chapter[] = [], types: string[], counts: Map<string, number>): { label: string; types: string[] }[] {
  const named = new Set(chapters.flatMap((c) => c.types));
  const groups = chapters.map((c) => ({ label: c.label, types: c.types.filter((t) => (counts.get(t) ?? 0) > 0) }));
  const more = types.filter((t) => !named.has(t) && (counts.get(t) ?? 0) > 0);
  return [...groups, { label: MORE_CHAPTER, types: more }].filter((g) => g.types.length > 0);
}

/**
 * The ruleset's sources: each `source` with entries, by name; an entry with none counts under
 * "Uncollected homebrew" by its author, or, when it's official (a primitive), under the official
 * source most of the ruleset's official entries name, or the ruleset's label when none does.
 * Official first, then by count, then by name.
 */
export function sourceList(entries: CountedEntry[], publisher: string, fallback: string): ContentsSource[] {
  const official = (e: CountedEntry) => e.author === 'publisher';
  const named = new Map<string, number>();
  for (const e of entries) if (official(e) && e.source) named.set(e.source, (named.get(e.source) ?? 0) + 1);
  const officialHome = [...named].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? fallback;
  const sources = new Map<string, ContentsSource>();
  for (const e of entries) {
    const isOfficial = official(e);
    const name = e.source ?? (isOfficial ? officialHome : UNCOLLECTED);
    const author = isOfficial ? publisher : e.author;
    const key = `${isOfficial}\u0000${name}\u0000${author}`;
    const source = sources.get(key) ?? { name, official: isOfficial, author, count: 0 };
    source.count += 1;
    sources.set(key, source);
  }
  return [...sources.values()].sort(
    (a, b) => Number(b.official) - Number(a.official) || b.count - a.count || a.name.localeCompare(b.name, 'en') || a.author.localeCompare(b.author, 'en'),
  );
}

/** The sidebar's model for one ruleset. */
export function contentsModel({ registry, ruleset, entries, rules, publisher, home, typeHref }: ContentsInput): ContentsModel {
  const config = registry[ruleset];
  if (!config) throw new Error(`No registered ruleset "${ruleset}"`);
  const counted = entries.filter((e) => Object.hasOwn(config.types, e.type));
  const counts = new Map<string, number>();
  for (const e of counted) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  const chapters = chapterGroups(config.chapters, Object.keys(config.types), counts).map((group) => ({
    label: group.label,
    types: group.types.map((type) => ({ type, plural: config.types[type]!.plural, count: counts.get(type)!, href: typeHref(type) })),
  }));
  return {
    ruleset,
    label: config.edition ? `${config.label} · ${config.edition}` : config.label,
    home,
    chapters,
    rules,
    sources: sourceList(counted, publisher, config.label),
  };
}

/**
 * Which of the sidebar's links a page marks current, from its path under the site base: the
 * landing page, a type (its list, or one of its entries' pages), or a rules page.
 */
export function currentLink(registry: Registry, path: string): string | undefined {
  const [ruleset, second = '', third = ''] = path.split('/');
  if (ruleset === undefined || !Object.hasOwn(registry, ruleset)) return undefined;
  if (second === '') return 'home';
  if (second === 'rules') return third ? `rules:${third}` : undefined;
  return Object.hasOwn(registry[ruleset]!.types, second) ? `type:${second}` : undefined;
}
