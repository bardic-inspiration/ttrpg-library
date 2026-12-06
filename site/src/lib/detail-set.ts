// A detail page's set, pager, set line, outside-the-set Reset, breadcrumb, swipe, and keys
// (docs/site.md#detail-page, docs/site.md#breadcrumbs). Pure logic over library records and
// session storage, so the island only renders and wires events.

import { HOMEBREW, PUBLISHER } from '../../../rulesets/module.ts';
import type { Crumb } from './breadcrumb.ts';
import { cartKey } from './cart.ts';
import {
  AUTHOR,
  RULESET,
  SOURCE,
  activeType,
  filterDef,
  galleryConfig,
  type FacetData,
  type FilterDef,
  type GalleryConfig,
  type LibraryRecord,
  type Registry,
} from './gallery/config.ts';
import { rulesetRegistry, typePath } from './gallery/library-url.ts';
import { rangeText } from './gallery/list.ts';
import { HOMEBREW_LABEL, OFFICIAL_LABEL } from './gallery/menu.ts';
import {
  clearSet,
  listSet,
  readQuery,
  readSet,
  saveQuery,
  saveSet,
  type EntrySet,
  type SessionStore,
} from './gallery/preview.ts';
import { initialState, isActive, parseQuery, toQuery, typeConfig, withoutType, type GalleryState } from './gallery/state.ts';
import { displayValue, enumValues, valueAt } from './gallery/values.ts';
import { computeView } from './gallery/view.ts';
import { typeKey } from './type-key.ts';

/** Minimum horizontal distance (px) for a quick swipe to page. */
export const SWIPE_MIN_X = 70;
/** Horizontal-to-vertical distance ratio required for a swipe to page. */
export const SWIPE_RATIO = 2;
/** Maximum duration (ms) for a swipe to page. */
export const SWIPE_MAX_MS = 700;

/** The entry a detail page represents, as the set logic reads it. */
export interface DetailEntry {
  ruleset: string;
  type: string;
  id: string;
  name: string;
  source: string | null;
  author: string;
}

/** A previous or next neighbor in the set. */
export interface Neighbor {
  name: string;
  url: string;
}

/** A resolved set for the detail page: inside a set (with pager), or outside the type's current filters. */
export type ResolvedSet =
  | {
      kind: 'in';
      /** True when the set came from a source page, false for a type's list. */
      source: boolean;
      /** 0-based index of this entry in the set. */
      index: number;
      total: number;
      /** Link back to the list or source page. */
      href: string;
      /** The source's name or the type's plural. */
      label: string;
      /** "27 of 45 creatures · SRD 5.2, Dragon" or "2 of 73 creatures in <source>". */
      setLine: string;
      prev?: Neighbor;
      next?: Neighbor;
      set: EntrySet;
    }
  | {
      kind: 'out';
      /** Link to the type's list under its current filters. */
      href: string;
      /** Summarized active filters (e.g. "Official" or "Official, Dragon, +1"). */
      filters: string;
    };

/** A breadcrumb item with a resolved href (or none for the current page). */
export interface ResolvedCrumb {
  label: string;
  href?: string;
}

/** How an enum filter's value key reads: by its labels, else as a record stores it. */
function valueLabel(def: FilterDef, key: string, records: LibraryRecord[]): string {
  if (def.labels?.[key] !== undefined) return def.labels[key]!;
  for (const record of records) {
    const hit = enumValues(valueAt(record, def.path)).find((v) => v.key === key);
    if (hit) return displayValue(def, hit.stored);
  }
  return key;
}

/** A range facet's number under chips reads with its filter's label, "Level 1"; a named value ("Cantrip") alone. */
const numberLabel = (def: FilterDef, text: string): string => (def.kind === 'range' && /^[\d/.–-]+$/.test(text) ? `${def.label} ${text}` : text);

