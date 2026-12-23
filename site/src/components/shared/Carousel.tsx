// Carousel (docs/site/components.md#component-reference "Carousel"): one row of items that scrolls sideways,
// snapping item by item, swiped on touch, with no scrollbar and no buttons.
// The caller's children are the row's `<li>` items.
import type { ComponentChildren } from 'preact';
import './shared.css';

export interface CarouselProps {
  /** What the row holds, naming the region for assistive technology. */
  label: string;
  class?: string;
  children: ComponentChildren;
}

export default function Carousel({ label, class: extra, children }: CarouselProps) {
  return (
    <section class={['carousel', extra].filter(Boolean).join(' ')} aria-roledescription="carousel" aria-label={label}>
      <ul class="carousel__track">{children}</ul>
    </section>
  );
}
