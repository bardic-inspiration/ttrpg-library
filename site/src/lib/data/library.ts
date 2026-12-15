// Reads every entry under content/ at build time, derives its values with its
// ruleset module, and links its refs (docs/content-model.md#references, docs/site.md#index-build step 3). Validation
// has already run in build:index, so entries here are known good.

import { isOfficial, linkedLibrary, type RulesetModule } from '#rulesets/module.ts';
import type { RefTarget } from '../entries/ref-groups.ts';
import { entryKey, entryZones, linkEntries, objectRefs, zoneKey, type Link, type Links, type RefEntry } from '#lib/refs.ts';
import { anchorId, ruleKey, rulePaths, typedGroups, type RulesData } from '#lib/rules.ts';

export interface Entry {
  ruleset: string;
  /** The work it belongs to within its ruleset, if any (docs/content-model.md#source-and-author). */
  source?: string;
  /** Who wrote it; `"publisher"` for official content. */
  author: string;
  type: string;
  id: string;
  name: string;
  /** Absent only on a component (docs/content-model.md#components), which never reaches a card or page of its own. */
  summary: string;
  description?: string;
  stats: unknown;
  image?: string;
  requires?: { ref: string; note?: string }[];
  meta: {
    createdAt: string;
    updatedAt?: string;
    source: { kind: string; issues?: number[]; gapFill?: string; license?: { id: string; author: string; url: string } };
  };
}

export interface LoadedEntry {
  entry: Entry;
  derived: Record<string, unknown>;
  /** Refs out of this entry, keyed `<type>/<id>`. */
  refs: Link[];
  /** Refs into this entry from other entries. */
  refBy: Link[];
  /** A page type's components, in the order its stats list them (docs/content-model.md#components). */
  components?: LoadedComponent[];
  /** The entries its page shows from other entries, loaded: an arrangement's cards and thumbnails (docs/content-model.md#arrangements), a character's class and options. */
  shown?: LoadedEntry[];
}

/** A component, loaded with its parent and shown only on the parent's page. */
export interface LoadedComponent {
  entry: Omit<Entry, 'summary'>;
  derived: Record<string, unknown>;
  refs: Link[];
  refBy: Link[];
  /** The parent's entry. */
  parent: Entry;
}

// The library's entries and ruleset modules (docs/site.md#library-root). A glob key's form depends
// on where the library sits, so modules are matched by the ruleset folder that ends the key.
const files = import.meta.glob<Entry>('@library/content/**/*.json', { eager: true, import: 'default' });
const modules = import.meta.glob<{ ruleset: RulesetModule }>('@library/rulesets/*/index.ts', { eager: true });

export function rulesetModule(id: string): RulesetModule {
  const module = Object.entries(modules).find(([key]) => key.endsWith(`/rulesets/${id}/index.ts`))?.[1];
  if (!module) throw new Error(`No ruleset module for "${id}"`);
  return module.ruleset;
}

/** Every file under content/ as written, components included: neither derived nor linked. */
export const rawEntries = (): Entry[] => Object.values(files);

/** Every entry under content/, derived and linked, sorted by name. */
export const loadEntries = (rules: RulesData[] = []): LoadedEntry[] => loadLibrary(Object.values(files), rules);

/** The primitives and groups of rules data as link ends (docs/rulesets.md#rules-data). */
export const ruleLinkables = (rules: RulesData[]): RefEntry[] =>
  rules.flatMap((data) => [
    ...data.primitives.map((p) => ({ file: ruleKey(p), ruleset: data.ruleset, type: p.type, id: p.id, stats: p.stats })),
    ...typedGroups(data).map((g) => ({
      file: ruleKey(g),
      ruleset: data.ruleset,
      type: g.type,
      id: g.id,
      ...(g.text ? { stats: g.text, statsPath: `${g.id}.text` } : { stats: {} }),
    })),
  ]);

/**
 * Whether a type is a page type: one that lists components (docs/content-model.md#components),
 * shown as an accordion page. Every other entry type is a card.
 */
export const isPageType = (ruleset: string, type: string, moduleFor: (id: string) => RulesetModule = rulesetModule): boolean =>
  (moduleFor(ruleset).definition.components ?? []).some((c) => c.parents.includes(type));

