// What the Library offers (docs/site.md#gallery): the filters and sorts available and the
// defaults, all read from the registry (docs/site.md#type-registry).

import type { Facet, LibraryRecord, Registry } from '../../../../scripts/build-index/index.ts';
import { PUBLISHER } from '../../../../rulesets/module.ts';
import type { PhraseBook } from '../../../../lib/wording/book.ts';
import { phraseBook } from '../phrases.ts';
import { formerTypes } from '../redirects.ts';
import { typeKey } from '../type-key.ts';

export type { Facet, LibraryRecord, Registry };

/** A filterable path: a registry facet, or the `ruleset`, `source`, `author`, or `type` filter. */
export interface FilterDef {
  path: string;
  label: string;
  kind: 'range' | 'enum';
  format?: string;
  /** The phrase book vocabulary its values read with. */
  vocabulary?: string;
  order?: string[];
  /** Display labels for stored values, such as type ids to type labels, or a vocabulary's names. */
  labels?: Record<string, string>;
  /**
   * Values that stand for others: a bare type id for that type in every ruleset, and a renamed
   * type's old key for its current one (docs/site.md#redirects). Keys and values are case-folded.
   */
  aliases?: Record<string, string[]>;
  /** Its values are ref keys, read by their targets' names (in `labels`). */
  ref?: boolean;
  /** Its values are the type's groups, nested; a group matches every leaf group in it. */
  groups?: GroupInfo[];
  /** Its schema reads it as a chip (docs/content-model.md#display): the value alone on cards, chips in the filters. */
  display?: 'chip';
  /** A card field only: no filter or sort offers it (docs/site.md#type-registry). */
  cardOnly?: boolean;
  /** In a type's menu, the control its values show in (docs/site.md#type-registry `filters`). */
  control?: Control;
  /** Fixed column count for a chips filter (e.g. 2 for spell schools). */
  columns?: number;
}

/** A menu filter's control (docs/site.md#type-registry `filters`). */
export type Control = 'chips' | 'checkboxes' | 'range' | 'max' | 'toggle' | 'combobox';

export const CONTROLS: readonly Control[] = ['chips', 'checkboxes', 'range', 'max', 'toggle', 'combobox'];

/**
 * The kind of value a filter holds: a range or max control's min and max, else a list of values.
 * A range facet under chips holds its numbers as values.
 */
export const valueKind = (def: Pick<FilterDef, 'kind' | 'control'>): 'range' | 'enum' =>
  def.control === undefined ? def.kind : def.control === 'range' || def.control === 'max' ? 'range' : 'enum';

/** One entry of a type's `filters` in config/types.json. */
export interface FilterConfig {
  path: string;
  label?: string;
  control: Control;
  /** Optional phrase-book vocabulary override for this filter's labels (e.g. abbreviated abilities). */
  vocabulary?: string;
  /** Optional display label overrides by value key (e.g. shortened top-level equipment group names). */
  labels?: Record<string, string>;
  /** Fixed column count for a chips filter. */
  columns?: number;
}

/** One group a groups facet offers (docs/rulesets.md#rules-groups). */
export interface GroupInfo {
  id: string;
  /** A category reads by its `noun`, another group by its `qualifier`, else by its name: Weapon › Martial. */
  label: string;
  /** The group it nests in; a category has none. A union nests in its parent too. */
  parent?: string;
  /** The leaf groups it contains, which entries name: itself for a leaf, every leaf in it, or a union's parts'. */
  leaves: string[];
}

/** What the facets need besides the registry, from the build: ref targets' names and each grouped type's groups. */
export interface FacetData {
  /** `<type>/<id>` → name, for every value of a ref facet. */
  names: Record<string, string>;
  /** `<ruleset>/<type>` → its groups, in page order with unions last among their siblings. */
  groups: Record<string, GroupInfo[]>;
  /** Ruleset id → its publisher, the name an author of `"publisher"` reads as (docs/content-model.md#source-and-author). */
  publishers: Record<string, string>;
  /** `<ruleset>/<type>` → its facet paths whose schema declares `"display": "chip"` (docs/content-model.md#display). */
  chips: Record<string, string[]>;
}

export const NO_FACET_DATA: FacetData = { names: {}, groups: {}, publishers: {}, chips: {} };

export interface SortKey {
  path: string;
  dir: 'asc' | 'desc';
}

export interface GalleryConfig {
  /** The `ruleset`, `source`, `author`, and `type` filters, then every facet of every type, in registry order. */
  filters: FilterDef[];
  /** The type the Library opens on when the URL names none: the first ruleset's `defaultType`, else its first type. */
  defaultType: string;
  /** Ruleset id → its publisher (FacetData). */
  publishers: Record<string, string>;
  defaultSort: SortKey;
  /** Per type, keyed `<ruleset>/<type>`: its label, card fields, and facets in registry order. */
  types: Map<string, TypeInfo>;
}

