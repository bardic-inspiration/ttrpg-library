// @vitest-environment happy-dom
// The shared carousel (docs/site/components.md#component-reference "Carousel").
import { h, render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { describe, expect, it, vi } from 'vitest';
import Carousel, { carouselTarget } from '#site/components/shared/Carousel.tsx';

const items = () => [1, 2, 3].map((n) => h('li', { key: n }, `Item ${n}`));

describe('the carousel', () => {
  it('renders a region named by its label around one row of its items, with no controls before it runs', () => {
    expect(renderToString(h(Carousel, { label: 'Characters', children: items() }))).toBe(
      '<section class="carousel" aria-roledescription="carousel" aria-label="Characters"><ul class="carousel__track"><li>Item 1</li><li>Item 2</li><li>Item 3</li></ul></section>',
    );
  });

  it('steps one item on, and wraps around at either end', () => {
    const row = { width: 300, scrollWidth: 900 };
    const starts = [0, 200, 400, 600, 800];
    expect(carouselTarget('next', { ...row, left: 0 }, starts)).toBe(200);
    expect(carouselTarget('next', { ...row, left: 200 }, starts)).toBe(400);
    // The last step lands on the end, since the row can't scroll past it.
    expect(carouselTarget('next', { ...row, left: 400 }, starts)).toBe(600);
    expect(carouselTarget('next', { ...row, left: 600 }, starts)).toBe(0);
    expect(carouselTarget('prev', { ...row, left: 0 }, starts)).toBe(600);
    expect(carouselTarget('prev', { ...row, left: 600 }, starts)).toBe(400);
    expect(carouselTarget('prev', { ...row, left: 150 }, starts)).toBe(0);
  });

  it('shows Previous and Next only while its row overflows, each scrolling the row', async () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => 900 });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 300 });
    const scrollTo = vi.fn();
    HTMLElement.prototype.scrollTo = scrollTo as never;
    await act(() => render(h(Carousel, { label: 'Characters', children: items() }), root));
    const buttons = [...root.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
    expect(buttons).toEqual(['Previous', 'Next']);
    await act(() => root.querySelectorAll('button')[0]!.click());
    expect(scrollTo).toHaveBeenCalledWith({ left: 600 });
    // A row padded at its start still steps to the second item, not to the first one's own offset.
    const offsets = [8, 208, 408];
    root.querySelectorAll('li').forEach((li, i) => Object.defineProperty(li, 'offsetLeft', { configurable: true, value: offsets[i] }));
    await act(() => root.querySelectorAll('button')[1]!.click());
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 200 });
    // With a heading, they end its line instead of sitting under the row.
    await act(() => render(h(Carousel, { label: 'Characters', head: h('h2', {}, 'Cast'), children: items() }), root));
    expect(root.querySelectorAll('button')).toHaveLength(2);
    expect(root.querySelectorAll('.carousel__head button')).toHaveLength(2);
    delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
    render(null, root);
  });
});