/** Links among entries, primitives, and groups, by key. */
export function linkAll(entries: Entry[], rules: RulesData[] = []): Map<string, Links> {
  return linkEntries([...entries.map((entry) => ({ ...entry, file: entryPath(entry) })), ...ruleLinkables(rules)]).links;
}

/**
 * Derives and links a set of entries, sorted by name. Refs to rules data
 * resolve when it's given. `moduleFor` defaults to the repo's rulesets.
 */
export function loadLibrary(
  entries: Entry[],
  rules: RulesData[] = [],
  moduleFor: (id: string) => RulesetModule = rulesetModule,
): LoadedEntry[] {
  const links = linkAll(entries, rules);
  // Values that read other entries, such as a class's spell list, join the entry's own (docs/rulesets.md#the-ruleset-module).
  // Each ruleset's refs resolve once, before any entry derives from them.
  const byRuleset = Map.groupBy(entries, (e) => e.ruleset);
  const libraries = new Map([...byRuleset].map(([id, group]) => [id, linkedLibrary(group, rules.find((r) => r.ruleset === id))]));
  const derive = (entry: Entry) => {
    const module = moduleFor(entry.ruleset);
    const own = module.derive(entry.type, entry.stats, rules.find((r) => r.ruleset === entry.ruleset));
    if (!module.deriveLinked) return own;
    return { ...own, ...module.deriveLinked(entry.type, entryKey(entry), entry.stats, libraries.get(entry.ruleset)!) };
  };
  const load = (entry: Entry) => ({
    entry,
    derived: derive(entry),
    ...(links.get(entryKey(entry)) ?? { refs: [], refBy: [] }),
  });
  // A component is loaded onto the entry that lists it by ref, in that order (docs/content-model.md#components).
  // Only an entry of a type that may list a component lists it; any other entry's ref to it is a link.
  const parentsOf = (entry: Entry) => (moduleFor(entry.ruleset).definition.components ?? []).find((c) => c.type === entry.type)?.parents;
  const components = new Map(entries.filter((entry) => parentsOf(entry)).map((entry) => [entryKey(entry), entry]));
  const loaded: LoadedEntry[] = entries
    .filter((entry) => !components.has(entryKey(entry)))
    .map((entry) => {
      const listed = [...new Set(objectRefs(entry.stats).map((r) => r.ref))].flatMap((key) => {
        const component = components.get(key);
        return component && parentsOf(component)!.includes(entry.type) ? [{ ...load(component), parent: entry }] : [];
      });
      return listed.length > 0 ? { ...load(entry), components: listed } : load(entry);
    })
    .sort((a, b) => a.entry.name.localeCompare(b.entry.name));
  // An arrangement loads the entries its parts show as cards or thumbnails, and any entry those its
  // module names (`shownRefs`, a character's class), in its own ruleset.
  const byKey = new Map(loaded.map((l) => [`${l.entry.ruleset}:${entryKey(l.entry)}`, l]));
  for (const l of loaded) {
    const keys = [...new Set([...shownKeys(l.entry.stats), ...(moduleFor(l.entry.ruleset).shownRefs?.(l.entry.type, l.entry.stats) ?? [])])];
    const shown = keys.flatMap((key) => byKey.get(`${l.entry.ruleset}:${key}`) ?? []);
    if (shown.length > 0) l.shown = shown;
  }
  return loaded;
}

/**
 * The keys of the entries an arrangement's parts embed (docs/content-model.md#arrangements): each
 * ref object in `stats.parts` whose `show` is `card` or `thumbnail`, and each `arrangement` part's
 * entry, which a module's page on screen shows as its card (docs/site/templates.md#parts), once each.
 */
export function shownKeys(stats: unknown): string[] {
  const found = new Set<string>();
  const walk = (value: unknown, contained = false): void => {
    if (Array.isArray(value)) return value.forEach((item) => walk(item));
    if (typeof value !== 'object' || value === null) return;
    const object = value as Record<string, unknown>;
    if (typeof object.ref === 'string' && (contained || object.show === 'card' || object.show === 'thumbnail')) found.add(object.ref);
    Object.entries(object).forEach(([key, item]) => walk(item, object.part === 'arrangement' && key === 'arrangement'));
  };
  walk((stats as { parts?: unknown } | null)?.parts);
  return [...found];
}

