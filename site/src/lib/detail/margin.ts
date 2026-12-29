// Detail page margin data (docs/site/detail.md#detail-page): link sections (rules as term chips,
// "Rules referenced" and "Mentions" for generic forward refs, one list per label with the page's
// own source first and other sources flagged) and build-time index of enriched RefTargets and
// similar entries.

import registryJson from '@library/config/types.json' with { type: 'json' };
import { at, refKeys } from '#lib/library-index.ts';
import { isOfficial } from '#rulesets/module.ts';
import type { RulesData } from '#lib/rules.ts';
import { entryKey } from '#lib/refs.ts';
import { countedRecord, officialSources, sourceKey, sourceName } from '../shell/sidebar.ts';
import { galleryConfig, type PhraseBooks, type Registry } from '../gallery/config.ts';
import { facetData } from '../gallery/facet-data.ts';
import { keyLine } from '../entries/key-line.ts';
import { allComponents, componentPath, entryNames, entryPath, refPaths, zoneTargets, type Entry, type LoadedEntry } from '../data/library.ts';
import { phraseBook } from '../data/phrases.ts';
import type { RefGroup, RefTarget } from '../entries/ref-groups.ts';
import { SIMILAR_LIMIT, similarEntries, type SimilarCandidate } from './similar.ts';
import { typeKey } from '../data/type-key.ts';

/** How many entry rows each margin link section shows before "Show all <n>". */
export const MARGIN_VISIBLE = 8;

/** What the margin compares each target against to order and flag different-source entries. */
export interface PageSource {
  sourceKey?: string;
  official: boolean;
}

export interface MarginTab {
  id: string;
  label: string;
  /** Library entries in this category, ordered with the page's source first. */
  entries: RefTarget[];
}

export interface MarginSection {
  id: string;
  label: string;
  /** Ruleset primitives and groups, rendered as term chips. */
  rules: RefTarget[];
  /** Library entries, ordered with the page's source first, rendered as entry rows. */
  entries: RefTarget[];
  /** Display-category tabs when back-references span multiple categories. */
  tabs?: MarginTab[];
}

export const isRuleTarget = (target: RefTarget): boolean => target.rule ?? target.path.includes('/rules/');

export const isDifferentSource = (target: RefTarget, page: PageSource): boolean =>
  target.sourceKey !== undefined && page.sourceKey !== undefined ? target.sourceKey !== page.sourceKey : target.official !== page.official;

/** Groups rows by source, the page’s first, and alphabetizes each source after merges. */
export function orderSourceFirst(targets: RefTarget[], page: PageSource): RefTarget[] {
  const groups = new Map<string, RefTarget[]>([['', []]]);
  for (const target of targets) {
    const source = isDifferentSource(target, page) ? target.sourceKey ?? target.sourceName ?? String(target.official) : '';
    const group = groups.get(source) ?? [];
    group.push(target);
    groups.set(source, group);
  }
  return [...groups.values()].flatMap((group) => group.sort((a, b) => a.name.localeCompare(b.name)));
}

const slug = (label: string): string =>
  label
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'links';

type RulesetConfig = Registry[string];

const DEFAULT_CONFIG = (registryJson as unknown as Registry)['dnd-5e-2024'];
const COMPONENT_TYPES = new Set(['class-feature', 'class-option', 'species-trait']);
const BACK_CONSOLIDATED = new Set(['Cast by', 'Referenced by']);
const REFERENCED_BY = 'Referenced by';
const REQUIRED_BY = 'Required by';

const dedupeTargets = (targets: RefTarget[]): RefTarget[] => {
  const seen = new Set<string>();
  const result: RefTarget[] = [];
  for (const target of targets) {
    if (seen.has(target.path)) continue;
    seen.add(target.path);
    result.push(target);
  }
  return result;
};

/** Maps a target's type to its display category in `Referenced by` tabs using `config/types.json` metadata. */
function refCategory(type: string, config: RulesetConfig | undefined): { id: string; label: string } {
  // Character entries share the tab with the features and options they refer to.
  const categoryType = type === 'character' || COMPONENT_TYPES.has(type) ? 'class' : type;
  const chapter = config?.chapters?.find((group) => group.types.includes(categoryType));
  if (chapter?.types.includes('class')) return { id: 'character', label: chapter.label };
  if (chapter?.types.includes('encounter')) return { id: 'adventures', label: chapter.label };
  const label = config?.types[type]?.plural ?? type;
  return { id: slug(label), label };
}

/** Category tab order derived from `config/types.json` chapters followed by registered types. */
function categoryOrder(config: RulesetConfig | undefined): Map<string, number> {
  const order = new Map<string, number>();
  const types = [
    ...(config?.chapters ?? []).flatMap((group) => group.types),
    ...Object.keys(config?.types ?? {}),
  ];
  for (const type of types) {
    const { id } = refCategory(type, config);
    if (!order.has(id)) order.set(id, order.size);
  }
  return order;
}

