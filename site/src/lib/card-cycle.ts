// The rules behind a cycling card gallery (docs/site/components.md#component-reference "CardCollection"):
// how many cards fit a row, which on-screen card a swap replaces, and which card replaces it. Pure
// functions over an injected `random`, so the component and its tests read the same rules.

/** How long a card takes to fade out, and then to fade in, in milliseconds. */
export const CYCLE_FADE = 720;

/** How long a gallery waits between one swap and the next, in milliseconds. */
export const CYCLE_INTERVAL = 2880;

/** How many cards a build embeds for a gallery to draw on. */
export const CYCLE_POOL = 24;

/** How far a swipe travels before it swaps a card, in pixels. */
export const SWIPE_DISTANCE = 40;

/** The widest a row counts as one card, a phone's, in pixels. */
export const SINGLE_CARD_WIDTH = 600;

export type Random = () => number;

/** A copy of `items` in random order (Fisher-Yates). */
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Up to `size` of `items` at random: the pool a build embeds for one gallery. */
export const samplePool = <T>(items: readonly T[], size: number = CYCLE_POOL, random: Random = Math.random): T[] =>
  shuffle(items, random).slice(0, size);

/**
 * How many whole cards fit a row `width` pixels wide, `card` pixels each with `gap` between, at
 * least one and at most `available`. A row `SINGLE_CARD_WIDTH` or narrower shows one.
 */
export function visibleCount(width: number, card: number, gap: number, available: number): number {
  if (available < 1) return 0;
  if (width <= SINGLE_CARD_WIDTH) return 1;
  return Math.max(1, Math.min(available, Math.floor((width + gap) / (card + gap))));
}

/** Which of `count` on-screen cards the next swap replaces. */
export const pickSlot = (count: number, random: Random = Math.random): number => Math.min(count - 1, Math.floor(random() * count));

/**
 * A shuffled deck over a pool, walked one card at a time: each draw costs the same however big the
 * pool is, never repeats a card until the pool is spent, and skips any card already `shown`. It
 * reshuffles when spent, and draws nothing when every card is on screen.
 */
export function createDeck<T>(pool: readonly T[], random: Random = Math.random) {
  let deck: T[] = [];
  return {
    next(shown: readonly T[]): T | undefined {
      for (let pass = 0; pass < 2; pass++) {
        while (deck.length > 0) {
          const card = deck.pop()!;
          if (!shown.includes(card)) return card;
        }
        deck = shuffle(pool, random);
      }
      return undefined;
    },
  };
}