/** Every component in a loaded library, with its parent. */
export const allComponents = (all: LoadedEntry[]): LoadedComponent[] => all.flatMap((loaded) => loaded.components ?? []);

/** Where a component's section is: its parent's page, at `#<type>-<id>`. */
export const componentPath = (component: LoadedComponent): string =>
  `${entryPath(component.parent)}#${anchorId(entryKey(component.entry))}`;

export const entryPath = (entry: Pick<Entry, 'ruleset' | 'type' | 'id'>): string => `${entry.ruleset}/${entry.type}/${entry.id}/`;

/** A map's zones as link ends (docs/content-model.md#references): `map/<id>#<zone-id>` → "Map › Zone", at `#zone-<id>` on its page. */
export const zoneTargets = (all: LoadedEntry[]): { key: string; name: string; path: string; entry: Entry }[] =>
  all.flatMap(({ entry }) =>
    (entryZones(entry.stats) ?? []).map((zone) => ({ key: zoneKey(entryKey(entry), zone.id), name: `${entry.name} › ${zone.name}`, path: `${entryPath(entry)}#zone-${zone.id}`, entry })),
  );

/** `<type>/<id>` → name of an entry, primitive, group, or map zone, for rendering refs as names. */
export const entryNames = (all: LoadedEntry[], rules: RulesData[] = []): Map<string, string> =>
  new Map([
    ...rules.flatMap((data) => [
      ...data.primitives.map((p) => [ruleKey(p), p.name] as [string, string]),
      ...typedGroups(data).map((g) => [ruleKey(g), g.name] as [string, string]),
    ]),
    ...[...all, ...allComponents(all)].map(({ entry }) => [entryKey(entry), entry.name] as [string, string]),
    ...zoneTargets(all).map(({ key, name }) => [key, name] as [string, string]),
  ]);

/**
 * Primitive, group, and component key → path of its anchor: a rules page's, or a component's on its
 * parent's page. An entry's path needs no lookup.
 */
export const refPaths = (rules: RulesData[], all: LoadedEntry[] = []): Map<string, string> =>
  new Map([
    ...rules.flatMap((data) => [...rulePaths(data)]),
    ...allComponents(all).map((c) => [entryKey(c.entry), componentPath(c)] as [string, string]),
  ]);

/** `<type>/<id>` → link target, for the detail page's refs and back-refs: an entry's page, or a primitive's or group's anchor. */
export function refTargets(all: LoadedEntry[], rules: RulesData[] = []): Map<string, RefTarget> {
  const paths = refPaths(rules);
  const names = entryNames([], rules);
  return new Map([
    // A primitive or group is the ruleset's own rules, so official; an extension is an entry, below.
    ...[...paths].map(([key, path]) => [key, { type: key.slice(0, key.indexOf('/')), name: names.get(key) ?? key, path, official: true }] as [string, RefTarget]),
    ...all.map(({ entry }) => [entryKey(entry), { type: entry.type, name: entry.name, path: entryPath(entry), official: isOfficial(entry) }] as [string, RefTarget]),
    // A link to a component names its parent too, "Barbarian › Rage", since many parents share component names.
    ...allComponents(all).map(
      (c) =>
        [entryKey(c.entry), { type: c.entry.type, name: `${c.parent.name} › ${c.entry.name}`, path: componentPath(c), official: isOfficial(c.entry) }] as [string, RefTarget],
    ),
    // A link to a map's zone reads "Map › Zone", to the zone's anchor on the map's page.
    ...zoneTargets(all).map(({ key, name, path, entry }) => [key, { type: entry.type, name, path, official: isOfficial(entry) }] as [string, RefTarget]),
  ]);
}

/**
 * When `SITE_SAMPLE=1` (used by non-milestone PR builds to verify Astro templates without
 * rendering thousands of identical entry pages), keeps the first entry of each ruleset and type.
 */
export function sampleEntries<T extends { entry: { ruleset: string; type: string } }>(
  entries: T[],
  sample: boolean = process.env.SITE_SAMPLE === '1',
): T[] {
  if (!sample) return entries;
  const seen = new Set<string>();
  return entries.filter(({ entry }) => {
    const key = `${entry.ruleset}/${entry.type}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
