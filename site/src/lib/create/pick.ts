// The create forms' copy by name (docs/site/create.md#form-modules): a form lists the properties it edits, so one its
// list lacks is left behind, and the round-trip test says what is lost.

/** Deep copies of the properties of `value` that `keys` name; a value that isn't an object gives nothing. */
export function pick<T = Record<string, unknown>>(value: unknown, keys: readonly string[]): T {
  if (value === null || typeof value !== 'object') return {} as T;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(keys.filter((key) => key in source).map((key) => [key, structuredClone(source[key])])) as T;
}

/** `pick` of each in a list. What isn't a list is returned as it is, for the validator to name. */
export function each<T = Record<string, unknown>>(list: unknown, keys: readonly string[]): T[] {
  return (Array.isArray(list) ? list.map((item) => pick<T>(item, keys)) : list) as T[];
}
