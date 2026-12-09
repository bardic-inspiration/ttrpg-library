// @vitest-environment happy-dom
// The cycling card gallery (docs/site/components.md#component-reference "CardGallery" `cycle`):
// the rules in lib/card-cycle.ts, the component's swaps, and each source page's pool.
import { h, render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import registryJson from '../../config/types.json' with { type: 'json' };
import CardGallery from '../../site/src/components/shared/CardGallery.tsx';
import { CYCLE_POOL, createDeck, pickSlot, samplePool, shuffle, visibleCount } from '../../site/src/lib/card-cycle.ts';
import type { EntryCardData } from '../../site/src/lib/entry-card.ts';
import type { Registry } from '../../site/src/lib/gallery/config.ts';
import { loadSourcePages } from '../../site/src/lib/landing-load.ts';

/** A random source that walks a fixed sequence, repeating it. */
const sequence = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};

describe('card cycle rules', () => {
  it('shuffles into a permutation without changing the original', () => {
    const items = [1, 2, 3, 4, 5, 6];
    const out = shuffle(items, sequence(0.9, 0.1, 0.5));
    expect([...out].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('samples at most the pool size', () => {
    const items = Array.from({ length: 100 }, (_, i) => i);
    expect(samplePool(items)).toHaveLength(CYCLE_POOL);
    expect(samplePool([1, 2, 3])).toHaveLength(3);
    expect(new Set(samplePool(items)).size).toBe(CYCLE_POOL);
  });

  it('fits whole cards to the row, one on a phone, never more than the pool holds', () => {
    expect(visibleCount(390, 240, 16, 24)).toBe(1);
    expect(visibleCount(600, 240, 16, 24)).toBe(1);
    expect(visibleCount(700, 240, 16, 24)).toBe(2);
    expect(visibleCount(1000, 240, 16, 24)).toBe(3);
    expect(visibleCount(1100, 240, 16, 24)).toBe(4);
    expect(visibleCount(5000, 240, 16, 6)).toBe(6);
    expect(visibleCount(1000, 240, 16, 0)).toBe(0);
  });

  it('picks a slot within the cards on screen', () => {
    expect(pickSlot(3, () => 0)).toBe(0);
    expect(pickSlot(3, () => 0.5)).toBe(1);
    expect(pickSlot(3, () => 0.999999)).toBe(2);
    expect(pickSlot(3, () => 1)).toBe(2);
  });

  it('draws every card of a pool once before repeating, and never one already on screen', () => {
    const pool = ['a', 'b', 'c', 'd', 'e'];
    const deck = createDeck(pool, sequence(0.3, 0.8, 0.1));
    const shown = ['a'];
    const drawn: string[] = [];
    for (let i = 0; i < 12; i++) {
      const next = deck.next(shown)!;
      expect(shown).not.toContain(next);
      drawn.push(next);
    }
    expect(new Set(drawn.slice(0, 4)).size).toBe(4);
  });

  it('draws nothing when every card is on screen', () => {
    expect(createDeck(['a', 'b']).next(['a', 'b'])).toBeUndefined();
  });
});

const card = (n: number): EntryCardData => ({
  record: {
    id: `c${n}`,
    ruleset: 'r',
    source: null,
    author: 'publisher',
    type: 'creature',
    name: `Card ${n}`,
    summary: 'Summary',
    url: `/r/creature/c${n}/`,
    image: null,
    diagram: null,
    facets: {},
    createdAt: null,
    refs: [],
    refBy: [],
  },
  keyLine: 'Creature',
  source: 'S',
});
const pool = Array.from({ length: 8 }, (_, i) => card(i));
const names = (root: Element) => [...root.querySelectorAll('.card__name')].map((e) => e.textContent);

describe('the cycling gallery', () => {
  it('renders the first cards in a labelled list before it runs', () => {
    const html = renderToString(h(CardGallery, { cycle: true, cards: pool, label: 'A sample' }));
    expect(html).toContain('class="card-cycle"');
    expect(html).toContain('aria-label="A sample"');
    expect(html.match(/class="card__name"/g)).toHaveLength(3);
  });

  describe('running', () => {
    const root = document.createElement('div');
    const rects = HTMLElement.prototype.getBoundingClientRect;

    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
      vi.stubGlobal('requestAnimationFrame', (fn: () => void) => setTimeout(fn, 0));
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1000 });
      HTMLElement.prototype.getBoundingClientRect = () => ({ width: 300, height: 120 }) as DOMRect;
      document.body.append(root);
    });
    afterEach(() => {
      render(null, root);
      root.remove();
      vi.useRealTimers();
      vi.unstubAllGlobals();
      delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
      HTMLElement.prototype.getBoundingClientRect = rects;
    });

    const mount = async (props: Record<string, unknown> = {}) => {
      await act(() => render(h(CardGallery, { cycle: true, cards: pool, label: 'A sample', fade: 100, interval: 500, ...props }), root));
      return root.querySelector('.card-cycle') as HTMLElement;
    };

    it('shows as many whole cards as fit and reserves the tallest card’s height', async () => {
      const row = await mount();
      expect(row.querySelectorAll(':scope > li')).toHaveLength(3);
      expect(row.style.minBlockSize).toBe('120px');
    });

    it('sits where `align` puts it, and centers a phone’s single card', async () => {
      expect((await mount()).dataset.align).toBe('center');
      expect((await mount({ align: 'left' })).dataset.align).toBe('left');
      render(null, root);
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 390 });
      const row = await mount({ align: 'left' });
      expect(row.hasAttribute('data-single')).toBe(true);
    });

    it('swaps one card on screen for one that was not, after the interval and a fade out and in', async () => {
      const row = await mount();
      const before = names(row);
      await act(() => void vi.advanceTimersByTime(500));
      expect(row.querySelectorAll('[data-phase="out"]')).toHaveLength(1);
      await act(() => void vi.advanceTimersByTime(100));
      const after = names(row);
      expect(after).toHaveLength(3);
      expect(new Set(after).size).toBe(3);
      expect(after.filter((n) => !before.includes(n))).toHaveLength(1);
      expect(before.filter((n) => !after.includes(n))).toHaveLength(1);
    });

    it('swaps at once when a swipe passes the distance, and not before', async () => {
      const row = await mount({ interval: 100000 });
      const at = (type: string, x: number) => act(() => void row.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), { clientX: x, pointerType: 'touch' })));
      await at('pointerdown', 200);
      await at('pointermove', 170);
      expect(row.querySelectorAll('[data-phase]')).toHaveLength(0);
      await at('pointermove', 150);
      expect(row.querySelectorAll('[data-phase="out"]')).toHaveLength(1);
    });

    it('stays still when the pool is no bigger than the row', async () => {
      const row = await mount({ cards: pool.slice(0, 3) });
      await act(() => void vi.advanceTimersByTime(5000));
      expect(row.querySelectorAll('[data-phase]')).toHaveLength(0);
      expect(names(row)).toEqual(['Card 0', 'Card 1', 'Card 2']);
    });
  });
});

describe('a source page’s pool', () => {
  const registry = registryJson as unknown as Registry;
  const pages = loadSourcePages(registry, 'dnd-5e-2024');

  it('holds cards of the source’s own entries, up to the pool size and without repeats', () => {
    for (const page of pages) {
      expect(page.pool.length, page.source.name).toBe(Math.min(page.source.count, CYCLE_POOL));
      expect(new Set(page.pool.map((c) => c.record.url)).size, page.source.name).toBe(page.pool.length);
      for (const c of page.pool) expect(c.source, page.source.name).toBe(page.source.name);
    }
  });
});
