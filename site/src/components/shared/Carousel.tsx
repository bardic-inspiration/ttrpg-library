// Carousel (docs/site/components.md#component-reference "Carousel"): one row of items that scrolls sideways,
// snapping item by item, swiped on touch. While the row overflows, Previous and Next step it one item
// and wrap around at either end. Without script, or while everything fits, it is the row alone.
// The caller's children are the row's `<li>` items.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import ChevronLeftIcon from '../../icons/ChevronLeft.tsx';
import ChevronRightIcon from '../../icons/ChevronRight.tsx';
import Button from './Button.tsx';
import './shared.css';

export interface CarouselProps {
  /** What the row holds, naming the region for assistive technology. */
  label: string;
  class?: string;
  children: ComponentChildren;
}

/** Where a step from `left` leaves the row: one item on, or back to the start past the end (and to the end before the start). */
export function carouselTarget(
  direction: 'prev' | 'next',
  row: { left: number; width: number; scrollWidth: number },
  starts: number[],
): number {
  const end = row.scrollWidth - row.width;
  const slack = 1;
  if (direction === 'next') {
    if (row.left >= end - slack) return 0;
    return Math.min(starts.find((start) => start > row.left + slack) ?? end, end);
  }
  if (row.left <= slack) return end;
  return [...starts].reverse().find((start) => start < row.left - slack) ?? 0;
}

export default function Carousel({ label, class: extra, children }: CarouselProps) {
  const track = useRef<HTMLUListElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const measure = () => setOverflows(row.scrollWidth > row.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  const step = (direction: 'prev' | 'next') => {
    const row = track.current;
    if (!row) return;
    const starts = [...row.children].map((item) => (item as HTMLElement).offsetLeft);
    row.scrollTo({ left: carouselTarget(direction, { left: row.scrollLeft, width: row.clientWidth, scrollWidth: row.scrollWidth }, starts) });
  };

  return (
    <section class={['carousel', extra].filter(Boolean).join(' ')} aria-roledescription="carousel" aria-label={label}>
      <ul class="carousel__track" ref={track}>
        {children}
      </ul>
      {overflows && (
        <div class="carousel__controls">
          <Button variant="icon" label="Previous" onClick={() => step('prev')}>
            <ChevronLeftIcon />
          </Button>
          <Button variant="icon" label="Next" onClick={() => step('next')}>
            <ChevronRightIcon />
          </Button>
        </div>
      )}
    </section>
  );
}