export interface TypeInfo {
  ruleset: string;
  type: string;
  label: string;
  /** The type's plural label, which the Type dropdown lists. */
  plural: string;
  cardFields: FilterDef[];
  facets: FilterDef[];
  /** The registry's `filters`: the facets its menu offers, in order, each with its label and control. */
  filters: FilterDef[];
  /** The registry's `defaultSort`, which the redirect from the type's old gallery carries. */
  defaultSort: SortKey;
}

/** A type's key is also the type filter's value (docs/site.md#gallery). */
export { typeKey };

/** The pseudo-paths every record has besides its facets (docs/site.md#gallery "Sort"). */
export const NAME = 'name';
export const CREATED = 'createdAt';
export const TYPE = 'type';
export const RULESET = 'ruleset';
export const SOURCE = 'source';
export const AUTHOR = 'author';

/**
 * The ruleset set's filters (docs/site.md#gallery "Filters"): additive, so an entry is in the
 * results' scope when it matches any of them, and the other filters narrow that scope.
 */
export const SCOPE_PATHS: readonly string[] = [RULESET, SOURCE, AUTHOR];

export const isScopePath = (path: string): boolean => SCOPE_PATHS.includes(path);

/** The ruleset set a fresh Library starts with: the publisher's entries, the official content. */
export const defaultScope = (): Map<string, { kind: 'enum'; values: string[] }> => new Map([[AUTHOR, { kind: 'enum', values: [PUBLISHER] }]]);

/** The Library sorts by name until the reader picks a sort (docs/site.md#gallery "Sort"). */
export const LIBRARY_SORT: SortKey = { path: NAME, dir: 'asc' };

export function parseSortKey(value: string | undefined): SortKey | undefined {
  const match = /^(.+):(asc|desc)$/.exec(value ?? '');
  return match ? { path: match[1] as string, dir: match[2] as 'asc' | 'desc' } : undefined;
}

/**
 * A facet as a filter. A vocabulary's names become its labels (docs/site.md#wording), and so do
 * a ref facet's target names and a groups facet's group labels. A chip field's facet carries its display.
 */
const facetDef = (facet: Facet, ruleset: string, type: string, data: FacetData, books: PhraseBooks): FilterDef => {
  const { groups: grouped, ...own } = facet;
  const rest = data.chips[`${ruleset}/${type}`]?.includes(facet.path) ? { ...own, display: 'chip' as const } : own;
  if (grouped) {
    const groups = data.groups[`${ruleset}/${type}`] ?? [];
    return { ...rest, groups, labels: Object.fromEntries(groups.map((g) => [g.id, g.label])) };
  }
  if (facet.ref) return { ...rest, labels: data.names };
  const labels = facet.vocabulary === undefined ? undefined : books(ruleset)?.vocabulary[facet.vocabulary];
  return { ...rest, ...(labels ? { labels } : {}) };
};

/** A ruleset's phrase book by its id, or undefined for a ruleset with none. */
export type PhraseBooks = (ruleset: string) => PhraseBook | undefined;

/**
 * The Library's configuration (docs/site.md#gallery): every ruleset and type in the registry. `books`
 * gives each ruleset's phrase book, the repo's own by default.
 */
