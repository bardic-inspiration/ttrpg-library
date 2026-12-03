// Reading a registry facet's value off an entry (docs/site.md#type-registry): the index builder's
// facets and the site's key lines (docs/site.md#key-lines) read values the same way.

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
