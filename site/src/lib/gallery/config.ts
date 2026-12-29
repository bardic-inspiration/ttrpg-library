// What the Library offers (docs/site/gallery.md#gallery): the filters and sorts available and the
// defaults, all read from the registry (docs/site.md#type-registry).

import type { LibraryRecord } from '#lib/library-index.ts';
import type { CardConfig, Facet, Registry } from '#lib/registry.ts';
import { HOMEBREW, PUBLISHER } from '#rulesets/module.ts';
import type { PhraseBook } from '#lib/wording/book.ts';
import { capitalize } from '#lib/wording/grammar.ts';
import { phraseBook } from '../data/phrases.ts';
import { formerTypes } from '../data/redirects.ts';
import { typeKey } from '../data/type-key.ts';

export type { CardConfig, Facet, LibraryRecord, Registry };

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
  /** A range filter's preset ranges, `[min, max]`, with `null` for an open end (docs/site.md#type-registry `filters`). */
  presets?: Preset[];
}

/** A range filter's preset: `[min, max]`, either end `null` for open, as creature CR's `[17, null]` reads "17+". */
export type Preset = [number | null, number | null];

/** A menu filter's control (docs/site.md#type-registry `filters`). */
export type Control = 'chips' | 'checkboxes' | 'range' | 'toggle' | 'combobox' | 'segmented';

export const CONTROLS: readonly Control[] = ['chips', 'checkboxes', 'range', 'toggle', 'combobox', 'segmented'];

/**
 * The kind of value a filter holds: a range control's min and max, else a list of values. A range
 * facet under chips, such as a spell's level, holds its numbers as values.
 */
export const valueKind = (def: Pick<FilterDef, 'kind' | 'control'>): 'range' | 'enum' =>
  def.control === undefined ? def.kind : def.control === 'range' ? 'range' : 'enum';

/** One entry of a type's `filters` in config/types.json. */
export interface FilterConfig {
  path: string;
  label?: string;
  control: Control;
  presets?: Preset[];
}

/** The pseudo-path of the flags column: the type's toggle facets as lettered badges (docs/site.md#type-registry `columns`). */
export const FLAGS = 'flags';

/**
 * The pseudo-paths of a reviewable type's rating (docs/site/reviews.md#lists): the mean, the count of
 * live reviews, and the weighted score the Rating sort ranks by. They are joined onto records at view time, never stored.
 */
export const RATING = 'rating';
export const REVIEWS = 'reviews';
export const RATING_SCORE = 'ratingScore';

/** Rating filter values: the least raw mean an entry needs. */
export const RATING_MINIMUMS: readonly string[] = ['3', '4'];

/** One entry of a type's `columns` in config/types.json. */
export interface ColumnConfig {
  path: string;
  label?: string;
  priority?: 1 | 2;
  abbr?: string;
}

/** A list's layout (docs/site.md#type-registry `view`). */
export type ListView = 'table' | 'cards';

/** One of a type's table columns, resolved: a facet, or the flags column with the facets it shows. */
export interface ColumnDef {
  path: string;
  label: string;
  /** 2 hides first as the table narrows, then 1; none never hides. */
  priority?: 1 | 2;
  /** The facet it reads; absent for the flags column. */
  def?: FilterDef;
  /** The flags column's facets, each a lettered badge. */
  flags?: FilterDef[];
  /** The Rating column, which reads the joined rating. */
  rating?: true;
  /** Optional abbreviation vocabulary for the column's values (e.g. `classAbbr`). */
  abbr?: Record<string, string>;
}

/** One group a groups facet offers (docs/rulesets.md#rules-groups). */
export interface GroupInfo {
  id: string;
  /** A category reads by its `noun`, another group by its `qualifier`, else by its name: Weapon › Martial. */
  label: string;
  /** Its full name outside the nested menu when the label is a qualifier. */
  name?: string;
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
  /** The `<ruleset>/<type>` keys with a homebrew entry, which readers can review: the types whose lists offer a rating (docs/site/reviews.md#lists). */
  reviewable?: string[];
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
  /** Per type, keyed `<ruleset>/<type>`: its label, facets in registry order, and columns. */
  types: Map<string, TypeInfo>;
}

