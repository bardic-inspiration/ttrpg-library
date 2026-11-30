// The Library's menu (docs/site.md#gallery "Filters"): the Type dropdown's options, Sources, with
// Official and Homebrew and the homebrew sources and authors, and the active type's filters, flat,
// each in its registry control. Pure, so the island only renders it.

import { HOMEBREW, PUBLISHER, isOfficial } from '../../../../rulesets/module.ts';
import { AUTHOR, SOURCE, activeType, filterDef, isScopePath, type FilterDef, type GalleryConfig, type LibraryRecord, type TypeInfo, typeKey } from './config.ts';
import { isActive, type FilterValue, type GalleryState } from './state.ts';
import { displayValue, enumValues, valueAt } from './values.ts';
import { applyFilters, bounds, chips, hasValues, matchedFilters, searchNames, stops, withoutFilter } from './view.ts';

/** One checkable value: a filter's value, or a group with the groups nested in it. */
export interface ValueNode {
  key: string;
  label: string;
  count: number;
  selected: boolean;
  children: ValueNode[];
}

/** One option of the Type dropdown: a type, by its plural label, with its count. */
export interface TypeOption {
  key: string;
  label: string;
  count: number;
  selected: boolean;
}

/** One of the active type's filters, in its control. */
export type FilterNode =
  | { kind: 'chips' | 'checkboxes' | 'combobox'; def: FilterDef; values: ValueNode[] }
  /** One switch that filters to `true`. */
  | { kind: 'toggle'; def: FilterDef; value: ValueNode }
  /** A two-grip min/max slider over discrete sorted stops. */
  | { kind: 'range'; def: FilterDef; bounds: { min: number; max: number } | undefined; stops: number[] }
  /** A single max-value input (e.g. feats available at a given character level). */
  | { kind: 'max'; def: FilterDef; bounds: { min: number; max: number } | undefined };

export interface SourcesMenu {
  official: ValueNode;
  /** Homebrew, with the Source and Author dropdowns when Homebrew (or a specific source/author) is active; absent when there are no homebrew entries. */
  homebrew?: { value: ValueNode; filters: FilterNode[] };
}

export interface LibraryMenu {
  types: TypeOption[];
  sources: SourcesMenu;
  filters: FilterNode[];
}

/** The labels of the menu's Sources section and its two boxes. */
export const SOURCES_LABEL = 'Sources';
export const OFFICIAL_LABEL = 'Official';
export const HOMEBREW_LABEL = 'Homebrew';

const selectedValues = (value: FilterValue | undefined): string[] => (value?.kind === 'enum' ? value.values : []);

const ofType = (records: LibraryRecord[], info: TypeInfo) => records.filter((r) => r.ruleset === info.ruleset && r.type === info.type);

/**
 * A groups facet's values: under `chips`, only top-level categories (with any per-filter label
 * overrides); under `checkboxes`, nested as the groups file nests them.
 */
function groupValues(def: FilterDef, scoped: LibraryRecord[], others: LibraryRecord[], active: FilterValue | undefined): ValueNode[] {
  const groups = def.groups ?? [];
  const selected = selectedValues(active);
  const leafOf = (records: LibraryRecord[]) => records.flatMap((r) => enumValues(valueAt(r, def.path)).map((v) => v.key));
  const present = new Set(leafOf(scoped));
  const counted = leafOf(others);
  const topOnly = def.control === 'chips';
  const build = (parent: string | undefined): ValueNode[] =>
    groups
      .filter((g) => g.parent === parent)
      .flatMap((g) => {
        const key = g.id.toLowerCase();
        const leaves = new Set(g.leaves.map((l) => l.toLowerCase()));
        if (!selected.includes(key) && ![...leaves].some((l) => present.has(l))) return [];
        const label = def.labels?.[g.id] ?? g.label;
        return [
          {
            key,
            label,
            count: counted.filter((leaf) => leaves.has(leaf)).length,
            selected: selected.includes(key),
            children: topOnly ? [] : build(g.id),
          },
        ];
      });
  return build(undefined);
}

/**
 * One filter's node, or none when no record has a value for it and it isn't active. `records` are
 * the entries whose values it lists; `others` pass the search and every other filter, for counts.
 */
