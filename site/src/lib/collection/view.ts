// The Collection (docs/site.md#the-collection): the reader-facing name of the cart. What its
// controls say, how its drawer groups and orders entries, and what follows a removal. Storage and
// code keep the cart's name (lib/collection/store.ts).
import { addAllToCart, setInCart } from './store.ts';
import { showToast } from '../shared/toast.ts';

/** What the Collection button's hidden text adds after its count badge, so it's named "Collection, 3 entries". */
export const entriesSuffix = (count: number): string => (count === 1 ? ' entry' : ' entries');

/** The drawer foot's title, which names its export buttons: "Export 3 entries", or "Export 1 entry". */
export const exportTitle = (count: number): string => `Export ${count}${entriesSuffix(count)}`;

/** A bookmark's accessible name: "Add Aboleth to collection", or "Remove Aboleth from collection". */
export const bookmarkLabel = (name: string, inCollection: boolean): string =>
  inCollection ? `Remove ${name} from collection` : `Add ${name} to collection`;

/** What the toast says after a toggle: "Added Aboleth to your collection", or "Removed Aboleth". */
export const toggleMessage = (name: string, inCollection: boolean): string =>
  inCollection ? `Added ${name} to your collection` : `Removed ${name}`;

/** Adds an entry to the end of the Collection, or removes it, and confirms it in the toast. */
export function collect(key: string, name: string, on: boolean): void {
  setInCart(key, on);
  showToast(toggleMessage(name, on));
}

/** The most entries a list's Add to collection takes at once (docs/site.md#gallery "Active filters"). */
export const ADD_LIMIT = 150;

/** Add to collection's label: "Add 12 to collection". */
export const addAllLabel = (count: number): string => `Add ${count} to collection`;

/** What the toast says after adding many: "Added 12 entries to your collection". */
export const addedMessage = (count: number): string => `Added ${count}${entriesSuffix(count)} to your collection`;

/** Adds every key to the end of the Collection in order, skipping those already in, and confirms it in the toast. */
export function collectAll(keys: readonly string[]): number {
  const added = addAllToCart(keys);
  showToast(addedMessage(added));
  return added;
}

/** One of the drawer's groups: a type's entries, in the order they were added. */
export interface TypeGroup<T> {
  ruleset: string;
  type: string;
  entries: T[];
}

/** Groups entries by type, the types in the order they were first added, each group's entries in added order. */
export function groupByType<T extends { ruleset: string; type: string }>(entries: readonly T[]): TypeGroup<T>[] {
  const groups = new Map<string, TypeGroup<T>>();
  for (const entry of entries) {
    const key = `${entry.ruleset}/${entry.type}`;
    let group = groups.get(key);
    if (!group) {
      group = { ruleset: entry.ruleset, type: entry.type, entries: [] };
      groups.set(key, group);
    }
    group.entries.push(entry);
  }
  return [...groups.values()];
}

/** The row that takes focus after `removed` leaves: the next one in the drawer's order, or none (then Close). */
export const focusAfterRemove = (order: readonly string[], removed: string): string | undefined => {
  const at = order.indexOf(removed);
  return at === -1 ? undefined : order[at + 1];
};
