// What the Collection's export runs on (docs/site/gallery.md#gallery "Collection and set actions",
// docs/export.md#exporter-interface): the Collection, and only the Collection, on every page.
import type { EntryKey } from '#site/exporters/types.ts';
import { collectionKey } from './store.ts';
import type { LibraryRecord } from '../gallery/config.ts';

/** An entry an export receives: its key, and its name once library.json has given it. */
export type TargetEntry = EntryKey & { name?: string };

export interface SetTarget {
  /** The entries the export receives, in the order they were added to the Collection. */
  records: TargetEntry[];
}

/** The Collection's entries as library.json has them, in the order they were added, leaving out keys the library doesn't have. */
export function setTarget(all: LibraryRecord[], collection: readonly string[]): SetTarget {
  const byKey = new Map(all.map((record) => [collectionKey(record), record]));
  return { records: collection.flatMap((key) => byKey.get(key) ?? []) };
}

/** A Collection key's entry, or nothing when the key isn't `<ruleset>/<type>/<id>`. */
export function keyEntry(key: string): EntryKey[] {
  const [ruleset, type, id, ...rest] = key.split('/');
  return ruleset && type && id && rest.length === 0 ? [{ ruleset, type, id }] : [];
}

/** The Collection alone, from its keys, before library.json is loaded. */
export const collectionTarget = (collection: readonly string[]): SetTarget => ({ records: collection.flatMap(keyEntry) });
