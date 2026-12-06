// Detail page margin data (docs/site.md#detail-page): link sections (rules as term chips,
// "Rules referenced" and "Mentions" for generic forward refs, one list per label with the page's
// own source first and other sources flagged) and build-time index of enriched RefTargets and
// similar entries.

import { at, refKeys } from '../../../scripts/build-index/facet-path.ts';
import { isOfficial } from '../../../rulesets/module.ts';
import type { RulesData } from '../../../lib/rules.ts';
import { entryKey } from '../../../scripts/validate/refs.ts';
import { countedRecord, officialSources, sourceKey, sourceName } from './contents.ts';
import { galleryConfig, type PhraseBooks, type Registry } from './gallery/config.ts';
import { facetData } from './gallery/facet-data.ts';
import { keyLine } from './key-line.ts';
import { allComponents, componentPath, entryNames, entryPath, refPaths, zoneTargets, type Entry, type LoadedEntry } from './library.ts';
import { phraseBook } from './phrases.ts';
import type { RefGroup, RefTarget } from './refs.ts';
import { primitiveCards } from './rules.ts';
import { SIMILAR_LIMIT, similarEntries, type SimilarCandidate } from './similar.ts';
import { typeKey } from './type-key.ts';

/** How many entry rows each margin link section shows before "Show all <n>". */
export const MARGIN_VISIBLE = 8;

/** What the margin compares each target against to order and flag different-source entries. */
export interface PageSource {
  sourceKey?: string;
  official: boolean;
}

export interface MarginSection {
  id: string;
  label: string;
  /** Ruleset primitives and groups, rendered as term chips. */
  rules: RefTarget[];
  /** Library entries, ordered with the page's source first, rendered as entry rows. */
  entries: RefTarget[];
}

export const isRuleTarget = (target: RefTarget): boolean => target.rule ?? target.path.includes('/rules/');

export const isDifferentSource = (target: RefTarget, page: PageSource): boolean =>
  target.sourceKey !== undefined && page.sourceKey !== undefined ? target.sourceKey !== page.sourceKey : target.official !== page.official;

/** Orders a label's entry targets with the page's own source first, preserving relative order within each side. */
export const orderSourceFirst = (targets: RefTarget[], page: PageSource): RefTarget[] => [
  ...targets.filter((t) => !isDifferentSource(t, page)),
  ...targets.filter((t) => isDifferentSource(t, page)),
];

const slug = (label: string): string =>
  label
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'links';

/**
 * Converts grouped forward refs and back-refs into the margin's sections:
 * - Generic forward refs split into "Rules referenced" (rule chips) and "Mentions" (entry rows).
 * - Other labels keep their ruleset label; rules render as chips and entries as rows, page's source first.
 * - Empty sections are dropped.
 */
export function marginLinkSections(
  forward: RefGroup[],
  back: RefGroup[],
  page: PageSource,
  genericForward: string = 'References',
): MarginSection[] {
  const raw: Omit<MarginSection, 'id'>[] = [];
  const push = (group: RefGroup, side: 'forward' | 'back') => {
    const rules = group.targets.filter(isRuleTarget);
    const entries = orderSourceFirst(group.targets.filter((t) => !isRuleTarget(t)), page);
    if (side === 'forward' && group.label === genericForward) {
      if (rules.length > 0) raw.push({ label: 'Rules referenced', rules, entries: [] });
      if (entries.length > 0) raw.push({ label: 'Mentions', rules: [], entries });
      return;
    }
    if (rules.length > 0 || entries.length > 0) raw.push({ label: group.label, rules, entries });
  };
  for (const group of forward) push(group, 'forward');
  for (const group of back) push(group, 'back');

  const taken = new Set<string>();
  return raw.map((section) => {
    const base = `margin-${slug(section.label)}`;
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return { id, ...section };
  });
}

interface IndexedEntry extends SimilarCandidate {
  target: RefTarget;
}

export interface MarginIndex {
  /** Enriched link targets for every rule, entry, component, and map zone. */
  targets: Map<string, RefTarget>;
  /** Up to six similar entries for a loaded entry (docs/site.md#detail-page). */
  similarFor(loaded: LoadedEntry): RefTarget[];
}

