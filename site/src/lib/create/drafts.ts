// The create page's drafts (docs/site/create.md#drafts): entries in progress, kept in the browser's local storage as
// `{ [key]: { entry, updatedAt } }`. Like the Collection's store, every read and write is wrapped: with storage
// blocked, drafts last only for the page, and a store that can't be read is reset rather than thrown.
import type { Entry } from '#site/lib/data/library.ts';

/** The local storage key drafts are kept under. */
export const DRAFTS_STORAGE_KEY = 'ttrpg-library:drafts';

/** The part of storage drafts use; `window.localStorage` in the browser. */
export interface DraftStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SavedDraft {
  entry: Entry;
  /** An ISO timestamp. */
  updatedAt: string;
}

export type Drafts = Record<string, SavedDraft>;

/** A draft's key: `<ruleset>/<type>/<id>`. */
export const draftKey = (entry: { ruleset: string; type: string; id: string }): string => `${entry.ruleset}/${entry.type}/${entry.id}`;

// The page's own copy, which is every draft while storage is blocked.
let pageDrafts: Drafts = {};

function browserStore(): DraftStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

const isSaved = (value: unknown): value is SavedDraft => {
  if (typeof value !== 'object' || value === null) return false;
  const { entry, updatedAt } = value as Partial<SavedDraft>;
  return typeof updatedAt === 'string' && typeof entry === 'object' && entry !== null && typeof entry.id === 'string';
};

function parse(raw: string | null): Drafts {
  if (raw === null) return {};
  const value: unknown = JSON.parse(raw);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('not a drafts object');
  return Object.fromEntries(Object.entries(value).filter(([, saved]) => isSaved(saved)));
}

function read(store: DraftStore | null): Drafts {
  if (!store) return pageDrafts;
  try {
    pageDrafts = parse(store.getItem(DRAFTS_STORAGE_KEY));
  } catch {
    // Unreadable: start over from none, so the next save writes a good store.
    pageDrafts = {};
    try {
      store.setItem(DRAFTS_STORAGE_KEY, '{}');
    } catch {
      // Storage is blocked: drafts last only for the page.
    }
  }
  return pageDrafts;
}

function write(drafts: Drafts, store: DraftStore | null): void {
  pageDrafts = drafts;
  try {
    store?.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // Storage is blocked: drafts last only for the page.
  }
}

/** The drafts of a ruleset and type, most recently saved first. */
export function listDrafts(ruleset: string, type: string, store: DraftStore | null = browserStore()): (SavedDraft & { key: string })[] {
  return Object.entries(read(store))
    .filter(([, { entry }]) => entry.ruleset === ruleset && entry.type === type)
    .map(([key, saved]) => ({ key, ...saved }))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function loadDraft(key: string, store: DraftStore | null = browserStore()): SavedDraft | undefined {
  return read(store)[key];
}

/** Saves `entry` under its own key, and returns the key. */
export function saveDraft(entry: Entry, now: Date = new Date(), store: DraftStore | null = browserStore()): string {
  const key = draftKey(entry);
  write({ ...read(store), [key]: { entry, updatedAt: now.toISOString() } }, store);
  return key;
}

export function deleteDraft(key: string, store: DraftStore | null = browserStore()): void {
  const { [key]: _gone, ...rest } = read(store);
  write(rest, store);
}

/** Resets the page's copy; for tests. */
export function resetPageDrafts(): void {
  pageDrafts = {};
}