/** How a Sources value reads in the set line: "Official", "Homebrew", or the source/author/ruleset name. */
function scopeLabel(config: GalleryConfig, path: string, key: string, records: LibraryRecord[]): string {
  if (path === AUTHOR && key === PUBLISHER) return OFFICIAL_LABEL;
  if (path === AUTHOR && key === HOMEBREW) return HOMEBREW_LABEL;
  const def = filterDef(config, path) ?? { path, label: path, kind: 'enum' as const };
  return valueLabel(def, key, records);
}

/** Active filter labels for a list set line: Sources (including Official), search query, then type filters. */
export function filterLabels(config: GalleryConfig, filters: FilterDef[], state: GalleryState, records: LibraryRecord[]): string[] {
  const labels: string[] = [];
  for (const path of [RULESET, SOURCE, AUTHOR]) {
    const value = state.filters.get(path);
    if (value?.kind !== 'enum') continue;
    for (const key of value.values) labels.push(scopeLabel(config, path, key, records));
  }
  const q = state.q.trim();
  if (q !== '') labels.push(`“${q}”`);
  for (const def of filters) {
    const value = state.filters.get(def.path);
    if (!isActive(value)) continue;
    if (value.kind === 'range') {
      labels.push(`${def.label} ${rangeText(def, value.min, value.max)}`);
      continue;
    }
    for (const key of value.values) labels.push(def.control === 'toggle' ? def.label : numberLabel(def, valueLabel(def, key, records)));
  }
  return labels;
}

/** First two active filters, then "+n" when there are more. */
export function summarizeFilters(labels: string[]): string {
  if (labels.length <= 2) return labels.join(', ');
  return `${labels[0]}, ${labels[1]}, +${labels.length - 2}`;
}

/** Query string portion of an href (`?…`), or empty. */
const queryOf = (href: string): string => {
  const q = href.indexOf('?');
  if (q === -1) return '';
  const hash = href.indexOf('#', q);
  return hash === -1 ? href.slice(q) : href.slice(q, hash);
};

/** Builds the type-scoped gallery config for an entry's ruleset and type. */
function detailConfig(entry: DetailEntry, registry: Registry, facetData: FacetData): GalleryConfig {
  const own = rulesetRegistry(registry, entry.ruleset);
  return typeConfig(galleryConfig(own, facetData), typeKey(entry.ruleset, entry.type));
}

/** Formats the "N of M <noun>" prefix. */
const countPrefix = (index: number, total: number, label: string, plural: string): string => {
  const noun = (total === 1 ? label : plural).toLowerCase();
  return `${index + 1} of ${total} ${noun}`;
};

/** Builds a resolved `'in'` result from ordered keys and the record lookup map. */
function inSet(
  keys: string[],
  entryKey: string,
  byKey: Map<string, LibraryRecord>,
  href: string,
  label: string,
  source: boolean,
  typeLabel: string,
  typePlural: string,
  filters: string,
): Extract<ResolvedSet, { kind: 'in' }> {
  const index = keys.indexOf(entryKey);
  const total = keys.length;
  const prevRec = index > 0 ? byKey.get(keys[index - 1]!) : undefined;
  const nextRec = index < total - 1 ? byKey.get(keys[index + 1]!) : undefined;
  const prefix = countPrefix(index, total, typeLabel, typePlural);
  const setLine = source ? `${prefix} in ${label}` : filters ? `${prefix} · ${filters}` : prefix;
  return {
    kind: 'in',
    source,
    index,
    total,
    href,
    label,
    setLine,
    ...(prevRec && { prev: { name: prevRec.name, url: prevRec.url } }),
    ...(nextRec && { next: { name: nextRec.name, url: nextRec.url } }),
    set: { keys, href, label, ...(source && { kind: 'source' as const }) },
  };
}

/**
 * Resolves a detail page's set:
 * 1. If session storage holds a set containing this entry, keeps and uses it.
 * 2. Otherwise clears any stale stored set and builds the type's list under its saved query (or defaults).
 * 3. If this entry isn't in that list, returns `{ kind: 'out', ... }`.
 */
