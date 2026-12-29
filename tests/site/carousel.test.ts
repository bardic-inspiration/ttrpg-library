// @vitest-environment happy-dom
// The shared carousel (docs/site/components.md#component-reference "Carousel").
import { act } from 'preact/test-utils';
import { h, render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it, vi } from 'vitest';
import Carousel from '#site/components/shared/Carousel.tsx';

const items = () => [1, 2, 3].map((n) => h('li', { key: n }, `Item ${n}`));

describe('the carousel', () => {
  it('renders a region named by its label around one row of its items, and no controls', () => {
    expect(renderToString(h(Carousel, { label: 'Characters', children: items() }))).toBe(
      '<section class="carousel" aria-roledescription="carousel" aria-label="Characters"><ul class="carousel__track"><li>Item 1</li><li>Item 2</li><li>Item 3</li></ul></section>',
    );
  });

  it('steps through snap points only where the track overflows and responds to scroll and resize', () => {
    const root = document.createElement('div');
    let measure: () => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      constructor(update: () => void) { measure = update; }
      observe() {}
      disconnect = disconnect;
    });
    try {
      act(() => render(h(Carousel, { label: 'Books', children: items(), controls: true }), root));
      const track = root.querySelector('ul')!;
      const arrows = () => [...root.querySelectorAll('button')];
      expect(arrows()).toHaveLength(0);
      let width = 220;
      Object.defineProperties(track, {
        scrollWidth: { value: 360 },
        clientWidth: { get: () => width },
      });
      for (const [i, item] of [...track.children].entries()) Object.defineProperty(item, 'offsetLeft', { value: 8 + i * 120 });
      track.scrollTo = (options: ScrollToOptions | number = {}) => {
        track.scrollLeft = typeof options === 'number' ? options : options.left ?? track.scrollLeft;
        track.dispatchEvent(new Event('scroll'));
      };
      act(() => measure());
      expect(arrows().map((b) => b.disabled)).toEqual([true, false]);
      expect(new Set(arrows().map((b) => b.getAttribute('aria-label'))).size).toBe(2);
      act(() => arrows()[1]!.click());
      expect(track.scrollLeft).toBe(120);
      expect(arrows().map((b) => b.disabled)).toEqual([false, false]);
      act(() => arrows()[1]!.click());
      expect(track.scrollLeft).toBe(140);
      expect(arrows().map((b) => b.disabled)).toEqual([false, true]);
      act(() => arrows()[0]!.click());
      expect(track.scrollLeft).toBe(120);
      act(() => track.scrollTo({ left: 0 }));
      expect(arrows()[0]!.disabled).toBe(true);
      width = 360;
      act(() => measure());
      expect(arrows()).toHaveLength(0);
    } finally {
      act(() => render(null, root));
      vi.unstubAllGlobals();
    }
    expect(disconnect).toHaveBeenCalled();
  });
});