export interface TypeInfo {
  ruleset: string;
  type: string;
  label: string;
  /** The type's plural label, which the Type dropdown lists. */
  plural: string;
  facets: FilterDef[];
  /** Every facet in registry order, card-only ones included: what its key line reads (docs/site/gallery.md#key-lines). */
  fields: FilterDef[];
  /** The registry's `filters`: the facets its menu offers, in order, each with its label and control. */
  filters: FilterDef[];
  /** The registry's `defaultSort`, which the redirect from the type's old gallery carries. */
  defaultSort: SortKey;
  /** The registry's `columns`: the table's columns after the name (docs/site.md#type-registry). */
  columns: ColumnDef[];
  /** The registry's `view`: the layout its list opens in. */
  view: ListView;
  /** Whether the type has a homebrew entry, so its list offers the Rating column, filter, and sorts. */
  rated: boolean;
  /** Optional facet to group table rows by when sorted by that facet (`config/types.json`). */
  groupBy?: FilterDef;
  /** Optional card layout configuration (`config/types.json`). */
  card?: CardConfig;
}

/** A flag's letter: the first letter of its facet's label, "C" for Concentration. */
export const flagLetter = (def: Pick<FilterDef, 'label'>): string => capitalize(def.label).slice(0, 1);

/** A type's key is also the type filter's value (docs/site/gallery.md#gallery). */
export { typeKey };

/** The pseudo-paths every record has besides its facets (docs/site/gallery.md#gallery "Sort"). */
export const NAME = 'name';
export const CREATED = 'createdAt';
export const TYPE = 'type';
export const RULESET = 'ruleset';
export const SOURCE = 'source';
export const AUTHOR = 'author';

/**
 * The ruleset set's filters (docs/site/gallery.md#gallery "Filters"): additive, so an entry is in the
 * results' scope when it matches any of them, and the other filters narrow that scope.
 */
export const SCOPE_PATHS: readonly string[] = [RULESET, SOURCE, AUTHOR];

export const isScopePath = (path: string): boolean => SCOPE_PATHS.includes(path);

/** The ruleset set a fresh Library starts with: Official and Homebrew, so it holds every entry. */
export const defaultScope = (): Map<string, { kind: 'enum'; values: string[] }> => new Map([[AUTHOR, { kind: 'enum', values: [PUBLISHER, HOMEBREW] }]]);

/** The Library sorts by name until the reader picks a sort (docs/site/gallery.md#gallery "Sort"). */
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
    return { ...rest, groups, labels: Object.fromEntries(groups.map((g) => [g.id, g.name ?? g.label])) };
  }
  if (facet.ref) return { ...rest, labels: data.names };
  const labels = facet.vocabulary === undefined ? undefined : books(ruleset)?.vocabulary[facet.vocabulary];
  return { ...rest, ...(labels ? { labels } : {}) };
};

/** A ruleset's phrase book by its id, or undefined for a ruleset with none. */
export type PhraseBooks = (ruleset: string) => PhraseBook | undefined;

/**
 * The Library's configuration (docs/site/gallery.md#gallery): every ruleset and type in the registry. `books`
 * gives each ruleset's phrase book, the repo's own by default.
 */
