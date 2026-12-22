// A source's page (docs/site/landing.md#source-pages): a section per type with entries in it,
// each with what its entries are as a set, and the link that opens the type's page on this source alone.
// Pure functions over the sidebar's data and the landing page's records, so the page and its tests
// read the same rules.

import type { Link } from '#lib/refs.ts';
import { collectionKey } from '../collection/store.ts';
import type { ChapterGroup, SourceItem } from '../shell/sidebar.ts';
import type { DigestConfig } from '#lib/registry.ts';
import { list } from '#lib/wording/grammar.ts';
import { toPlain } from '#lib/wording/phrase.ts';
import type { FilterDef, Registry } from '../gallery/config.ts';
import { displayValue } from '../gallery/values.ts';
import { typePath } from '../gallery/library-url.ts';
import type { LandingRecord } from './landing.ts';

/** How many cards a type's section holds at most. */
export const SECTION_ENTRIES = 12;

export interface SourceSection {
  type: string;
  plural: string;
  count: number;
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

/** The share of a section's entries its two most common values must cover for its digest to name them. */
const MOSTLY = 0.6;

/**
 * What a section's entries are as a set, from its type's registry `digest`: the least and greatest
 * value of its `range` facet, the facet's label before a number ("CR 1/8 to 17", "Cantrip to Level
 * 6", "Uncommon to Legendary"), then its `common` facet's values: both when there are one or two,
 * "mostly" the top two when they cover most entries, else none. Undefined for a single entry, or
 * when the range holds fewer than two values.
 */
export function sectionDigest(digest: DigestConfig | undefined, fields: FilterDef[], entries: Record<string, unknown>[]): string | undefined {
  if (!digest || entries.length < 2) return undefined;
  const field = (path: string): FilterDef => {
    const def = fields.find((d) => d.path === path);
    if (!def) throw new Error(`config/types.json: digest path "${path}" is not one of its type's facets`);
    return def;
  };
  const range = field(digest.range);
  const rank = (value: unknown): number => (typeof value === 'number' ? value : (range.order ?? []).indexOf(String(value)));
  const values = [...new Set(entries.map((e) => e[range.path]).filter((v) => v !== undefined && v !== null))].sort((a, b) => rank(a) - rank(b));
  if (values.length < 2) return undefined;
  const ends = [values[0], values.at(-1)].map((value) => displayValue(range, value));
  const numeric = ends.map((end) => /^\d/.test(end));
  const low = numeric[0] ? `${range.label} ${ends[0]}` : ends[0]!;
  const high = numeric[1] && !numeric[0] ? `${range.label} ${ends[1]}` : ends[1]!;
  const span = `${low} to ${high}`;
  if (digest.common === undefined) return span;

  const common = field(digest.common);
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const value = entry[common.path];
    if (value === undefined || value === null) continue;
    const name = displayValue(common, value);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const top = [...counts].sort(([a, m], [b, n]) => n - m || a.localeCompare(b, 'en')).slice(0, 2);
  if (top.length === 0 || top.reduce((n, [, count]) => n + count, 0) < entries.length * MOSTLY) return span;
  const names = toPlain(list(top.map(([name]) => name), 'and'));
  return `${span}, ${counts.size > 2 ? 'mostly ' : ''}${names}`;
}

/**
 * A source's sections: one per type it has entries of, in the chapters' order, each carrying every
 * key for the detail set.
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
      const keys = own
        .filter((r) => r.type === type)
        .sort(byName)
        .map(collectionKey);
      return [{ type, plural: types[type]!.plural, count, keys, browse: `${typePath(ruleset, type)}?${query}` }];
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
