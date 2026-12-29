/** Display only: whole, grouped XP, with equal bounds shown once. Comparisons use the raw amounts. */
export function formatXp(value: number | readonly [number, number]): string {
  const [min, max] = typeof value === 'number' ? [value, value] : value;
  const low = Math.round(min).toLocaleString('en-US');
  const high = Math.round(max).toLocaleString('en-US');
  return low === high ? low : `${low}–${high}`;
}
