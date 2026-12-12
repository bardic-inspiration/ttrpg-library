// The library index's shape and the registry facets' value reads (docs/site.md#type-registry,
// docs/site.md#index-build): the index builder writes library.json with them, and the site's key
// lines and cards read an entry's values the same way.

import type { Link } from '#lib/refs.ts';
import type { Primitive } from '#lib/rules.ts';
import type { Facet } from '#lib/registry.ts';
import { isFlag, type SchemaSet } from '#lib/schema-walk.ts';

/** An entry's identifying fields, as the validator and the index read them from its file. */
export interface EntryHead {
  file: string;
  ruleset: string;
  type: string;
  id: string;
  name: string;
  image?: string;
  /** Official content, by its `author` (docs/content-model.md#source-and-author). */
  official?: boolean;
  /** A component, whose name is unique within its parent rather than its type (docs/content-model.md#components). */
  component?: boolean;
}

/** A valid entry as the validator hands it on: its head, a summary, and its stats. */
export type EntryBody = EntryHead & { summary: string; stats: unknown; [key: string]: unknown };

/**
 * The value at a dotted path such as `stats.abilities.str`, or undefined. Through an array of objects
 * the rest of the path reads each item, `stats.classes.class` giving every class's `class`: nested
 * arrays flatten, each value once in first-seen order, and undefined when no item has it.
 */
export function at(value: unknown, path: string): unknown {
  return walk(value, path.split('.'));
}

function walk(current: unknown, keys: string[]): unknown {
  if (keys.length === 0) return current;
  if (Array.isArray(current)) {
    const values = current.flatMap((item) => {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) return [];
      const value = walk(item, keys);
      return value === undefined ? [] : Array.isArray(value) ? value : [value];
    });
    const unique = values.filter((v, i) => values.findIndex((w) => JSON.stringify(w) === JSON.stringify(v)) === i);
    return unique.length > 0 ? unique : undefined;
  }
  if (typeof current !== 'object' || current === null) return undefined;
  return walk((current as Record<string, unknown>)[keys[0]!], keys.slice(1));
}

/** A ref facet's value as keys: a ref object reads as its `ref`, an array item by item. */
export function refKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(refKeys);
  const ref = typeof value === 'object' && value !== null ? (value as { ref?: unknown }).ref : undefined;
  return typeof ref === 'string' ? ref : value;
}

/** One record of library.json, in the docs/site.md#index-build shape and key order. */
export interface LibraryRecord {
  id: string;
  ruleset: string;
  /** The work the entry belongs to, or null (docs/content-model.md#source-and-author). */
  source: string | null;
  author: string;
  type: string;
  name: string;
  /** Empty for a ruleset primitive, which has no summary. */
  summary: string;
  /** The detail page, or a primitive's section on its rules page, under the site base. */
  url: string;
  image: string | null;
  /** A map's diagram as its card's thumbnail (docs/site/gallery.md#gallery "Cards"), checked and rewritten; null for any other type. */
  diagram: string | null;
  facets: Record<string, unknown>;
  /** Null for a ruleset primitive, which has no `meta`. */
  createdAt: string | null;
  refs: Link[];
  refBy: Link[];
}

/** `data/<ruleset>/<type>/<id>.export.json`: the entry and its derived values, as an exporter receives them (docs/export.md#exporter-interface). */
export interface ExportBundle {
  /** The entry, or a primitive with its ruleset: `ruleset`, `type`, `id`, `name`, and `stats`. */
  entry: EntryBody | (Primitive & { ruleset: string });
  derived: Record<string, unknown>;
  /** The names of the entries and rules the entry links to, by `<type>/<id>`, for translators that write links as names. */
  names: Record<string, string>;
}

/**
 * The registry's facets for one entry, in registry order (docs/site.md#type-registry). A missing value
 * is left out, except an omitted optional flag, which reads as `false` (docs/content-model.md#situational-fields).
 * A ref facet holds its refs' keys.
 */
export function facetValues(item: { stats: unknown; derived: Record<string, unknown> }, facets: Facet[], schemas: SchemaSet): Record<string, unknown> {
  const source = { stats: item.stats, derived: item.derived };
  const out: Record<string, unknown> = {};
  for (const { path, ref } of facets) {
    const value = at(source, path);
    if (value !== undefined) out[path] = ref ? refKeys(value) : value;
    else if (path.startsWith('stats.') && isFlag(path.slice('stats.'.length), schemas)) out[path] = false;
  }
  return out;
}