export function resolveDetailSet(
  entry: DetailEntry,
  records: LibraryRecord[],
  registry: Registry,
  facetData: FacetData,
  base: string,
  store?: SessionStore | null,
): ResolvedSet {
  const config = detailConfig(entry, registry, facetData);
  const info = activeType(config, initialState(config).filters);
  const typeLabel = info?.label ?? entry.type;
  const typePlural = info?.plural ?? typeLabel;
  const entryKey = cartKey(entry);
  const rulesetRecords = records.filter((r) => r.ruleset === entry.ruleset);
  const ofType = rulesetRecords.filter((r) => r.type === entry.type);
  const byKey = new Map(records.map((r) => [cartKey(r), r]));

  const stored = readSet(store);
  if (stored) {
    const keys = stored.keys.filter((k) => byKey.has(k));
    if (keys.includes(entryKey)) {
      const isSource = stored.kind === 'source';
      let filters = '';
      if (!isSource && info) {
        const state = parseQuery(withoutType(queryOf(stored.href)), config);
        filters = summarizeFilters(filterLabels(config, info.filters, state, ofType));
      }
      return inSet(keys, entryKey, byKey, stored.href, stored.label, isSource, typeLabel, typePlural, filters);
    }
    clearSet(store);
  }

  const savedQuery = readQuery(entry.ruleset, entry.type, store);
  const state = parseQuery(withoutType(savedQuery), config);
  const shown = computeView(rulesetRecords, config, state).results;
  const query = withoutType(toQuery(state, config));
  const href = `${base}${typePath(entry.ruleset, entry.type)}${query}`;
  const filters = info ? summarizeFilters(filterLabels(config, info.filters, state, ofType)) : '';
  const keys = shown.map(cartKey);

  if (keys.includes(entryKey)) {
    return inSet(keys, entryKey, byKey, href, typePlural, false, typeLabel, typePlural, filters);
  }
  return { kind: 'out', href, filters };
}

/**
 * Resets the type's saved filters to defaults; if the entry is still outside (e.g. homebrew under
 * the official-only default), adds the entry's source (or author if uncollected) to Sources so the
 * set holds it. Saves the new query and set, and returns the resolved set and toast message. Returns
 * undefined, saving nothing, if the entry still isn't in the set (it's missing from the library).
 */
export function resetDetailFilters(
  entry: DetailEntry,
  records: LibraryRecord[],
  registry: Registry,
  facetData: FacetData,
  base: string,
  store?: SessionStore | null,
): { resolved: Extract<ResolvedSet, { kind: 'in' }>; toast: string } | undefined {
  const config = detailConfig(entry, registry, facetData);
  const state = initialState(config);
  const info = activeType(config, state.filters);
  const typeLabel = info?.label ?? entry.type;
  const typePlural = info?.plural ?? typeLabel;
  const entryKey = cartKey(entry);
  const rulesetRecords = records.filter((r) => r.ruleset === entry.ruleset);
  const ofType = rulesetRecords.filter((r) => r.type === entry.type);
  const byKey = new Map(records.map((r) => [cartKey(r), r]));

  let shown = computeView(rulesetRecords, config, state).results;
  if (!shown.some((r) => cartKey(r) === entryKey)) {
    const filters = new Map(state.filters);
    if (entry.source !== null) {
      filters.set(SOURCE, { kind: 'enum', values: [entry.source.toLowerCase()] });
    } else {
      const current = filters.get(AUTHOR);
      const values = current?.kind === 'enum' ? [...current.values] : [];
      const author = entry.author.toLowerCase();
      if (!values.includes(author)) values.push(author);
      filters.set(AUTHOR, { kind: 'enum', values });
    }
    state.filters = filters;
    shown = computeView(rulesetRecords, config, state).results;
  }
  // An entry missing from the fetched library can't join any set: leave the page outside it.
  if (!shown.some((r) => cartKey(r) === entryKey)) return undefined;

  const query = withoutType(toQuery(state, config));
  const href = `${base}${typePath(entry.ruleset, entry.type)}${query}`;
  const set = listSet(shown, href, typePlural);
  saveQuery(entry.ruleset, entry.type, query, store);
  saveSet(set, store);

  const filters = info ? summarizeFilters(filterLabels(config, info.filters, state, ofType)) : '';
  const resolved = inSet(set.keys, entryKey, byKey, href, typePlural, false, typeLabel, typePlural, filters);
  return { resolved, toast: `${typePlural} filters reset` };
}