export function galleryConfig(registry: Registry, data: FacetData = NO_FACET_DATA, books: PhraseBooks = phraseBook): GalleryConfig {
  const reviewable = new Set((data.reviewable ?? []).map((key) => key.toLowerCase()));
  const types = new Map<string, TypeInfo>();
  const filters = new Map<string, FilterDef>();
  const typeLabels: Record<string, string> = {};
  const rulesetLabels: Record<string, string> = {};

  for (const [rulesetId, ruleset] of Object.entries(registry)) {
    rulesetLabels[rulesetId] = ruleset.label;
    for (const [typeId, type] of Object.entries(ruleset.types)) {
      typeLabels[typeKey(rulesetId, typeId)] = type.label;
      // A card-only facet is shown in a column or on a key line, never a filter or a sort (docs/site.md#type-registry).
      const defs = type.facets.map((facet) => facetDef(facet, rulesetId, typeId, data, books));
      const facets = defs.filter((def) => !def.cardOnly);
      const menu: FilterDef[] = ((type.filters as FilterConfig[] | undefined) ?? []).flatMap((filter) => {
        const facet = facets.find((f) => f.path === filter.path);
        return facet ? [{ ...facet, label: filter.label ?? facet.label, control: filter.control, ...(filter.presets && { presets: filter.presets }) }] : [];
      });
      // The flags column shows the type's toggle filters, the facets that read true or false.
      const flags = menu.filter((f) => f.control === 'toggle');
      const columns = ((type.columns as ColumnConfig[] | undefined) ?? []).flatMap((column): ColumnDef[] => {
        const priority = column.priority === undefined ? {} : { priority: column.priority };
        if (column.path === FLAGS) return flags.length === 0 ? [] : [{ path: FLAGS, label: column.label ?? flags.map(flagLetter).join(' · '), ...priority, flags }];
        const def = defs.find((f) => f.path === column.path);
        const abbr = column.abbr ? books(rulesetId)?.vocabulary[column.abbr] : undefined;
        return def ? [{ path: def.path, label: column.label ?? def.label, ...priority, ...(abbr && { abbr }), def }] : [];
      });
      const rated = reviewable.has(typeKey(rulesetId, typeId).toLowerCase());
      if (rated) {
        columns.push({ path: RATING, label: 'Rating', rating: true, priority: 2 });
        menu.push({ path: RATING, label: 'Rating', kind: 'enum', control: 'segmented', labels: { '3': 'Rating 3★+', '4': 'Rating 4★+' } });
      }
      const groupBy = typeof type.groupBy === 'string' ? defs.find((f) => f.path === type.groupBy) : undefined;
      types.set(typeKey(rulesetId, typeId), {
        ruleset: rulesetId,
        type: typeId,
        label: type.label,
        plural: type.plural,
        facets,
        fields: defs,
        filters: menu,
        defaultSort: parseSortKey(type.defaultSort as string | undefined) ?? LIBRARY_SORT,
        columns,
        view: type.view === 'cards' ? 'cards' : 'table',
        rated,
        ...(groupBy !== undefined && { groupBy }),
        ...(type.card !== undefined && { card: type.card }),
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
 * The active type: the type filter's one value, as `<ruleset>/<type>` (docs/site/gallery.md#gallery "URL
 * state"), or the default type while the filters name none.
 */
export function activeType(config: GalleryConfig, filters: ReadonlyMap<string, ActiveFilter> = new Map()): TypeInfo | undefined {
  const filter = filters.get(TYPE);
  const key = filter?.kind === 'enum' ? filter.values[0] : config.defaultType.toLowerCase();
  return [...config.types.entries()].find(([k]) => k.toLowerCase() === key)?.[1];
}

/**
 * Sort choices: name, date added, each facet of the active type that isn't card-only, in
 * registry order, then the source, which the table's Source column sorts by (docs/site/gallery.md#gallery "Sort").
 */
export function sortChoices(config: GalleryConfig, filters?: ReadonlyMap<string, ActiveFilter>): { path: string; label: string }[] {
  const type = activeType(config, filters);
  return [
    { path: NAME, label: 'Name' },
    { path: CREATED, label: 'Date added' },
    ...(type?.facets ?? []).map((f) => ({ path: f.path, label: f.label })),
    ...(type?.rated ? [{ path: RATING, label: 'Rating' }, { path: REVIEWS, label: 'Reviews' }] : []),
    { path: SOURCE, label: 'Source' },
  ];
}

/** The sort to apply: the chosen one while the filters offer it, else the Library's default. */
export function validSort(config: GalleryConfig, sort: SortKey, filters?: ReadonlyMap<string, ActiveFilter>): SortKey {
  return sortChoices(config, filters).some((c) => c.path === sort.path) ? sort : config.defaultSort;
}
