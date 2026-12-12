// The Library's records, shared with the page header and detail page (docs/site/shell.md#page-header,
// docs/site/detail.md#detail-page). The header's Collection menu and Export live outside the gallery island, so
// the gallery publishes the records it loaded through a window event, and the header needn't fetch
// library.json again. Off a type's page, `loadLibrary` shares one fetch across islands.
import { collectionKey, pruneCollection } from '../collection/store.ts';
import { fetchFresh } from './fetch-fresh.ts';
import type { LibraryRecord } from '../gallery/config.ts';

/** Dispatched on `window` when the gallery's view changes. */
export const VIEW_EVENT = 'ttrpg-library:view';

export interface LibraryView {
  /** Every entry, once library.json has loaded. */
  records?: LibraryRecord[];
  /** The entries passing the list's filters (its search aside): the search field's suggestions come from these. */
  filtered?: LibraryRecord[];
}

let current: LibraryView | undefined;
let loading: Promise<LibraryRecord[]> | undefined;

/** The gallery's latest view, if a gallery on this page has published one. */
export const currentView = (): LibraryView | undefined => current;

/** Publishes the gallery's view to the header. */
export function publishView(view: LibraryView): void {
  current = view;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(VIEW_EVENT));
}

/** Calls `listener` with each view the gallery publishes. Returns the unsubscribe function. */
export function onViewChange(listener: (view: LibraryView) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const heard = () => current && listener(current);
  window.addEventListener(VIEW_EVENT, heard);
  return () => window.removeEventListener(VIEW_EVENT, heard);
}

/** Forgets the published view; for tests. */
export function resetView(): void {
  current = undefined;
}

/** Fetches library.json once per page load and prunes missing entries from the Collection. */
export async function loadLibrary(base: string): Promise<LibraryRecord[]> {
  loading ??= fetchFresh(`${base}library.json`).then((response) => {
    if (!response.ok) throw new Error(`Fetching library.json failed with status ${response.status}`);
    return response.json() as Promise<LibraryRecord[]>;
  });
  try {
    const all = await loading;
    pruneCollection(new Set(all.map(collectionKey)));
    return all;
  } catch (error) {
    loading = undefined;
    throw error;
  }
}

/** Forgets the loaded library; for tests. */
export function resetLibraryLoader(): void {
  loading = undefined;
}