/**
 * Updates a detail page's base breadcrumb (`Library / <Plural> / <name>`) with the active set:
 * - From a list (or outside): `<Plural>` links to `resolved.href`.
 * - From a source: inserts `<source>` (linking to `resolved.href`) before `<Plural>`.
 */
export function detailBreadcrumb(trail: Crumb[], resolved: ResolvedSet, base: string): ResolvedCrumb[] {
  if (trail.length < 3) return trail.map((c) => ({ label: c.label, ...(c.path !== undefined && { href: `${base}${c.path}` }) }));
  const [library, typeCrumb, current] = [trail[0]!, trail[1]!, trail[trail.length - 1]!];
  const libItem: ResolvedCrumb = { label: library.label, ...(library.path !== undefined && { href: `${base}${library.path}` }) };
  const hereItem: ResolvedCrumb = { label: current.label };
  if (resolved.kind === 'in' && resolved.source) {
    const typeItem: ResolvedCrumb = { label: typeCrumb.label, ...(typeCrumb.path !== undefined && { href: `${base}${typeCrumb.path}` }) };
    return [libItem, { label: resolved.label, href: resolved.href }, typeItem, hereItem];
  }
  return [libItem, { label: typeCrumb.label, href: resolved.href }, hereItem];
}

/** Whether a horizontal swipe gesture should page to the next (leftward) or previous (rightward) entry. */
export function swipeDirection(dx: number, dy: number, dt: number): 'prev' | 'next' | undefined {
  if (dt > SWIPE_MAX_MS) return undefined;
  const absX = Math.abs(dx);
  if (absX <= SWIPE_MIN_X) return undefined;
  if (absX < Math.abs(dy) * SWIPE_RATIO) return undefined;
  return dx < 0 ? 'next' : 'prev';
}

const TABLE_BOX = '.md-table, table';

/**
 * Whether a touch or key event is inside a table container that scrolls sideways. Checks every
 * table box up from the target, since the scrolling `.md-table` wrapper sits outside its `<table>`.
 */
export function inScrollableTable(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  for (let box = target.closest(TABLE_BOX); box; box = box.parentElement?.closest(TABLE_BOX) ?? null) {
    if (box.scrollWidth > box.clientWidth) return true;
  }
  return false;
}

/** Whether an event target is inside a range slider input. */
export function inRangeInput(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("input[type='range']") !== null;
}

/** Whether focus or an event target is in an editable form field. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return target.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

/** Whether a modal dialog or the contents drawer overlay is open. */
export function hasOpenOverlay(root: Document = document): boolean {
  return root.querySelector('dialog[open]:not(.drawer--sample), .contents[data-open], [role="dialog"]:not([hidden])') !== null;
}

/** Whether a keydown event should page previous (ArrowLeft) or next (ArrowRight): not from a field, a table that scrolls sideways, or under an overlay. */
export function pagerKeyDirection(
  event: { key: string; defaultPrevented?: boolean; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean; target: EventTarget | null },
  root: Document = document,
): 'prev' | 'next' | undefined {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return undefined;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return undefined;
  if (isEditableTarget(event.target) || isEditableTarget(root.activeElement)) return undefined;
  if (inScrollableTable(event.target) || inScrollableTable(root.activeElement)) return undefined;
  if (hasOpenOverlay(root)) return undefined;
  return event.key === 'ArrowLeft' ? 'prev' : 'next';
}