/**
 * Builds the detail-page margin index once for a loaded library: enriched `RefTarget`s (with
 * `rule`, `keyLine`, `sourceKey`, and `sourceName`) and per-type candidate tables for `similarFor`.
 */
export function buildMarginIndex(
  all: LoadedEntry[],
  rules: RulesData[],
  registry: Registry,
  books: PhraseBooks = phraseBook,
): MarginIndex {
  const names = entryNames(all, rules);
  const ruleAnchors = refPaths(rules);
  const ruleNamesMap = entryNames([], rules);
  const official = officialSources([
    ...all.map(({ entry }) => entry),
    ...allComponents(all).map(({ entry }) => entry),
    ...primitiveCards(rules).map(({ loaded }) => loaded.entry),
  ]);
  const sourceOf = (entry: Pick<Entry, 'ruleset' | 'source' | 'author'>) => {
    const c = countedRecord(entry, official);
    return { sourceKey: sourceKey(registry, c), sourceName: sourceName(registry, c) };
  };
  const config = galleryConfig(registry, facetData(registry, all, names, rules), books);

  const byType = new Map<string, IndexedEntry[]>();
  const byEntryKey = new Map<string, IndexedEntry>();
  const targets = new Map<string, RefTarget>();

  for (const [key, path] of ruleAnchors) {
    targets.set(key, {
      type: key.slice(0, key.indexOf('/')),
      name: ruleNamesMap.get(key) ?? key,
      path,
      official: true,
      rule: true,
    });
  }

  for (const loaded of all) {
    const { entry, derived } = loaded;
    const key = entryKey(entry);
    const info = config.types.get(typeKey(entry.ruleset, entry.type));
    const facetSource = { stats: entry.stats, derived };
    const facets = info ? Object.fromEntries(info.fields.map((def) => [def.path, def.ref ? refKeys(at(facetSource, def.path)) : at(facetSource, def.path)])) : {};
    const { sourceKey: sKey, sourceName: sName } = sourceOf(entry);
    const target: RefTarget = {
      type: entry.type,
      name: entry.name,
      path: entryPath(entry),
      official: isOfficial(entry),
      ...(info && { keyLine: keyLine(books(entry.ruleset), info, facets) }),
      sourceKey: sKey,
      sourceName: sName,
    };
    targets.set(key, target);
    const indexed: IndexedEntry = { key, ruleset: entry.ruleset, type: entry.type, name: entry.name, sourceKey: sKey, facets, target };
    const bucketKey = typeKey(entry.ruleset, entry.type);
    const bucket = byType.get(bucketKey) ?? [];
    bucket.push(indexed);
    byType.set(bucketKey, bucket);
    byEntryKey.set(`${entry.ruleset}:${key}`, indexed);
  }

  for (const c of allComponents(all)) {
    const { sourceKey: sKey, sourceName: sName } = sourceOf(c.entry);
    targets.set(entryKey(c.entry), {
      type: c.parent.type,
      name: `${c.parent.name} › ${c.entry.name}`,
      path: componentPath(c),
      official: isOfficial(c.entry),
      sourceKey: sKey,
      sourceName: sName,
    });
  }

  for (const { key, name, path, entry } of zoneTargets(all)) {
    const { sourceKey: sKey, sourceName: sName } = sourceOf(entry);
    targets.set(key, {
      type: entry.type,
      name,
      path,
      official: isOfficial(entry),
      sourceKey: sKey,
      sourceName: sName,
    });
  }

  const similarFor = (loaded: LoadedEntry): RefTarget[] => {
    const { entry } = loaded;
    const self = byEntryKey.get(`${entry.ruleset}:${entryKey(entry)}`);
    if (!self) return [];
    const bucket = byType.get(typeKey(entry.ruleset, entry.type)) ?? [];
    const similar = registry[entry.ruleset]?.types[entry.type]?.similar;
    return similarEntries(self, bucket, similar, SIMILAR_LIMIT).map((c) => c.target);
  };

  return { targets, similarFor };
}
