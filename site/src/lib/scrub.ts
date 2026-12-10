// Vertical scrubbing for a whole-number field (docs/site/components.md#component-reference "Number field"):
// dragging up raises the value and dragging down lowers it. One helper, so every integer field scrubs alike.
//
// A short range moves one step per fixed distance, scaled so the whole range takes about the same travel,
// and a quick drag moves further. A wide range moves by a table of steps (1, 10, 100, 1000): the longer a
// stroke runs in one direction, the bigger the step, and reversing starts the next stroke at 1 again. Going
// down, the step is also capped by the value, so a fall slows as it nears zero and stops on round numbers.
import { clampInt } from './int.ts';

/** Pixels a press must travel before it counts as a scrub rather than a click. */
export const SCRUB_THRESHOLD = 3;

/** Pixels the whole of a short range takes to cross, within `MIN_PX`..`MAX_PX` per step. */
const TRAVEL = 200;
const MIN_PX = 10;
const MAX_PX = 30;
/** How much a quick drag adds to a short range's step: `1 + ACCEL * px per ms`, up to `MAX_SPEED`. */
const ACCEL = 0.3;
const MAX_SPEED = 3;
/** A range with more steps than this moves by the table of steps instead. */
const TABLE_SPAN = 100;
const TABLE_PX = 10;
/** The step of each tier, and the stroke length in pixels at which the next tier begins. */
const TIER_STEPS = [1, 10, 100, 1000] as const;
const TIER_STARTS = [100, 250, 500] as const;
/** Shift slows a short range to this share of its rate; Alt speeds it by this factor. */
const FINE = 0.25;
const COARSE = 10;

export interface ScrubKeys {
  /** Slower: steps of 1 on a wide range, a quarter of the rate on a short one. */
  fine?: boolean;
  /** Faster on a short range. */
  coarse?: boolean;
}

export interface Scrub {
  /** The value after the pointer reaches `y` (client pixels) at `time` (ms). */
  move(y: number, time: number, keys?: ScrubKeys): number;
}

/** Pixels of drag per step on a short range: the range takes about `TRAVEL` to cross. */
export const pixelsPerStep = (span: number): number => Math.min(MAX_PX, Math.max(MIN_PX, TRAVEL / span));

const tierStep = (distance: number): number => TIER_STEPS[TIER_STARTS.filter((start) => distance >= start).length] ?? 1;

/** The largest step a fall from `value` takes: 1000 above 1000, 100 above 100, 10 above 10, else 1. */
const fallStep = (value: number): number => [...TIER_STEPS].reverse().find((step) => step === 1 || value > step) ?? 1;

/** Starts a scrub of a field holding `value` within `min`..`max`, with the pointer at `y` at `time`. */
export function startScrub(min: number, max: number, value: number, y: number, time: number): Scrub {
  const span = max - min;
  let current = clampInt(value, min, max);
  let lastY = y;
  let lastTime = time;
  let rising: boolean | null = null;
  let anchorY = y;
  let step = 1;
  let carry = 0;

  // Applies whole steps from the carry and keeps the remainder; at an end of the range the remainder is dropped.
  const apply = (next: number, whole: number) => {
    carry -= whole;
    const held = clampInt(next, min, max);
    if (held === min || held === max) carry = 0;
    current = held;
  };

  return {
    move(pointerY, now, keys = {}) {
      const moved = lastY - pointerY;
      if (moved === 0) return current;
      if (span > TABLE_SPAN) {
        const up = moved > 0;
        if (up !== rising) {
          anchorY = lastY;
          rising = up;
          carry = 0;
        }
        const reach = tierStep(Math.abs(anchorY - pointerY));
        const next = keys.fine ? 1 : up ? reach : Math.min(reach, fallStep(current));
        if (next !== step) {
          step = next;
          carry = 0;
        }
        carry += moved / TABLE_PX;
        lastY = pointerY;
        const whole = Math.trunc(carry);
        if (whole !== 0) {
          let target = current + whole * step;
          if (step > 1) target = (whole > 0 ? Math.floor(target / step) : Math.ceil(target / step)) * step;
          apply(target, whole);
        }
        return current;
      }
      const speed = Math.min(MAX_SPEED, Math.abs(moved) / Math.max(1, now - lastTime));
      carry += (moved / pixelsPerStep(span)) * (1 + ACCEL * speed) * (keys.fine ? FINE : 1) * (keys.coarse ? COARSE : 1);
      lastY = pointerY;
      lastTime = now;
      const whole = Math.trunc(carry);
      if (whole !== 0) apply(current + whole, whole);
      return current;
    },
  };
}
