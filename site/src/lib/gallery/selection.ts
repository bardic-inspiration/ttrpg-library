// What the Export button runs on (docs/site.md#gallery "Cart and set actions",
// docs/export.md#exporter-interface): the print cart, and only the cart, on every page.
import type { EntryKey } from '../../exporters/types.ts';
import { cartKey } from '../cart.ts';
import type { LibraryRecord } from './config.ts';

/** An entry an export receives: its key, and its name once library.json has given it. */
export type TargetEntry = EntryKey & { name?: string };

export interface SetTarget {
  /** The entries the export receives, in the order they were added to the cart. */
  records: TargetEntry[];
}

/** The cart's entries as library.json has them, in the order they were added, leaving out keys the library doesn't have. */
export function setTarget(all: LibraryRecord[], cart: readonly string[]): SetTarget {
  const byKey = new Map(all.map((record) => [cartKey(record), record]));
  return { records: cart.flatMap((key) => byKey.get(key) ?? []) };
}

/** Says what an export targets: "3 in collection". */
export const targetText = ({ records }: SetTarget): string => `${records.length} in collection`;

/** A cart key's entry, or nothing when the key isn't `<ruleset>/<type>/<id>`. */
export function keyEntry(key: string): EntryKey[] {
  const [ruleset, type, id, ...rest] = key.split('/');
  return ruleset && type && id && rest.length === 0 ? [{ ruleset, type, id }] : [];
}

/** The cart alone, from its keys, before library.json is loaded. */
export const cartTarget = (cart: readonly string[]): SetTarget => ({ records: cart.flatMap(keyEntry) });
