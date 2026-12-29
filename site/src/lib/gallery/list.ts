// What a type's list shows besides its filters (docs/site/gallery.md#gallery): the count line, the table's
// cells and source names, the range a filter button shows, and the active filters bar's chips. Pure,
// so the island only renders them.

import { HOMEBREW, PUBLISHER, isOfficial } from '#rulesets/module.ts';
import { countedRecord, officialSources, sourceName } from '../shell/sidebar.ts';
import { formatValue } from '#lib/format.ts';
import { countOf, list, nounFor, sayText, toPlain } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { AUTHOR, RATING, REVIEWS, RULESET, SOURCE, TYPE, defaultScope, filterDef, flagLetter, isScopePath, type ColumnDef, type FilterDef, type GalleryConfig, type LibraryRecord, type Registry, type SortKey } from './config.ts';
import { isActive, isDefaultScope, type FilterValue, type GalleryState } from './state.ts';
import { displayValue, enumValues, isSpan, valueAt } from './values.ts';
import { HOMEBREW_LABEL, OFFICIAL_LABEL } from './menu.ts';
import { ratingOf } from './ratings.ts';

/** The count line: "475 creatures from 3 sources" while the list shows all of them, else "42 of 475 creatures". */
export function countLine(label: string, plural: string, shown: number, all: LibraryRecord[], registry: Registry): string {
  const noun = (all.length === 1 ? label : plural).toLowerCase();
  if (shown < all.length) return `${shown} of ${all.length} ${noun}`;
  const official = officialSources(all.map(contentsRecord));
  const sources = new Set(all.map((r) => sourceName(registry, countedRecord(contentsRecord(r), official)))).size;
  return `${all.length} ${noun} from ${sources} ${nounFor(sources, 'source')}`;
}

const contentsRecord = (r: Pick<LibraryRecord, 'ruleset' | 'source' | 'author'>) => ({ ruleset: r.ruleset, author: r.author, ...(r.source !== null && { source: r.source }) });

/**
 * Each record's source name as the Source column reads it, keyed by URL: its `source`, an official
 * record without one under its ruleset's official source, a homebrew one as "Uncollected homebrew".
 */
export function sourceNames(records: LibraryRecord[], registry: Registry): Map<string, string> {
  const official = officialSources(records.map(contentsRecord));
  return new Map(records.map((r) => [r.url, sourceName(registry, countedRecord(contentsRecord(r), official))]));
}

/** One table cell: a missing value, the flags, a rarity, a school glyph, a cast-time pill, abbreviated badges, or text. */
export type Cell =
  | { kind: 'missing' }
  | { kind: 'flags'; flags: { letter: string; label: string }[] }
  | { kind: 'rarity'; rarity: string; text: string }
  | { kind: 'school'; school: string; letter: string; text: string; small?: boolean }
  | { kind: 'cast'; unit: string; text: string }
  | { kind: 'die'; die: string; text: string }
  | { kind: 'abbrs'; items: { abbr: string; name: string }[] }
  | { kind: 'rating'; mean: number | null; count?: number; title?: string }
  | { kind: 'text'; text: string; numeric: boolean };

/** Schools normally read by their initial. Use two letters for the two sharing E. */
export const schoolGlyph = (school: string, text: string): string =>
  school === 'evocation' || school === 'enchantment' ? text.slice(0, 2) : text.slice(0, 1).toUpperCase();

