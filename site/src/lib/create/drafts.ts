// The create page's drafts (docs/site/create.md#drafts): entries in progress, kept in the browser's local storage as
// `{ [key]: { entry, updatedAt } }`. Like the Collection's store, every read and write is wrapped: with storage
// blocked, drafts last only for the page, and a store that can't be read is reset rather than thrown.
import type { Entry } from '#site/lib/data/library.ts';
import { assignIds } from './components.ts';

/** The local storage key drafts are kept under. */
export const DRAFTS_STORAGE_KEY = 'ttrpg-library:drafts';

/** The part of storage drafts use; `window.localStorage` in the browser. */
export interface DraftStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface SavedDraft {
  entry: Entry;
  /** Component entries owned by this draft's parent, in order; empty for types without components. */
  components: Entry[];
  /** An ISO timestamp. */
  updatedAt: string;
  /** The key of the draft this one was forked from (docs/site/create.md#fork-and-compare). Kept beside the entry, never in it. */
  forkOf?: string;
}

export type DraftSet = SavedDraft;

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

const isEntryLike = (value: unknown): value is Entry =>
  typeof value === 'object' && value !== null && typeof (value as Partial<Entry>).id === 'string';

const isSaved = (value: unknown): value is Omit<SavedDraft, 'components'> & { components?: Entry[] } => {
  if (typeof value !== 'object' || value === null) return false;
  const { entry, components, updatedAt, forkOf } = value as Partial<SavedDraft>;
  if (forkOf !== undefined && typeof forkOf !== 'string') return false;
  if (typeof updatedAt !== 'string' || !isEntryLike(entry)) return false;
  if (components !== undefined && (!Array.isArray(components) || !components.every(isEntryLike))) return false;
  return true;
};

function parse(raw: string | null): Drafts {
  if (raw === null) return {};
  const value: unknown = JSON.parse(raw);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('not a drafts object');
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, saved]) => isSaved(saved))
      .map(([key, saved]) => {
        const s = saved as Omit<SavedDraft, 'components'> & { components?: Entry[] };
        return [key, { ...s, components: s.components ?? [] }];
      }),
  );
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

/** The id a draft's first save takes: its own, or with `-2`, `-3`, and so on when a saved draft already has it, so a first save never replaces another draft. */
export function freeId(entry: { ruleset: string; type: string; id: string }, store: DraftStore | null = browserStore()): string {
  const drafts = read(store);
  let id = entry.id;
  for (let n = 2; drafts[draftKey({ ...entry, id })]; n++) id = `${entry.id}-${n}`;
  return id;
}

/** Saves `entry` (and its `components`, if any) under its own key, and returns the key. A draft that was forked keeps its link unless `forkOf` says otherwise. */
export function saveDraft(
  entry: Entry,
  now: Date = new Date(),
  store: DraftStore | null = browserStore(),
  forkOf?: string,
  components: Entry[] = [],
): string {
  const key = draftKey(entry);
  const drafts = read(store);
  const link = forkOf ?? drafts[key]?.forkOf;
  write({ ...drafts, [key]: { entry, components: [...components], updatedAt: now.toISOString(), ...(link && { forkOf: link }) } }, store);
  return key;
}

/**
 * Forks a saved draft: a copy of its entry (and components, re-id'd from the fork's id) under a new id (`<id>-fork`, then `-fork-2`, and so on),
 * saved with `forkOf` set to the original's key. The two edit independently afterwards. Returns the new key, or undefined when `key` isn't a saved draft.
 */
export function forkDraft(key: string, now: Date = new Date(), store: DraftStore | null = browserStore()): string | undefined {
  const drafts = read(store);
  const source = drafts[key];
  if (!source) return undefined;
  const base = `${source.entry.id.replace(/-fork(-\d+)?$/, '')}-fork`;
  let id = base;
  for (let n = 2; drafts[draftKey({ ...source.entry, id })]; n++) id = `${base}-${n}`;
  const forked = assignIds(structuredClone({ ...source.entry, id }), structuredClone(source.components));
  return saveDraft(forked.entry, now, store, key, forked.components);
}

/** Saved drafts grouped for the menu: each draft with the forks of it after it, a fork whose original is gone standing alone. */
export function groupForks<T extends { key: string; forkOf?: string }>(drafts: T[]): { draft: T; fork: boolean }[] {
  const keys = new Set(drafts.map((d) => d.key));
  const roots = drafts.filter((d) => !d.forkOf || !keys.has(d.forkOf));
  const under = (parent: string): { draft: T; fork: boolean }[] =>
    drafts.filter((d) => d.forkOf === parent).flatMap((d) => [{ draft: d, fork: true }, ...under(d.key)]);
  return roots.flatMap((d) => [{ draft: d, fork: false }, ...under(d.key)]);
}

export function deleteDraft(key: string, store: DraftStore | null = browserStore()): void {
  const { [key]: _gone, ...rest } = read(store);
  write(rest, store);
}

/** Resets the page's copy; for tests. */
export function resetPageDrafts(): void {
  pageDrafts = {};
}
