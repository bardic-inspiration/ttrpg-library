// A ruleset's landing page data (docs/site/landing.md#landing-page): its quick reference, its chapter
// tiles and the line over them, its sources' type bars, and its recently added entries and their
// source lines. Pure functions over the
// registry, the rules data, and the library's records, so the page and its tests read the same rules.

import { ruleKey, ruleNames, rulePaths, type RulesData } from '#lib/rules.ts';
import type { ChapterGroup, SourceItem } from '../shell/sidebar.ts';
import type { Registry } from '../gallery/config.ts';
import { isReviewable } from '../reviews/rules.ts';

/** One rule chip: the rule's name, and its section's path under the site base. */
export interface RuleChip {
  key: string;
  name: string;
  path: string;
}

export interface QuickReferenceGroup {
  label: string;
  chips: RuleChip[];
}

/**
 * A ruleset's quick reference, from its registry `quickReference`: each group's rules, as chips.
 * A `type` group lists every primitive of that rules type, by name (not its extensions, which are
 * entries); a `refs` group lists the named primitives and groups in its order. A key the rules
 * data doesn't have is left out, and so is a group left with none.
 */
export function quickReference(registry: Registry, ruleset: string, data: RulesData | undefined): QuickReferenceGroup[] {
  const groups = registry[ruleset]?.quickReference ?? [];
  if (!data) return [];
  const names = ruleNames(data);
  const paths = rulePaths(data);
  const chip = (key: string): RuleChip[] => {
    const name = names.get(key);
    const path = paths.get(key);
    return name !== undefined && path !== undefined ? [{ key, name, path }] : [];
  };
  return groups
    .map((group) => ({
      label: group.label,
      chips: 'type' in group ? data.primitives.filter((p) => p.type === group.type).flatMap((p) => chip(ruleKey(p))) : group.refs.flatMap(chip),
    }))
    .filter((group) => group.chips.length > 0);
}

/** What the landing page reads of one entry. */
export interface LandingRecord {
  ruleset: string;
  type: string;
  id: string;
  name: string;
  /** Its page, under the site base. */
  path: string;
  createdAt: string;
  /** The name of the source it counts under in the sidebar (docs/site/shell.md#contents-sidebar). */
  source: string;
  /** That source's key (`sourceKey` in lib/shell/sidebar.ts). */
  sourceKey: string;
  /** Its `author`: "publisher" for official content. */
  author: string;
  /** Its key line (docs/site/gallery.md#key-lines): "CR 10 · Aberration", or its type's label. */
  keyLine: string;
}

/** How many official names the landing search suggests, so its page carries a lean list. */
export const SUGGESTIONS = 48;

/**
 * The names the landing search cycles through: official entries of the ruleset, spread evenly through them in name order when there are more than `SUGGESTIONS`.
 */
export function suggestionNames(ruleset: string, records: LandingRecord[]): string[] {
  const names = [...new Set(records.filter((r) => r.ruleset === ruleset && r.author === 'publisher').map((r) => r.name))].sort((a, b) =>
    a.localeCompare(b, 'en', { sensitivity: 'base' }),
  );
  if (names.length <= SUGGESTIONS) return names;
  return Array.from({ length: SUGGESTIONS }, (_, i) => names[Math.floor((i * names.length) / SUGGESTIONS)]!);
}

/** One part of a source's type bar: a type with entries in it, and how many. */
export interface SourcePart {
  type: string;
  count: number;
  /** "12 creatures", "1 spell": the count and the type's plural or label, in lower case. */
  words: string;
}

/**
 * A source's entries by type, in the chapters' order (the order of the landing page's tiles), each
 * worded by its count.
 */
export function sourceParts(registry: Registry, ruleset: string, groups: ChapterGroup[], source: SourceItem): SourcePart[] {
  const types = registry[ruleset]?.types ?? {};
  const order = groups.flatMap((group) => group.chapters.map((c) => c.type));
  return order.flatMap((type) => {
    const count = source.types[type];
    if (!count) return [];
    const noun = count === 1 ? types[type]!.label : types[type]!.plural;
    return [{ type, count, words: `${count.toLocaleString('en')} ${noun.toLowerCase()}` }];
  });
}

/**
 * The line over the chapters: "<n> entries and <m> rules", the entries being every tile's count and
 * the rules every rules page's count of sections.
 */
export function chaptersLine(tiles: { count: number }[], rules: { sections?: number }[]): string {
  const entries = tiles.reduce((n, tile) => n + tile.count, 0);
  const sections = rules.reduce((n, page) => n + (page.sections ?? 0), 0);
  const count = (n: number, one: string, many: string) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
  return `${count(entries, 'entry', 'entries')} and ${count(sections, 'rule', 'rules')}`;
}

/** A recent entry's source line: the source it counts under, then its author when it's homebrew. */
export const recentLine = (record: Pick<LandingRecord, 'source' | 'author'>): string =>
  record.author === 'publisher' ? record.source : `${record.source} · ${record.author}`;

/** How many entries Recently added lists. */
export const RECENT = 8;

/** How many entries Top rated lists. */
export const TOP_RATED = 8;

/** A ruleset's eight most recently created entries, newest first, then by name. */
export function recentlyAdded(ruleset: string, records: LandingRecord[]): LandingRecord[] {
  return records
    .filter((r) => r.ruleset === ruleset)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
    .slice(0, RECENT);
}

/** What Top rated reads of one reviewable entry: its row, whose rating the island joins on. */
export interface RatedCandidate {
  /** The Collection's key, `<ruleset>/<type>/<id>`, which reviews carry. */
  key: string;
  type: string;
  name: string;
  path: string;
  keyLine: string;
  /** Its source line: the source, then "· by <author>". */
  line: string;
}

/** A ruleset's reviewable (homebrew) entries, by name, as Top rated's candidates; official entries are never reviewed. */
export function ratedCandidates(ruleset: string, records: LandingRecord[]): RatedCandidate[] {
  return records
    .filter((r) => r.ruleset === ruleset && isReviewable(r))
    .map((r) => ({ key: `${r.ruleset}/${r.type}/${r.id}`, type: r.type, name: r.name, path: r.path, keyLine: r.keyLine, line: `${r.source} · by ${r.author}` }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}