/** What a column reads for a record (docs/site/gallery.md#gallery "The table"). A true flag reads "Yes", a false one as missing. */
export function cell(column: ColumnDef, record: LibraryRecord): Cell {
  if (column.rating) {
    const rating = ratingOf(record);
    if (rating) return { kind: 'rating', mean: rating.mean, count: rating.count };
    return { kind: 'rating', mean: null, title: isOfficial(record) ? "Official entries aren't reviewed" : 'No reviews yet' };
  }
  if (column.flags) {
    const flags = column.flags.filter((def) => valueAt(record, def.path) === true).map((def) => ({ letter: flagLetter(def), label: def.label }));
    return flags.length === 0 ? { kind: 'missing' } : { kind: 'flags', flags };
  }
  const def = column.def!;
  const value = valueAt(record, def.path);
  if (value === undefined || value === null || value === false || (Array.isArray(value) && value.length === 0)) return { kind: 'missing' };
  if (value === true) return { kind: 'text', text: 'Yes', numeric: false };
  if (def.vocabulary === 'rarity' && typeof value === 'string') return { kind: 'rarity', rarity: value, text: displayValue(def, value) };
  if (def.vocabulary === 'school' && typeof value === 'string') {
    const text = displayValue(def, value);
    return { kind: 'school', school: value, letter: schoolGlyph(value, text), text };
  }
  if (def.vocabulary === 'hitDie' && typeof value === 'string') return { kind: 'die', die: value, text: displayValue(def, value) };
  if (def.path === 'stats.castingTime.unit' && typeof value === 'string') {
    return { kind: 'cast', unit: value, text: displayValue(def, value) };
  }
  if (column.abbr && Array.isArray(value)) {
    const abbrs = column.abbr;
    return {
      kind: 'abbrs',
      items: value.map((v) => {
        const name = displayValue(def, v);
        const id = typeof v === 'string' && v.includes('/') ? v.slice(v.indexOf('/') + 1) : String(v);
        return { abbr: abbrs[id] ?? abbrs[String(v)] ?? name.slice(0, 2), name };
      }),
    };
  }
  const parts = Array.isArray(value) ? value.map((v) => displayValue(def, v)) : undefined;
  const text = parts ? (def.vocabulary === 'size' ? toPlain(list(parts, 'or')) : parts.join(', ')) : displayValue(def, value);
  return { kind: 'text', text, numeric: def.kind === 'range' && (typeof value === 'number' || isSpan(value)) };
}

/** One group of records in a grouped table, preserving `records` order. */
export interface RecordGroup {
  key: string;
  label: string;
  count: string;
  records: LibraryRecord[];
}

function groupHeading(def: FilterDef, stored: unknown): { key: string; label: string } {
  const raw = Array.isArray(stored) ? stored[0] : stored;
  if (raw === undefined || raw === null) return { key: '', label: '—' };
  if (def.format === 'spell-level' && typeof raw === 'number') {
    return {
      key: String(raw),
      label: raw === 0 ? sayText('spell.cantrips') : sayText('spell.levelGroup', { level: displayValue(def, raw) }),
    };
  }
  return {
    key: String(raw).toLowerCase(),
    label: numberLabel(def, displayValue(def, raw)),
  };
}

/**
 * Groups `records` by `def.path` while preserving their order (so ascending and descending sorts
 * both keep their group sequence), formatting each group's heading and singular/plural item count.
 */
export function groupRecords(records: LibraryRecord[], def: FilterDef, noun?: { label: string; plural: string }): RecordGroup[] {
  const groups = new Map<string, { key: string; label: string; records: LibraryRecord[] }>();
  for (const record of records) {
    const { key, label } = groupHeading(def, valueAt(record, def.path));
    const existing = groups.get(key);
    if (existing) existing.records.push(record);
    else groups.set(key, { key, label, records: [record] });
  }
  return [...groups.values()].map((g) => ({
    ...g,
    count: noun ? `${g.records.length} ${(g.records.length === 1 ? noun.label : noun.plural).toLowerCase()}` : countOf(g.records.length, 'entry'),
  }));
}

/** Whether a column's header sorts: every column but the flags and a card-only facet, which no sort offers. */
export const sortable = (column: ColumnDef): boolean => column.rating === true || (column.def !== undefined && !column.def.cardOnly);

/** Sorts whose useful order is high first, so a header opens them descending. */
const DESCENDING_FIRST: readonly string[] = [RATING, REVIEWS];

/**
 * The sort a header click asks for: its path ascending, or descending when it's already sorted
 * ascending. Rating and Reviews open descending and then flip, since high first is the useful order.
 */
export function headerSort(current: SortKey, path: string): SortKey {
  const first = DESCENDING_FIRST.includes(path) ? 'desc' : 'asc';
  const flipped = first === 'asc' ? 'desc' : 'asc';
  return { path, dir: current.path === path && current.dir === first ? flipped : first };
}

/** Whether a record is homebrew, which its Source cell tags "HB". */
export const isHomebrew = (record: LibraryRecord): boolean => !isOfficial(record);

/** A bound as a range filter reads it, CR as a fraction. */
const bound = (def: FilterDef, n: number) => formatValue(n, def.format === 'cr' ? 'cr' : undefined);

/** A range as its filter button and chip read it: "5–10", "17…", or "…4" for an open end. */
export function rangeText(def: FilterDef, min: number | null | undefined, max: number | null | undefined): string {
  const low = min === null || min === undefined ? '' : bound(def, min);
  const high = max === null || max === undefined ? '' : bound(def, max);
  if (low !== '' && high !== '') return low === high ? low : `${low}–${high}`;
  return low !== '' ? `${low}…` : `…${high}`;
}

