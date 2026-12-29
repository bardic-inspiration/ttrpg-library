// Carousel (docs/site/components.md#component-reference "Carousel"): one row of items that scrolls sideways,
// snapping item by item. Source pages opt into controls for rows wider than their track.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import ChevronLeftIcon from '#site/icons/ChevronLeft.tsx';
import ChevronRightIcon from '#site/icons/ChevronRight.tsx';
import Button from './Button.tsx';
import './shared.css';

export interface CarouselProps {
  /** What the row holds, naming the region for assistive technology. */
  label: string;
  /** Show Previous and Next when the row overflows. */
  controls?: boolean;
  class?: string;
  children: ComponentChildren;
}

// Layout offsets are rounded to pixels while scrollLeft can be fractional.
const tolerance = 1;

function step(track: HTMLElement, direction: -1 | 1) {
  const items = [...track.children] as HTMLElement[];
  const start = items[0]?.offsetLeft ?? 0;
  const end = track.scrollWidth - track.clientWidth;
  const positions = items.map((item) => item.offsetLeft - start);
  const next = direction > 0
    ? positions.find((left) => left > track.scrollLeft + tolerance) ?? end
    : positions.findLast((left) => left < track.scrollLeft - tolerance) ?? 0;
  track.scrollTo({ left: Math.min(next, end) });
}

export default function Carousel({ label, controls = false, class: extra, children }: CarouselProps) {
  const track = useRef<HTMLUListElement>(null);
  const [previous, setPrevious] = useState(false);
  const [next, setNext] = useState(false);

  useEffect(() => {
    const row = track.current;
    if (!controls || !row) return;
    const update = () => {
      setPrevious(row.scrollLeft > tolerance);
      setNext(row.scrollLeft + row.clientWidth < row.scrollWidth - tolerance);
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    if (row.firstElementChild) observer.observe(row.firstElementChild);
    row.addEventListener('scroll', update);
    update();
    return () => {
      observer.disconnect();
      row.removeEventListener('scroll', update);
    };
  }, [controls, children]);

  return (
    <section class={['carousel', extra].filter(Boolean).join(' ')} aria-roledescription="carousel" aria-label={label}>
      <ul ref={track} class="carousel__track">{children}</ul>
      {controls && (previous || next) && (
        <div class="carousel__controls">
          <Button variant="icon" label={`Previous ${label}`} disabled={!previous} onClick={() => step(track.current!, -1)}>
            <ChevronLeftIcon />
          </Button>
          <Button variant="icon" label={`Next ${label}`} disabled={!next} onClick={() => step(track.current!, 1)}>
            <ChevronRightIcon />
          </Button>
        </div>
      )}
    </section>
  );
}
