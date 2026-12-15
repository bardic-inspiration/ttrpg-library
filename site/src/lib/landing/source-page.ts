// A source's page (docs/site/landing.md#source-pages): its line, a section per type with entries in it,
// each naming its first entries, and the link that opens the type's page on this source alone.
// Pure functions over the sidebar's data and the landing page's records, so the page and its tests
// read the same rules.

import type { Link } from '#lib/refs.ts';
import { collectionKey } from '../collection/store.ts';
import type { ChapterGroup, SourceItem } from '../shell/sidebar.ts';
import type { Registry } from '../gallery/config.ts';
import { typePath } from '../gallery/library-url.ts';
import type { LandingRecord } from './landing.ts';

/** How many entries a type's section names. */
export const SECTION_ENTRIES = 12;

export interface SourceSection {
  type: string;
  plural: string;
  count: number;
  /** Its first entries by name, each with its page under the site base, and its key line. */
  entries: { name: string; path: string; keyLine: string }[];
  /** Every entry of this type in this source, by name, as `<ruleset>/<type>/<id>` keys, for the detail page's set. */
  keys: string[];
  /** The type's page with Sources set to this source, under the site base. */
  browse: string;
}

export interface IncludedVariantRule {
  name: string;
  path: string;
  keyLine: string;
  /** Total entries across the library that declare `requires` on this variant rule. */
  dependentCount: number;
}

export interface ExternalVariantRuleDependency {
  name: string;
  path: string;
  keyLine: string;
  source: string;
  official: boolean;
  /** Entries in the current source that require this external variant rule, sorted by name. */
  requiredBy: { name: string; path: string; type: string; keyLine: string }[];
}

export interface SourceDependencies {
  included: IncludedVariantRule[];
  external: ExternalVariantRuleDependency[];
}

const PUBLISHER = 'publisher';
const VARIANT_RULE = 'variant-rule';
const isRequiresLink = (link: Pick<Link, 'path'>) => link.path.startsWith('requires[');
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });

/**
 * The Library query that sets Sources to one source (docs/site/gallery.md#gallery "Filters"): an official
 * source is the Official box, a homebrew source its Source value, and the Uncollected group its
 * author's Author value.
 */
export function browseQuery(source: SourceItem): string {
  if (source.official) return `f.author=${PUBLISHER}`;
  if (source.source !== undefined) return `f.source=${encodeURIComponent(source.source)}`;
  return `f.author=${encodeURIComponent(source.author)}`;
}

/** "by Wizards of the Coast · 965 entries in 8 chapters". */
export function sourceLine(source: SourceItem): string {
  const chapters = Object.keys(source.types).length;
  const n = (count: number, one: string, many: string) => `${count.toLocaleString('en')} ${count === 1 ? one : many}`;
  return `by ${source.author} · ${n(source.count, 'entry', 'entries')} in ${n(chapters, 'chapter', 'chapters')}`;
}

/**
 * A source's sections: one per type it has entries of, in the chapters' order, each naming its
 * first twelve entries by name, and carrying every key for the detail set.
 */
export function sourceSections(registry: Registry, ruleset: string, groups: ChapterGroup[], source: SourceItem, records: LandingRecord[]): SourceSection[] {
  const types = registry[ruleset]?.types ?? {};
  const own = records.filter((r) => r.ruleset === ruleset && r.sourceKey === source.key);
  const query = browseQuery(source);
  return groups
    .flatMap((group) => group.chapters.map((c) => c.type))
    .flatMap((type) => {
      const count = source.types[type];
      if (!count) return [];
      const sorted = own
        .filter((r) => r.type === type)
        .sort(byName);
      const entries = sorted.slice(0, SECTION_ENTRIES).map(({ name, path, keyLine }) => ({ name, path, keyLine }));
      const keys = sorted.map(collectionKey);
      return [{ type, plural: types[type]!.plural, count, entries, keys, browse: `${typePath(ruleset, type)}?${query}` }];
    });
}

/**
 * Derives a source's variant-rule footprint from entry-level `requires` links:
 * 1. `included`: variant rules belonging to this source, with total library dependent counts.
 * 2. `external`: variant rules outside this source required by entries in this source, grouped by target.
 */
export function sourceDependencies(
  source: Pick<SourceItem, 'key'>,
  ruleset: string,
  records: LandingRecord[],
  allLinks: Map<string, { refs: readonly Link[]; refBy: readonly Link[] }>,
): SourceDependencies {
  const rulesetRecords = records.filter((r) => r.ruleset === ruleset);
  const byEntryKey = new Map(rulesetRecords.map((r) => [`${r.type}/${r.id}`, r]));
  const own = rulesetRecords.filter((r) => r.sourceKey === source.key);

  const included: IncludedVariantRule[] = own
    .filter((r) => r.type === VARIANT_RULE)
    .sort(byName)
    .map((r) => {
      const links = allLinks.get(collectionKey(r));
      const dependents = new Set((links?.refBy ?? []).filter(isRequiresLink).map((l) => l.key));
      return { name: r.name, path: r.path, keyLine: r.keyLine, dependentCount: dependents.size };
    });

  const externalMap = new Map<string, { target: LandingRecord; requiredBy: Map<string, LandingRecord> }>();
  for (const record of own) {
    const refs = allLinks.get(collectionKey(record))?.refs ?? [];
    for (const link of refs) {
      if (!isRequiresLink(link)) continue;
      const target = byEntryKey.get(link.key);
      if (!target || target.type !== VARIANT_RULE || target.sourceKey === source.key) continue;
      let group = externalMap.get(link.key);
      if (!group) {
        group = { target, requiredBy: new Map() };
        externalMap.set(link.key, group);
      }
      group.requiredBy.set(collectionKey(record), record);
    }
  }

  const external: ExternalVariantRuleDependency[] = [...externalMap.values()]
    .sort((a, b) => byName(a.target, b.target))
    .map(({ target, requiredBy }) => ({
      name: target.name,
      path: target.path,
      keyLine: target.keyLine,
      source: target.source,
      official: target.author === PUBLISHER,
      requiredBy: [...requiredBy.values()]
        .sort(byName)
        .map(({ name, path, type, keyLine }) => ({ name, path, type, keyLine })),
    }));

  return { included, external };
}