/** Groups back-reference entries into category tabs when they span at least two display categories. */
function tabbedCategories(entries: RefTarget[], page: PageSource, config: RulesetConfig | undefined): MarginTab[] | undefined {
  const buckets = new Map<string, MarginTab>();
  for (const entry of entries) {
    const cat = refCategory(entry.type, config);
    const bucket = buckets.get(cat.id);
    if (bucket) bucket.entries.push(entry);
    else buckets.set(cat.id, { id: cat.id, label: cat.label, entries: [entry] });
  }
  if (buckets.size < 2) return undefined;
  const order = categoryOrder(config);
  return [...buckets.values()]
    .sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER))
    .map((tab) => {
      const type = tab.entries[0]!.type;
      const single = tab.entries.every((entry) => entry.type === type);
      const label = (single && config?.types[type]?.plural) || tab.label;
      return { ...tab, label, entries: orderSourceFirst(tab.entries, page) };
    });
}

/**
 * Converts grouped forward refs and back-refs into the margin's sections:
 * - Generic forward refs split into "Rules referenced" (rule chips) and "Mentions" (entry rows).
 * - Duplicate section labels across forward and back refs (such as "Classes") merge source-first.
 * - Back-references across "Cast by" / "Referenced by" spanning >= 2 display categories consolidate
 *   into a single tabbed "Referenced by" section; single-category back-refs stay untabbed.
 * - Other labels keep their ruleset label; rules render as chips and entries as rows, page's source first.
 * - Empty sections are dropped.
 */
export function marginLinkSections(
  forward: RefGroup[],
  back: RefGroup[],
  page: PageSource,
  genericForward: string = 'References',
  config: RulesetConfig | undefined = DEFAULT_CONFIG,
): MarginSection[] {
  interface RawSection extends Omit<MarginSection, 'id'> {
    fromBack: boolean;
  }
  const raw: RawSection[] = [];
  const byLabel = new Map<string, RawSection>();

  const addSection = (label: string, rules: RefTarget[], entries: RefTarget[], fromBack: boolean) => {
    const cleanRules = dedupeTargets(rules);
    const cleanEntries = orderSourceFirst(dedupeTargets(entries), page);
    if (cleanRules.length === 0 && cleanEntries.length === 0) return;
    const existing = byLabel.get(label);
    if (existing) {
      existing.rules = dedupeTargets([...existing.rules, ...cleanRules]);
      existing.entries = orderSourceFirst(dedupeTargets([...existing.entries, ...cleanEntries]), page);
      existing.fromBack = existing.fromBack && fromBack;
      return;
    }
    const section: RawSection = { label, rules: cleanRules, entries: cleanEntries, fromBack };
    raw.push(section);
    byLabel.set(label, section);
  };

  const push = (group: RefGroup, side: 'forward' | 'back') => {
    const rules = group.targets.filter(isRuleTarget);
    const entries = group.targets.filter((t) => !isRuleTarget(t));
    if (side === 'forward' && group.label === genericForward) {
      addSection('Rules referenced', rules, [], false);
      addSection('Mentions', [], entries, false);
      return;
    }
    addSection(group.label, rules, entries, side === 'back');
  };

  for (const group of forward) push(group, 'forward');
  for (const group of back) push(group, 'back');

  const consolidated = raw.filter((s) => s.fromBack && BACK_CONSOLIDATED.has(s.label));
  if (consolidated.length > 0) {
    const allEntries = dedupeTargets(consolidated.flatMap((s) => s.entries));
    const tabs = tabbedCategories(allEntries, page, config);
    if (tabs) {
      const allRules = dedupeTargets(consolidated.flatMap((s) => s.rules));
      const firstIndex = raw.indexOf(consolidated[0]!);
      const merged: RawSection = { label: REFERENCED_BY, rules: allRules, entries: [], tabs, fromBack: true };
      const kept = raw.filter((s) => !(s.fromBack && BACK_CONSOLIDATED.has(s.label)));
      const insertAt = Math.min(firstIndex, kept.length);
      kept.splice(insertAt, 0, merged);
      raw.splice(0, raw.length, ...kept);
    }
  }

  for (const section of raw) {
    if (!section.fromBack || section.label !== REQUIRED_BY) continue;
    const tabs = tabbedCategories(section.entries, page, config);
    if (tabs) {
      section.tabs = tabs;
      section.entries = [];
    }
  }

  const taken = new Set<string>();
  return raw.map(({ fromBack: _fromBack, ...section }) => {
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
  /** Up to six similar entries for a loaded entry (docs/site/detail.md#detail-page). */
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
      ...(entry.type === 'item' && typeof facets['stats.rarity'] === 'string' && { rarity: facets['stats.rarity'] }),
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
    const parent = targets.get(entryKey(c.parent));
    targets.set(entryKey(c.entry), {
      type: c.parent.type,
      name: `${c.parent.name} › ${c.entry.name}`,
      path: componentPath(c),
      official: isOfficial(c.entry),
      ...(parent?.keyLine !== undefined && { keyLine: parent.keyLine }),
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
