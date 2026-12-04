// The search palette (docs/site.md#search-palette): rules-index loading, recently viewed entries,
// ranking and grouping entries and rules together, match highlighting, and global shortcut checks.
// Pure functions (plus wrapped storage and fetchFresh caching), so the island stays a thin view.

import { cartKey } from './cart.ts';
import { fetchFresh } from './fetch-fresh.ts';
import { galleryConfig, NO_FACET_DATA, type FacetData, type LibraryRecord, type Registry } from './gallery/config.ts';
import { fold } from './gallery/view.ts';
import { keyLine } from './key-line.ts';
import { phraseBook } from './phrases.ts';
import { typeKey } from './type-key.ts';

/** One entry in `data/<ruleset>/rules.json`. */
export interface RulesIndexItem {
  /** The section's anchor id on its rules page (`<type>-<id>` or `section-<slug>`). */
  id: string;
  /** The rules page id (e.g. `glossary`, `conditions`). */
  page: string;
  /** The rules page's title (e.g. `Glossary`, `Conditions`). */
  pageTitle: string;
  /** The section's display title (e.g. `Grappled`, `Attack [Action]`). */
  title: string;
  /** The rules text as HTML markup, without link lists. */
  html: string;
}

/** Maximum results shown per group in the palette. */
export const MAX_PER_GROUP = 6;

/** Maximum recently viewed detail pages kept in local storage. */
export const MAX_RECENT = 8;

/** Local storage key for recently viewed detail pages. */
export const RECENT_STORAGE_KEY = 'ttrpg-library:recent';

/** Custom window event dispatched to open the search palette from outside HeaderActions (e.g. landing page). */
export const OPEN_PALETTE_EVENT = 'ttrpg-library:open-palette';

export interface PaletteItem {
  /** Unique id for ARIA `aria-activedescendant`. */
  optionId: string;
  kind: 'entry' | 'rule';
  /** Display name shown in the result list. */
  name: string;
  /** Key line (for entries) or rules page title (for rules), shown at the right. */
  meta: string;
  /** Group label: type `plural` or `"Rules"`. */
  group: string;
  /** Entry type key (for accent color), or `'rule'` for rules. */
  type: string;
  /** Destination URL (under site base). */
  url: string;
  /** Present when `kind === 'entry'`. */
  record?: LibraryRecord;
  /** Present when `kind === 'rule'`. */
  rule?: RulesIndexItem;
}

export interface PaletteGroup {
  label: string;
  type: string;
  items: PaletteItem[];
}

export interface TextHighlight {
  before: string;
  match: string;
  after: string;
}

/** Cached rules-index fetches, keyed by `${base}:${ruleset}`. */
const rulesCache = new Map<string, Promise<RulesIndexItem[]>>();

/** Fetches `data/<ruleset>/rules.json` once per page load, revalidated via `fetchFresh`. */
export async function loadRulesIndex(base: string, ruleset: string): Promise<RulesIndexItem[]> {
  const key = `${base}:${ruleset}`;
  let loading = rulesCache.get(key);
  if (!loading) {
    loading = fetchFresh(`${base}data/${ruleset}/rules.json`).then((response) => {
      if (!response.ok) return [];
      return response.json() as Promise<RulesIndexItem[]>;
    });
    rulesCache.set(key, loading);
  }
  try {
    return await loading;
  } catch (error) {
    rulesCache.delete(key);
    throw error;
  }
}

