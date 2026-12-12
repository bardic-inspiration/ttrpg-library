// A whole number from what a reader typed, held to a range (docs/site/components.md#component-reference
// "Number field"). One helper for every integer field, so each reads out-of-range text the same way.

/** The whole number `raw` holds, or `null` when it holds none: empty text, a lone minus sign, or a word. */
export function parseInt10(raw: string): number | null {
  const n = Number.parseInt(raw, 10);
  return Number.isNaN(n) ? null : n;
}

/** `value` held to `min`..`max`: below the range is `min`, above it is `max`, and no number is `min`. */
export const clampInt = (value: number, min: number, max: number): number => (Number.isFinite(value) ? Math.min(max, Math.max(min, Math.trunc(value))) : min);