function filterNode(def: FilterDef, records: LibraryRecord[], others: LibraryRecord[], active: FilterValue | undefined): FilterNode | undefined {
  if (!isActive(active) && !hasValues(def.path, records)) return undefined;
  const control = def.control ?? (def.kind === 'range' ? 'range' : 'checkboxes');
  if (control === 'range') return { kind: 'range', def, bounds: bounds(def.path, records), stops: stops(def.path, records, active) };
  if (control === 'max') return { kind: 'max', def, bounds: bounds(def.path, records) };
  const selected = selectedValues(active);
  const values = def.groups
    ? groupValues(def, records, others, active)
    : chips(def, records, others, active).map((chip) => ({
        key: chip.key,
        label: displayValue(def, chip.stored),
        count: chip.count,
        selected: selected.includes(chip.key),
        children: [],
      }));
  if (control === 'toggle') {
    const count = others.filter((r) => enumValues(valueAt(r, def.path)).some((v) => v.key === 'true')).length;
    return { kind: 'toggle', def, value: { key: 'true', label: def.label, count, selected: selected.includes('true'), children: [] } };
  }
  return { kind: control, def, values };
}

/**
 * Sources: Official, a checkbox for the author filter's `"publisher"`, the ruleset's own material
 * (docs/content-model.md#source-and-author), and Homebrew, a checkbox for its `"homebrew"`, every
 * other entry. When Homebrew is checked (or a specific homebrew source or author is selected),
 * Source and Author show as searchable checkbox dropdowns.
 */
function sourcesMenu(config: GalleryConfig, state: GalleryState, records: LibraryRecord[], others: (path: string) => LibraryRecord[]): SourcesMenu {
  const authors = selectedValues(state.filters.get(AUTHOR));
  const official: ValueNode = {
    key: PUBLISHER,
    label: OFFICIAL_LABEL,
    count: others(AUTHOR).filter(isOfficial).length,
    selected: authors.includes(PUBLISHER),
    children: [],
  };
  const homebrew = records.filter((r) => !isOfficial(r));
  const allFilters = [filterDef(config, SOURCE), filterDef(config, AUTHOR)]
    .filter((d): d is FilterDef => d !== undefined)
    .map((def) => {
      const active = state.filters.get(def.path);
      // The Homebrew box's own value is no author to list, and neither is the publisher.
      const own = def.path === AUTHOR && active?.kind === 'enum' ? { ...active, values: active.values.filter((v) => v !== HOMEBREW && v !== PUBLISHER) } : active;
      const node = filterNode({ ...def, control: 'combobox' }, homebrew, others(def.path), own);
      return node?.kind === 'combobox' && def.path === AUTHOR ? { ...node, values: node.values.filter((v) => v.key !== PUBLISHER) } : node;
    })
    .filter((node): node is FilterNode => node !== undefined && (node.kind !== 'combobox' || node.values.length > 0));
  if (allFilters.length === 0) return { official };
  const homebrewSelected = authors.includes(HOMEBREW);
  const specificSelected =
    selectedValues(state.filters.get(SOURCE)).length > 0 || authors.some((a) => a !== HOMEBREW && a !== PUBLISHER);
  const value: ValueNode = {
    key: HOMEBREW,
    label: HOMEBREW_LABEL,
    count: others(AUTHOR).filter((r) => !isOfficial(r)).length,
    selected: homebrewSelected,
    children: [],
  };
  return { official, homebrew: { value, filters: homebrewSelected || specificSelected ? allFilters : [] } };
}

/**
 * The Library's menu (docs/site.md#gallery "Filters"). The Type dropdown lists the types with
 * entries, and the active one, each counting its entries under the search and Sources. The
 * active type's filters follow its registry `filters`, each listing its own entries' values,
 * counted under the search and every other filter.
 */
export function libraryMenu(config: GalleryConfig, state: GalleryState, records: LibraryRecord[]): LibraryMenu {
  const cache = new Map<string, LibraryRecord[]>();
  const others = (path: string) => {
    let hit = cache.get(path);
    if (!hit) cache.set(path, (hit = withoutFilter(config, records, state, path)));
    return hit;
  };
  const active = activeType(config, state.filters);
  const activeKey = active ? typeKey(active.ruleset, active.type).toLowerCase() : undefined;
  // Under the search and Sources alone: the types and their facets don't narrow a type's count.
  const scopeOnly = new Map([...matchedFilters(config, state.filters)].filter(([path]) => isScopePath(path)));
  const inSources = searchNames(applyFilters(records, scopeOnly), state.q);
  const types: TypeOption[] = [...config.types.values()].flatMap((info) => {
    const key = typeKey(info.ruleset, info.type).toLowerCase();
    if (key !== activeKey && ofType(records, info).length === 0) return [];
    return [{ key, label: info.plural, count: ofType(inSources, info).length, selected: key === activeKey }];
  });
  const filters = active
    ? active.filters.flatMap((def) => filterNode(def, ofType(records, active), ofType(others(def.path), active), state.filters.get(def.path)) ?? [])
    : [];
  return { types, sources: sourcesMenu(config, state, records, others), filters };
}