/** A preset's chip label: "5–10", or "17+" for an open top. */
export const presetText = (def: FilterDef, [min, max]: [number | null, number | null]): string =>
  max === null && min !== null ? `${bound(def, min)}+` : rangeText(def, min, max);

/** Whether the list shows anything beyond a fresh list: a search, a filter, or Sources other than the default. */
export const narrowed = (state: GalleryState): boolean =>
  state.q.trim() !== '' || !isDefaultScope(state.filters) || [...state.filters].some(([path, value]) => !isScopePath(path) && path !== TYPE && isActive(value));

/** One chip in the active filters bar: what it reads, and the state without its value. */
export interface ActiveChip {
  key: string;
  label: string;
  remove: (state: GalleryState) => GalleryState;
}

const without = (state: GalleryState, path: string, value: FilterValue | undefined): GalleryState => {
  const filters = new Map(state.filters);
  if (isActive(value)) filters.set(path, value);
  else filters.delete(path);
  // Removing the last of Sources returns them to the default, rather than showing nothing.
  if (isScopePath(path) && ![...filters].some(([p, v]) => isScopePath(p) && isActive(v))) for (const [p, v] of defaultScope()) filters.set(p, v);
  return { ...state, filters };
};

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
export const numberLabel = (def: FilterDef, text: string): string => (def.kind === 'range' && /^[\d/.–-]+$/.test(text) ? `${def.label} ${text}` : text);

/** A short value like "None" or "Poison" needs its facet outside the menu. */
function chipLabel(def: FilterDef, key: string, records: LibraryRecord[]): string {
  if (def.control === 'toggle') return def.label;
  const value = valueLabel(def, key, records);
  if (def.path === 'derived.casterType' || def.path.startsWith('stats.immunities.')) return `${def.label}: ${value}`;
  return numberLabel(def, value);
}

/** How a Sources value reads on its chip: "Source: Official", "Source: Bardic's Compendium of Test Fixtures". */
function sourceLabel(config: GalleryConfig, path: string, key: string, records: LibraryRecord[]): string {
  if (path === AUTHOR && key === PUBLISHER) return `Source: ${OFFICIAL_LABEL}`;
  if (path === AUTHOR && key === HOMEBREW) return `Source: ${HOMEBREW_LABEL}`;
  const def = filterDef(config, path) ?? { path, label: path, kind: 'enum' as const };
  return `Source: ${path === RULESET || path === SOURCE || path === AUTHOR ? valueLabel(def, key, records) : key}`;
}

/**
 * The active filters bar's chips, in order: the search text, Sources when they differ from the
 * default, then each filter's values in the type's filter order, a range as one chip, a toggle by its
 * filter's label. `records` are the type's, which give values their stored case.
 */
export function activeChips(config: GalleryConfig, filters: FilterDef[], state: GalleryState, records: LibraryRecord[]): ActiveChip[] {
  const chips: ActiveChip[] = [];
  const q = state.q.trim();
  if (q !== '') chips.push({ key: 'q', label: `“${q}”`, remove: (s) => ({ ...s, q: '' }) });
  if (!isDefaultScope(state.filters)) {
    for (const path of [RULESET, SOURCE, AUTHOR]) {
      const value = state.filters.get(path);
      if (value?.kind !== 'enum') continue;
      for (const key of value.values) {
        chips.push({
          key: `${path}=${key}`,
          label: sourceLabel(config, path, key, records),
          remove: (s) => {
            const current = s.filters.get(path);
            return without(s, path, current?.kind === 'enum' ? { kind: 'enum', values: current.values.filter((v) => v !== key) } : undefined);
          },
        });
      }
    }
  }
  for (const def of filters) {
    const value = state.filters.get(def.path);
    if (!isActive(value)) continue;
    if (value.kind === 'range') {
      chips.push({ key: def.path, label: `${def.label} ${rangeText(def, value.min, value.max)}`, remove: (s) => without(s, def.path, undefined) });
      continue;
    }
    for (const key of value.values) {
      chips.push({
        key: `${def.path}=${key}`,
        label: chipLabel(def, key, records),
        remove: (s) => {
          const current = s.filters.get(def.path);
          return without(s, def.path, current?.kind === 'enum' ? { kind: 'enum', values: current.values.filter((v) => v !== key) } : undefined);
        },
      });
    }
  }
  return chips;
}

/** Clear all: no search, no filters, and the default Sources, keeping the type and the sort. */
export function clearAll(state: GalleryState): GalleryState {
  const filters = new Map<string, FilterValue>(defaultScope());
  const type = state.filters.get(TYPE);
  if (type) filters.set(TYPE, type);
  return { ...state, q: '', filters };
}
