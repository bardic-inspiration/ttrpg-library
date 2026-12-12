// The reader's Table | Cards choice (docs/site/gallery.md#gallery "The page"): one setting for the whole
// site, kept in the browser's local storage so it holds across pages and reloads. Every read and write
// is wrapped: with storage blocked, the choice lasts only for the page.
import type { ListView } from './config.ts';

/** The local storage key the choice is kept under. */
export const VIEW_MODE_STORAGE_KEY = 'ttrpg-library:view';

/** The part of storage the choice uses; `window.localStorage` in the browser. */
export interface ViewModeStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStore(): ViewModeStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The saved choice, or `undefined` when the reader hasn't made one. */
export function readViewMode(store: ViewModeStore | null = browserStore()): ListView | undefined {
  try {
    const raw = store?.getItem(VIEW_MODE_STORAGE_KEY);
    return raw === 'table' || raw === 'cards' ? raw : undefined;
  } catch {
    return undefined;
  }
}

/** Saves the choice for every list on the site. */
export function writeViewMode(view: ListView, store: ViewModeStore | null = browserStore()): void {
  try {
    store?.setItem(VIEW_MODE_STORAGE_KEY, view);
  } catch {
    // Storage is blocked: the choice lasts only for the page.
  }
}
