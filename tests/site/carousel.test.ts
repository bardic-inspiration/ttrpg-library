// The shared carousel (docs/site/components.md#component-reference "Carousel").
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import Carousel from '#site/components/shared/Carousel.tsx';

const items = () => [1, 2, 3].map((n) => h('li', { key: n }, `Item ${n}`));

describe('the carousel', () => {
  it('renders a region named by its label around one row of its items, and no controls', () => {
    expect(renderToString(h(Carousel, { label: 'Characters', children: items() }))).toBe(
      '<section class="carousel" aria-roledescription="carousel" aria-label="Characters"><ul class="carousel__track"><li>Item 1</li><li>Item 2</li><li>Item 3</li></ul></section>',
    );
  });
});
