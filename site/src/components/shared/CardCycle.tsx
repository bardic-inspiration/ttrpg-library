// A cycling row of Library cards (docs/site/components.md#component-reference "CardGallery" `cycle`):
// as many whole cards as fit the row, centered, drawn from a pool. Every `interval` ms one card on
// screen, chosen at random, fades out over `fade` ms and a pool card not on screen fades in. A swipe
// across the row swaps one at once and restarts the wait; hovering or focusing it pauses, and reduced
// motion stops it. The row reserves the height of the tallest pool card at its width, so a swap
// never moves the page.
import { render } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import Card from './Card.tsx';
import { useCollection } from '#site/lib/collection/use-collection.ts';
import { collectionKey } from '#site/lib/collection/store.ts';
import { collect } from '#site/lib/collection/view.ts';
import { CYCLE_FADE, CYCLE_INTERVAL, SINGLE_CARD_WIDTH, SWIPE_DISTANCE, createDeck, pickSlot, visibleCount } from '#site/lib/shared/card-cycle.ts';
import type { EntryCardData } from '#site/lib/gallery/entry-card.ts';
import './card.css';

export interface CardCycleProps {
  /** The pool the row draws from. */
  cards: EntryCardData[];
  label: string;
  level: number;
  bookmarks: boolean;
  /** How long a card fades out, then in, in milliseconds. */
  fade?: number;
  /** The wait between one swap and the next, in milliseconds. */
  interval?: number;
  /** Where the row sits when it has room to spare; a phone's single card is always centered. */
  align?: 'left' | 'center' | 'right';
  class?: string;
}

/** The cards shown before the row has measured itself: what a reader sees without script. */
const FIRST_PAINT = 3;

type Phase = { slot: number; stage: 'out' | 'enter' } | null;

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function CardCycle({ cards, label, level, bookmarks, fade = CYCLE_FADE, interval = CYCLE_INTERVAL, align = 'center', class: extra }: CardCycleProps) {
  const collected = new Set(useCollection());
  const row = useRef<HTMLUListElement>(null);
  const [shown, setShown] = useState(() => cards.slice(0, FIRST_PAINT));
  const [phase, setPhase] = useState<Phase>(null);
  const [reserved, setReserved] = useState<number | undefined>(undefined);
  const [single, setSingle] = useState(false);
  const deck = useRef(createDeck(cards));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const swapNow = useRef<(force?: boolean) => void>(() => {});
  const busy = useRef(false);
  const paused = useRef(false);
  const live = useRef(shown);
  live.current = shown;

  const item = (card: EntryCardData, onCollect: boolean) => (
    <Card {...card} level={level} collected={collected.has(collectionKey(card.record))} onCollect={onCollect ? (on) => collect(collectionKey(card.record), card.record.name, on) : undefined} />
  );

  // The card width the stylesheet sets, and how many whole cards that fits the row.
  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const size = (token: string) => {
      const probe = document.createElement('div');
      probe.style.cssText = `position:absolute;visibility:hidden;inline-size:var(${token})`;
      el.append(probe);
      const width = probe.getBoundingClientRect().width;
      probe.remove();
      return width;
    };
    const narrow = el.clientWidth <= SINGLE_CARD_WIDTH;
    const card = size('--card-cycle-width');
    setSingle(narrow);
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const count = visibleCount(el.clientWidth, card, gap, cards.length);
    const next = [...live.current].slice(0, count);
    while (next.length < count) {
      const c = deck.current.next(next);
      if (!c) break;
      next.push(c);
    }
    if (next.length !== live.current.length) setShown(next);
    // Lay every pool card out once, hidden, at this width, and keep the tallest's height.
    const width = Math.min(narrow ? size('--card-cycle-single-width') : card, el.clientWidth);
    const hidden = document.createElement('div');
    hidden.setAttribute('aria-hidden', 'true');
    hidden.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;inline-size:${width}px`;
    document.body.append(hidden);
    render(
      <ul class="card-cycle__row">
        {cards.map((c) => (
          <li key={c.record.url}>{item(c, bookmarks)}</li>
        ))}
      </ul>,
      hidden,
    );
    const tallest = Math.max(0, ...[...hidden.querySelectorAll('li')].map((li) => li.getBoundingClientRect().height));
    render(null, hidden);
    hidden.remove();
    setReserved(Math.ceil(tallest));
  }, [cards, bookmarks, level]);

  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [measure]);

  const wait = useCallback(() => {
    clearTimeout(timer.current);
    if (reduced() || cards.length <= live.current.length) return;
    timer.current = setTimeout(() => swapNow.current(), interval);
  }, [cards, interval]);

  // One swap: a random card on screen fades out, a card not on screen replaces it and fades in.
  const swap = useCallback((force = false) => {
    if (busy.current || (paused.current && !force)) return wait();
    const current = live.current;
    const next = deck.current.next(current);
    if (current.length === 0 || !next) return;
    busy.current = true;
    const slot = pickSlot(current.length);
    setPhase({ slot, stage: 'out' });
    timer.current = setTimeout(() => {
      setShown((now) => now.map((c, i) => (i === slot ? next : c)));
      setPhase({ slot, stage: 'enter' });
      requestAnimationFrame(() => requestAnimationFrame(() => setPhase(null)));
      timer.current = setTimeout(() => {
        busy.current = false;
        wait();
      }, fade);
    }, fade);
  }, [fade, wait]);

  swapNow.current = swap;

  useEffect(() => {
    wait();
    return () => clearTimeout(timer.current);
  }, [wait, shown.length]);

  // A swipe across the row swaps one card the moment it passes the distance, and restarts the wait.
  const start = useRef<number | null>(null);
  const move = (event: PointerEvent) => {
    if (start.current === null || Math.abs(event.clientX - start.current) <= SWIPE_DISTANCE) return;
    start.current = null;
    if (busy.current || reduced()) return;
    clearTimeout(timer.current);
    swap(true);
  };

  return (
    <ul
      ref={row}
      class={['card-cycle', extra].filter(Boolean).join(' ')}
      data-align={align}
      data-single={single ? '' : undefined}
      aria-label={label}
      style={{ '--cycle-fade': `${fade}ms`, ...(reserved !== undefined && { minBlockSize: `${reserved}px` }) }}
      onPointerDown={(e) => (start.current = e.clientX)}
      onPointerMove={move}
      onPointerUp={() => (start.current = null)}
      onPointerCancel={() => (start.current = null)}
      onPointerEnter={(e) => e.pointerType === 'mouse' && (paused.current = true)}
      onPointerLeave={() => (paused.current = false)}
      onFocusIn={() => (paused.current = true)}
      onFocusOut={() => (paused.current = false)}
    >
      {shown.map((card, i) => (
        <li key={card.record.url} data-phase={phase?.slot === i ? phase.stage : undefined}>
          {item(card, bookmarks)}
        </li>
      ))}
    </ul>
  );
}