/** Forgets cached rules-index fetches; for tests. */
export function resetRulesIndexLoader(): void {
  rulesCache.clear();
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function localStore(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Reads the list of recently viewed entry keys (`<ruleset>/<type>/<id>`), newest first. */
export function readRecent(store: StorageLike | null = localStore()): string[] {
  try {
    const raw = store?.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string').slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

/** Records a detail page visit at the front of the recent list (deduplicated, capped at 8). */
export function recordRecent(key: string, store: StorageLike | null = localStore()): void {
  try {
    const next = [key, ...readRecent(store).filter((k) => k !== key)].slice(0, MAX_RECENT);
    store?.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage blocked: skip silently.
  }
}

/** Strips a trailing bracketed tag like `" [Action]"` from a rule title for name matching. */
const baseTitle = (title: string): string => title.replace(/\s+\[[^\]]+\]$/, '');

/** Splits a folded string into words for word-prefix matching. */
const wordsOf = (folded: string): string[] => folded.split(/[\s\-/(),.:;'"]+/).filter(Boolean);

/**
 * Match rank for one name against a folded query:
 * 0 = exact name, 1 = starts with query, 2 = every query word starts a name word, 3 = contains query, -1 = no match.
 */
export function matchRank(name: string, foldedQuery: string): number {
  const f = fold(name);
  if (f === foldedQuery) return 0;
  if (f.startsWith(foldedQuery)) return 1;
  const qWords = wordsOf(foldedQuery);
  const nWords = wordsOf(f);
  if (qWords.length > 0 && qWords.every((qw) => nWords.some((nw) => nw.startsWith(qw)))) return 2;
  if (f.includes(foldedQuery)) return 3;
  return -1;
}

/**
 * Finds the slice of `name` to underline for `query` (accent- and case-insensitive).
 * Prefers a direct substring match, falling back to the first matching query word.
 */
export function highlightMatch(name: string, query: string): TextHighlight | null {
  const q = fold(query.trim());
  if (!q) return null;
  // Map each character index in the folded string back to its original character span in `name`.
  const chars = [...name];
  const map: number[] = [];
  let folded = '';
  for (let i = 0; i < chars.length; i++) {
    const piece = fold(chars[i]!);
    for (let j = 0; j < piece.length; j++) map.push(i);
    folded += piece;
  }
  const tryTerm = (term: string): TextHighlight | null => {
    const idx = folded.indexOf(term);
    if (idx === -1) return null;
    const startChar = map[idx]!;
    const endChar = map[idx + term.length - 1]! + 1;
    return {
      before: chars.slice(0, startChar).join(''),
      match: chars.slice(startChar, endChar).join(''),
      after: chars.slice(endChar).join(''),
    };
  };
  const direct = tryTerm(q);
  if (direct) return direct;
  for (const w of wordsOf(q)) {
    const found = tryTerm(w);
    if (found) return found;
  }
  return null;
}

function makeEntryItem(
  record: LibraryRecord,
  config: ReturnType<typeof galleryConfig>,
  registry: Registry,
  prefix = 'entry',
): PaletteItem {
  const info = config.types.get(typeKey(record.ruleset, record.type));
  const typeCfg = registry[record.ruleset]?.types[record.type];
  const meta = info ? keyLine(phraseBook(record.ruleset), info, record.facets) : (typeCfg?.label ?? record.type);
  const group = typeCfg?.plural ?? record.type;
  return {
    optionId: `palette-opt-${prefix}-${record.ruleset}-${record.type}-${record.id}`,
    kind: 'entry',
    name: record.name,
    meta,
    group,
    type: record.type,
    url: record.url,
    record,
  };
}

function makeRuleItem(rule: RulesIndexItem, base: string, ruleset: string): PaletteItem {
  return {
    optionId: `palette-opt-rule-${rule.page}-${rule.id}`,
    kind: 'rule',
    name: rule.title,
    meta: rule.pageTitle,
    group: 'Rules',
    type: 'rule',
    url: `${base}${ruleset}/rules/${rule.page}/#${rule.id}`,
    rule,
  };
}

/**
 * Ranks and groups entries and rules for the search palette.
 * Empty query returns Recently viewed (last 8 detail pages still in `entries`), then Conditions.
 * Non-empty query searches all entries and rules (deduplicating carded primitives), ranks by
 * exact > startsWith > word-prefix > contains (conditions & rules a step ahead of entries at the
 * same rank, then shorter names first), and groups by type plural or "Rules" (up to 6 per group,
 * groups ordered by their best result).
 */
export function buildPaletteGroups(
  query: string,
  entries: LibraryRecord[],
  rules: RulesIndexItem[],
  registry: Registry,
  facetData: FacetData = NO_FACET_DATA,
  options: { base: string; ruleset: string; recent?: string[] },
): PaletteGroup[] {
  const config = galleryConfig(registry, facetData);
  const scoped = entries.filter((e) => e.ruleset === options.ruleset);
  const q = fold(query.trim());

  if (!q) {
    const groups: PaletteGroup[] = [];
    const byKey = new Map(scoped.map((r) => [cartKey(r), r]));
    const recentItems = (options.recent ?? [])
      .map((k) => byKey.get(k))
      .filter((r): r is LibraryRecord => r !== undefined)
      .slice(0, MAX_RECENT)
      .map((r) => makeEntryItem(r, config, registry, 'recent'));
    if (recentItems.length > 0) {
      groups.push({ label: 'Recently viewed', type: 'recent', items: recentItems });
    }
    const conditions = scoped
      .filter((r) => r.type === 'condition')
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }))
      .map((r) => makeEntryItem(r, config, registry, 'cond'));
    if (conditions.length > 0) {
      const label = registry[options.ruleset]?.types.condition?.plural ?? 'Conditions';
      groups.push({ label, type: 'condition', items: conditions });
    }
    return groups;
  }

  // Deduplicate carded primitives: if a library.json record already points at a rule's URL, keep the entry.
  const entryUrls = new Set(scoped.map((r) => r.url));

  interface Scored {
    item: PaletteItem;
    rank: number;
    priority: number;
    length: number;
    sortName: string;
  }

  const scored: Scored[] = [];

  for (const record of scoped) {
    const rank = matchRank(record.name, q);
    if (rank === -1) continue;
    scored.push({
      item: makeEntryItem(record, config, registry),
      rank,
      priority: record.type === 'condition' ? 0 : 1,
      length: record.name.length,
      sortName: record.name,
    });
  }

  for (const rule of rules) {
    const url = `${options.base}${options.ruleset}/rules/${rule.page}/#${rule.id}`;
    if (entryUrls.has(url)) continue;
    const clean = baseTitle(rule.title);
    const rank = matchRank(clean, q);
    if (rank === -1) continue;
    scored.push({
      item: makeRuleItem(rule, options.base, options.ruleset),
      rank,
      priority: 0,
      length: clean.length,
      sortName: clean,
    });
  }

  scored.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.priority - b.priority ||
      a.length - b.length ||
      a.sortName.localeCompare(b.sortName, 'en', { sensitivity: 'base' }) ||
      (a.item.url < b.item.url ? -1 : a.item.url > b.item.url ? 1 : 0),
  );

  const byGroup = new Map<string, PaletteGroup>();
  for (const { item } of scored) {
    let group = byGroup.get(item.group);
    if (!group) {
      group = { label: item.group, type: item.type, items: [] };
      byGroup.set(item.group, group);
    }
    if (group.items.length < MAX_PER_GROUP) group.items.push(item);
  }
  return [...byGroup.values()];
}

/** Whether a keydown event is targeting an editable field where `/` should type normally. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return false;
  if (target.closest('input, textarea, select')) return true;
  return typeof HTMLElement !== 'undefined' && target instanceof HTMLElement && target.isContentEditable;
}

/**
 * Whether a keydown event toggles the search palette:
 * `Ctrl+K` / `⌘+K` anywhere, or `/` outside an editable field.
 */
export function isPaletteShortcut(event: KeyboardEvent): boolean {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
    return true;
  }
  if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key === '/' && !isEditableTarget(event.target)) {
    return true;
  }
  return false;
}
