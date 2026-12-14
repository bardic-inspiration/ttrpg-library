// How the landing page's shelf makes room for a book (docs/site/landing.md#the-shelf), as pure
// geometry over one row of books measured on the page, or one stack, so the script and its tests
// share it.

/** A book on a row, measured: its left edge and width in pixels, and its group's index. */
export interface RowBook {
  left: number;
  width: number;
  group: number;
}

export interface TipRoom {
  /** The clear space the tipping book needs on its right, at least its height × sin(angle). */
  reach: number;
  /** What the gap on its left inside its group widens by. */
  spread: number;
  /** The narrowest a gap between groups closes to. */
  minGap: number;
}

/** The clear space a book of `height` needs on its right to tip `angle` degrees about its foot. */
export const tipReach = (height: number, angle: number): number => height * Math.sin((angle * Math.PI) / 180);

/**
 * How far each book of a row slides when book `active` tips: the gap on its right becomes `reach`,
 * the gap on its left inside its group widens by `spread`, and the gaps between groups share what
 * is left, so the row's first and last edges stay put. A book at the row's end tips into room the
 * gaps make before its end. A row with no gap between groups to give takes what it needs past its end.
 */
export function tipShifts(row: RowBook[], active: number, room: TipRoom): number[] {
  if (active < 0 || active >= row.length) return row.map(() => 0);
  const rest = row.map((book, j) => (j === 0 ? 0 : book.left - (row[j - 1]!.left + row[j - 1]!.width)));
  const between = row.map((book, j) => j > 0 && row[j - 1]!.group !== book.group);
  const fixed = row.map((_, j) => j === 0 || !between[j]);
  const gaps = rest.slice();
  if (active > 0 && !between[active]) gaps[active] = rest[active]! + room.spread;
  // A book at the row's end tips into room made at the end, against the bookend.
  let trailing = 0;
  if (active + 1 < row.length) {
    gaps[active + 1] = Math.max(rest[active + 1]!, room.reach);
    fixed[active + 1] = true;
  } else trailing = room.reach;
  const free = gaps.filter((_, j) => !fixed[j]).length;
  if (free > 0) {
    const total = rest.reduce((sum, g) => sum + g, 0);
    const used = gaps.reduce((sum, g, j) => sum + (fixed[j] ? g : 0), 0) + trailing;
    const share = Math.max(room.minGap, (total - used) / free);
    for (let j = 0; j < gaps.length; j++) if (!fixed[j]) gaps[j] = share;
  }
  let moved = 0;
  return row.map((_, j) => (moved += gaps[j]! - rest[j]!));
}

/**
 * How far each book of a stack moves up, in pixels (negative is up), when book `active` is lifted out:
 * the books under it stay put, it rises `spread`, and those over it twice that, so a gap of `spread`
 * opens either side of it.
 */
export function stackShifts(count: number, active: number, spread: number): number[] {
  if (active < 0 || active >= count) return Array.from({ length: count }, () => 0);
  return Array.from({ length: count }, (_, j) => (j < active ? -2 * spread : j === active ? -spread : 0));
}
