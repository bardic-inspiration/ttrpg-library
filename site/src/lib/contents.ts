// The contents sidebar's data (docs/site.md#contents-sidebar): a ruleset's chapters, grouped by
// its registry `chapters` with a last "More" group for types no group names, and its sources,
// official first, then by count. Pure functions over the library's records, so the sidebar and its
// tests read the same rules.

import type { Registry } from './gallery/config.ts';

/** What the sidebar counts of one entry or carded primitive. */
export interface ContentsRecord {
  ruleset: string;
  type: string;
  source?: string;
  author: string;
}

export interface Chapter {
  type: string;
  plural: string;
  count: number;
}

export interface ChapterGroup {
  label: string;
  chapters: Chapter[];
}

export interface SourceItem {
  /** Which source it is, as `sourceKey` gives it for each of its entries. */
  key: string;
  /** The source's name; "Uncollected homebrew" for a homebrew author's entries with no source. */
  name: string;
  /** Its entries' shared `source`; none for entries counted by author alone. */
  source?: string;
  /** Its page's last path segment, unique in the ruleset (docs/site.md#source-pages). */
  slug: string;
  official: boolean;
  /** Who it's by: the ruleset's publisher for official content, else the entries' author. */
  author: string;
  count: number;
  /** Its count of entries by type. */
  types: Record<string, number>;
}

/** The label of the group that holds every type with entries that no `chapters` group names. */
export const MORE = 'More';

/** The name of a homebrew author's entries that belong to no source. */
export const UNCOLLECTED = 'Uncollected homebrew';

const PUBLISHER = 'publisher';

/**
 * A ruleset's chapters: its types with entries, each under the first `chapters` group that names
 * it, in the group's order, then the types no group names under "More", in registry order. A
 * group with no type that has entries is left out.
 */
export function chapterGroups(registry: Registry, ruleset: string, records: ContentsRecord[]): ChapterGroup[] {
  const config = registry[ruleset];
  if (!config) return [];
  const counts = new Map<string, number>();
  for (const record of records) {
    if (record.ruleset === ruleset && config.types[record.type]) counts.set(record.type, (counts.get(record.type) ?? 0) + 1);
  }
  const placed = new Set<string>();
  const chapter = (type: string): Chapter[] => {
    const count = counts.get(type);
    if (!count || placed.has(type)) return [];
    placed.add(type);
    return [{ type, plural: config.types[type]!.plural, count }];
  };
  const groups = (config.chapters ?? []).map((group) => ({ label: group.label, chapters: group.types.flatMap(chapter) }));
  const more = { label: MORE, chapters: Object.keys(config.types).flatMap(chapter) };
  return [...groups, more].filter((group) => group.chapters.length > 0);
}

/** The name of the source an entry counts under: its `source`, else the ruleset's label when it's official, else "Uncollected homebrew". */
export const sourceName = (registry: Registry, record: Pick<ContentsRecord, 'ruleset' | 'source' | 'author'>): string =>
  record.source ?? (record.author === PUBLISHER ? (registry[record.ruleset]?.label ?? record.ruleset) : UNCOLLECTED);

/** Text as a URL path segment: lower case, accents dropped, each run of other characters a hyphen. */
const slugify = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Which source of the sidebar's an entry counts under, as a key unique in the ruleset. */
export const sourceKey = (registry: Registry, record: Pick<ContentsRecord, 'ruleset' | 'source' | 'author'>): string =>
  `${record.author === PUBLISHER}\u0000${sourceName(registry, record)}\u0000${record.author}`;

/**
 * A ruleset's sources, one per `source` with entries. An entry with no `source` counts under
 * "Uncollected homebrew" by its author, or under the ruleset's own label by its publisher when
 * it's official, as a primitive is. Official sources come first, then by count, then by name.
 * Each source's slug is its name's, the Uncollected group's `uncollected-<author>`; a slug a
 * source earlier in the list took gains `-2`, `-3`, and so on.
 */
export function sourceList(registry: Registry, ruleset: string, publisher: string, records: ContentsRecord[]): SourceItem[] {
  const config = registry[ruleset];
  if (!config) return [];
  const sources = new Map<string, SourceItem>();
  for (const record of records) {
    if (record.ruleset !== ruleset || !config.types[record.type]) continue;
    const official = record.author === PUBLISHER;
    const name = sourceName(registry, record);
    const author = official ? publisher : record.author;
    const key = sourceKey(registry, record);
    const item = sources.get(key) ?? {
      key,
      name,
      ...(record.source !== undefined && { source: record.source }),
      slug: '',
      official,
      author,
      count: 0,
      types: {},
    };
    item.count += 1;
    item.types[record.type] = (item.types[record.type] ?? 0) + 1;
    sources.set(key, item);
  }
  const sorted = [...sources.values()].sort(
    (a, b) => Number(b.official) - Number(a.official) || b.count - a.count || a.name.localeCompare(b.name) || a.author.localeCompare(b.author),
  );
  const taken = new Set<string>();
  for (const item of sorted) {
    const base = (item.source === undefined && !item.official ? `uncollected-${slugify(item.author)}` : slugify(item.name)) || 'source';
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    taken.add(slug);
    item.slug = slug;
  }
  return sorted;
}

/** A source's page, as a path under the site base. */
export const sourcePath = (ruleset: string, slug: string): string => `${ruleset}/sources/${slug}/`;

/** The heading under the site name: the ruleset's label and its edition, "D&D 5e · 2024 rules". */
export const rulesetHeading = (registry: Registry, ruleset: string): string => {
  const config = registry[ruleset];
  if (!config) return '';
  return config.edition ? `${config.label} · ${config.edition}` : config.label;
};

/**
 * Which of the sidebar's links is the current page, from the page's path under the site base:
 * the landing page (`<ruleset>/`), a type (on its list or one of its detail pages), a rules page,
 * or a source page. Undefined for any other page.
 */
export function currentLink(ruleset: string, path: string): string | undefined {
  const parts = path.split('/').filter(Boolean);
  if (parts[0] !== ruleset) return undefined;
  if (parts.length === 1) return `${ruleset}/`;
  if (parts[1] === 'rules' || parts[1] === 'sources') return parts[2] ? `${ruleset}/${parts[1]}/${parts[2]}/` : undefined;
  return `${ruleset}/${parts[1]}/`;
}