export function galleryConfig(registry: Registry, data: FacetData = NO_FACET_DATA, books: PhraseBooks = phraseBook): GalleryConfig {
  const types = new Map<string, TypeInfo>();
  const filters = new Map<string, FilterDef>();
  const typeLabels: Record<string, string> = {};
  const rulesetLabels: Record<string, string> = {};

  for (const [rulesetId, ruleset] of Object.entries(registry)) {
    rulesetLabels[rulesetId] = ruleset.label;
    for (const [typeId, type] of Object.entries(ruleset.types)) {
      typeLabels[typeKey(rulesetId, typeId)] = type.label;
      // A card-only facet is a card field, never a filter or a sort (docs/site.md#type-registry).
      const defs = type.facets.map((facet) => facetDef(facet, rulesetId, typeId, data, books));
      const facets = defs.filter((def) => !def.cardOnly);
      const cardFields = ((type.cardFields as string[] | undefined) ?? [])
        .map((path) => defs.find((facet) => facet.path === path))
        .filter((facet): facet is FilterDef => facet !== undefined);
      const menu = ((type.filters as FilterConfig[] | undefined) ?? []).flatMap((filter) => {
        const facet = facets.find((f) => f.path === filter.path);
        if (!facet) return [];
        const vocab = filter.vocabulary === undefined ? undefined : books(rulesetId)?.vocabulary[filter.vocabulary];
        const labels = vocab || filter.labels ? { ...facet.labels, ...vocab, ...filter.labels } : facet.labels;
        return [
          {
            ...facet,
            label: filter.label ?? facet.label,
            control: filter.control,
            ...(filter.vocabulary !== undefined && { vocabulary: filter.vocabulary }),
            ...(labels !== undefined && { labels }),
            ...(filter.columns !== undefined && { columns: filter.columns }),
          },
        ];
      });
      types.set(typeKey(rulesetId, typeId), {
        ruleset: rulesetId,
        type: typeId,
        label: type.label,
        plural: type.plural,
        cardFields,
        facets,
        filters: menu,
        defaultSort: parseSortKey(type.defaultSort as string | undefined) ?? LIBRARY_SORT,
      });
      for (const facet of facets) if (!filters.has(facet.path)) filters.set(facet.path, facet);
    }
  }

  const aliases = typeFilterAliases(registry);
  const rulesetFilter: FilterDef = { path: RULESET, label: 'Ruleset', kind: 'enum', order: Object.keys(rulesetLabels), labels: rulesetLabels };
  const sourceFilter: FilterDef = { path: SOURCE, label: 'Source', kind: 'enum' };
  const authorFilter: FilterDef = { path: AUTHOR, label: 'Author', kind: 'enum' };
  const typeFilter: FilterDef = {
    path: TYPE,
    label: 'Type',
    kind: 'enum',
    order: Object.keys(typeLabels),
    labels: typeLabels,
    ...(Object.keys(aliases).length > 0 && { aliases }),
  };
  const [firstRuleset, first] = Object.entries(registry)[0] ?? ['', undefined];
  const named = first?.defaultType;
  const defaultType = !first ? '' : typeKey(firstRuleset, named !== undefined && first.types[named] ? named : (Object.keys(first.types)[0] ?? ''));
  return {
    filters: [rulesetFilter, sourceFilter, authorFilter, typeFilter, ...filters.values()],
    defaultType,
    defaultSort: LIBRARY_SORT,
    types,
    publishers: data.publishers,
  };
}

/**
 * The type filter's aliases: a bare type id for every ruleset's type of that id, so `f.type=spell`
 * keeps working, and a former key, bare or qualified, for the current one.
 */
function typeFilterAliases(registry: Registry): Record<string, string[]> {
  const aliases: Record<string, string[]> = {};
  const add = (from: string, to: string) => {
    const list = (aliases[from.toLowerCase()] ??= []);
    if (!list.includes(to.toLowerCase())) list.push(to.toLowerCase());
  };
  for (const [ruleset, config] of Object.entries(registry)) for (const type of Object.keys(config.types)) add(type, typeKey(ruleset, type));
  for (const { ruleset, from, to } of formerTypes(registry)) {
    add(from, typeKey(ruleset, to));
    add(typeKey(ruleset, from), typeKey(ruleset, to));
  }
  return aliases;
}

/**
 * The definition a record reads a path by: its own type's facet, so a path two types share
 * keeps each type's vocabulary, order, and groups, else the Library's filter for the path.
 */
export function recordDef(config: GalleryConfig, record: Pick<LibraryRecord, 'ruleset' | 'type'>, path: string): FilterDef | undefined {
  return config.types.get(typeKey(record.ruleset, record.type))?.facets.find((f) => f.path === path) ?? filterDef(config, path);
}

/** The definition of a filter path: a known facet, `ruleset`, `source`, `author`, or `type`; undefined for any other path. */
export function filterDef(config: GalleryConfig, path: string): FilterDef | undefined {
  return config.filters.find((f) => f.path === path);
}

/** The part of an active filter the sort menu reads; the gallery state's filter values fit it. */
export type ActiveFilter = { kind: 'enum'; values: string[] } | { kind: 'range' };

/**
 * The active type: the type filter's one value, as `<ruleset>/<type>` (docs/site.md#gallery "URL
 * state"), or the default type while the filters name none.
 */
export function activeType(config: GalleryConfig, filters: ReadonlyMap<string, ActiveFilter> = new Map()): TypeInfo | undefined {
  const filter = filters.get(TYPE);
  const key = filter?.kind === 'enum' ? filter.values[0] : config.defaultType.toLowerCase();
  return [...config.types.entries()].find(([k]) => k.toLowerCase() === key)?.[1];
}

/**
 * Sort choices: name, date added, then each facet of the active type that isn't card-only, in
 * registry order (docs/site.md#gallery "Sort").
 */
export function sortChoices(config: GalleryConfig, filters?: ReadonlyMap<string, ActiveFilter>): { path: string; label: string }[] {
  const type = activeType(config, filters);
  return [
    { path: NAME, label: 'Name' },
    { path: CREATED, label: 'Date added' },
    ...(type?.facets ?? []).map((f) => ({ path: f.path, label: f.label })),
  ];
}

/** The sort to apply: the chosen one while the filters offer it, else the Library's default. */
export function validSort(config: GalleryConfig, sort: SortKey, filters?: ReadonlyMap<string, ActiveFilter>): SortKey {
  return sortChoices(config, filters).some((c) => c.path === sort.path) ? sort : config.defaultSort;
}
