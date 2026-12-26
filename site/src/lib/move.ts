// A list with one item moved, for every control that reorders one.

/** `items` with the one at `from` moved to `to`, or `items` itself where there is nowhere to go. */
export function move<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return items;
  const next = items.slice();
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}
