// The preview pane, the list's keyboard, and opening an entry from a type's list (docs/site/gallery.md#gallery
// "The preview pane", "Keyboard", "Opening an entry"). Pure, or wrapped storage writes, so the island
// only renders them.

import { collectionKey } from '../collection/store.ts';
import { splitNameHeader } from '../detail/detail.ts';
import { isHomebrew } from './list.ts';
import type { LibraryRecord } from './config.ts';

/** From this width up the preview is a pane beside the results; below it, a sheet over the page. tokens/components.css repeats it. */
export const PANE_QUERY = '(width >= 69rem)';
/** Below this width a row opens its entry's page instead of the preview: the type list's phone breakpoint. */
export const PREVIEW_QUERY = '(width >= 40rem)';

/** An entry's preview fragment: its template in `screen` mode, without its name header, beside its print fragment. */
export const previewUrl = (base: string, entry: { ruleset: string; type: string; id: string }): string =>
  `${base}preview/${entry.ruleset}/${entry.type}/${entry.id}/`;

/** Rendered template markup without its name header, the first stat-block header, which the pane shows itself. */
export const withoutNameHeader = (html: string): string => splitNameHeader(html).body;

/** Where ↑ or ↓ moves from row `index` of `length`; undefined for any other key. Neither wraps at the ends. */
export function step(index: number, key: string, length: number): number | undefined {
  if (length === 0) return undefined;
  if (key === 'ArrowDown') return Math.min(index + 1, length - 1);
  if (key === 'ArrowUp') return Math.max(index - 1, 0);
  return undefined;
}

/**
 * What Enter or Space on a row does: opens its preview, or its page when the row is the one
 * previewed already, or the screen is too narrow for a preview.
 */
export const activation = (url: string, previewed: string | undefined, canPreview: boolean): 'preview' | 'page' =>
  !canPreview || previewed === url ? 'page' : 'preview';

/** Whether a click on a row or card landed on one of its own controls, which act alone, rather than on the row. */
export const onControl = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest('a, button, input, select, label, textarea, summary') !== null;

/** The preview's foot line: the entry's source, with "by <author>" for homebrew. */
export const footSource = (record: LibraryRecord, source: string): string => (isHomebrew(record) ? `${source} · by ${record.author}` : source);

/** The session storage key the list's or source's set is handed to a detail page under (docs/site/detail.md#detail-page). */
export const SET_STORAGE_KEY = 'ttrpg-library:set';

/** The session storage key a type's list saves its query under, for a detail page opened from elsewhere. */
export const queryStorageKey = (ruleset: string, type: string): string => `ttrpg-library:query:${ruleset}/${type}`;

/** A detail page's set: its entries' keys in order, the list or source page it came from, and its label. */
export interface EntrySet {
  keys: string[];
  /** The list's or source page's URL: its path and any query. */
  href: string;
  /** The set's label: the type's plural for a list, or the source's name for a source page. */
  label: string;
  /** `'source'` when opened from a source page; omitted for a type's list. */
  kind?: 'list' | 'source';
}

/** A list's results as a set. */
export const listSet = (records: LibraryRecord[], href: string, label: string): EntrySet => ({ keys: records.map(collectionKey), href, label });

/** A source page's entries of one type as a set. */
export const sourceSet = (keys: string[], href: string, label: string): EntrySet => ({ keys, href, label, kind: 'source' });

/** The part of storage the set and query use; `window.sessionStorage` in the browser. */
export interface SessionStore {
  getItem?(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function sessionStore(): SessionStore | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** Reads the handed-off set from session storage, or undefined if missing, malformed, or blocked. */
export function readSet(store: SessionStore | null = sessionStore()): EntrySet | undefined {
  try {
    const raw = store?.getItem?.(SET_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<EntrySet> | null;
    if (!parsed || !Array.isArray(parsed.keys) || typeof parsed.href !== 'string' || typeof parsed.label !== 'string') return undefined;
    if (!parsed.keys.every((k) => typeof k === 'string')) return undefined;
    return {
      keys: parsed.keys,
      href: parsed.href,
      label: parsed.label,
      ...(parsed.kind === 'source' || parsed.kind === 'list' ? { kind: parsed.kind } : {}),
    };
  } catch {
    return undefined;
  }
}

/** Hands a set to the next detail page. With storage blocked, nothing is kept. */
export function saveSet(set: EntrySet, store: SessionStore | null = sessionStore()): void {
  try {
    store?.setItem(SET_STORAGE_KEY, JSON.stringify(set));
  } catch {
    // Storage is blocked: the detail page reads the type's default set.
  }
}

/** Clears any handed-off set from session storage. Every non-detail page calls this on load. */
export function clearSet(store: SessionStore | null = sessionStore()): void {
  try {
    store?.removeItem?.(SET_STORAGE_KEY);
  } catch {
    // Storage is blocked: nothing to clear.
  }
}

/** Reads a type's saved list query (`?…`, or empty). With storage blocked, returns empty. */
export function readQuery(ruleset: string, type: string, store: SessionStore | null = sessionStore()): string {
  try {
    return store?.getItem?.(queryStorageKey(ruleset, type)) ?? '';
  } catch {
    return '';
  }
}

/** Saves a type's list query (`?…`, or empty for a fresh list). With storage blocked, nothing is kept. */
export function saveQuery(ruleset: string, type: string, query: string, store: SessionStore | null = sessionStore()): void {
  try {
    store?.setItem(queryStorageKey(ruleset, type), query);
  } catch {
    // Storage is blocked: a detail page opened from elsewhere reads the type's defaults.
  }
}

