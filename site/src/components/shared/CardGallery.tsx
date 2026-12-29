// The one grid or carousel of cards (docs/site/components.md#component-reference "Card"): a type's cards view,
// the Library cards a module's parts show, and a rules page's cards. A grid fills as many columns as
// fit the card's minimum width; a carousel is one scrolling row named by `label`. Give it `cards`
// (the Library's card data) and it renders each as a Library card, its name at heading `level` and
// its bookmark kept in step with the Collection when `bookmarks` is set; give it children and they
// are its `<li>` items, so a caller can render its own cards, an embedded template stays a grid
// item, and the gallery owns only the arrangement.
import type { ComponentChildren } from 'preact';
import Card from './Card.tsx';
import EntryRow, { RowList } from './EntryRow.tsx';
import CardCycle from './CardCycle.tsx';
import Carousel from './Carousel.tsx';
import { phraseBook } from '#site/lib/data/phrases.ts';
import { useCollection } from '#site/lib/collection/use-collection.ts';
import { collectionKey } from '#site/lib/collection/store.ts';
import { collect } from '#site/lib/collection/view.ts';
import type { EntryCardData } from '#site/lib/gallery/entry-card.ts';
import './card.css';

/** Repeated cards can have their own title ids and linked reference lines (rendered inline Markdown). */
type GalleryItem = EntryCardData & { nameId?: string; referenceLines?: string[] };

export interface CardGalleryProps {
  layout?: 'grid' | 'carousel';
  /** What the cards are: a carousel's region name, and a grid's list name for assistive technology. */
  label?: string;
  /** A carousel of samples can opt into Previous and Next. */
  controls?: boolean;
  /** The cards' name heading level, with `cards`. */
  level?: number;
  /** The Library's card data to show as Library cards. */
  cards?: GalleryItem[];
  /** Whether those cards have bookmarks; a static copy, as a preview fragment is, has none. */
  bookmarks?: boolean;
  /** With `cycle`, where the row sits: `left` (the default is `center`) or `right`; a phone's single card is always centered. */
  align?: 'left' | 'center' | 'right';
  /** Cycle the cards: one centered row of as many whole cards as fit, with `cards` as the pool they swap from (`layout` doesn't apply). */
  cycle?: boolean;
  /** With `cycle`, how long a card fades out, then in, in milliseconds. */
  fade?: number;
  /** With `cycle`, the wait between swaps, in milliseconds. */
  interval?: number;
  /** A grid of narrower cards, so a short set (a character's species, background, and subclass) fits one row of a sheet. */
  narrow?: boolean;
  class?: string;
  /** The gallery's `<li>` items, instead of `cards`. */
  children?: ComponentChildren;
}

function LibraryItems({ cards, level, bookmarks }: { cards: GalleryItem[]; level: number; bookmarks: boolean }) {
  const collected = new Set(useCollection());
  return (
    <>
      {cards.map(({ referenceLines, ...card }) => (
        <li key={card.record.url} class={referenceLines?.length ? 'card-with-refs' : undefined}>
          {referenceLines && referenceLines.length > 0 && (
            <RowList variant="ref">
              {referenceLines.map((html, index) => <EntryRow key={index} variant="ref" html={html} />)}
            </RowList>
          )}
          <Card
            {...card}
            book={phraseBook(card.record.ruleset)}
            level={level}
            collected={collected.has(collectionKey(card.record))}
            onCollect={bookmarks ? (on) => collect(collectionKey(card.record), card.record.name, on) : undefined}
          />
        </li>
      ))}
    </>
  );
}

export default function CardGallery({ layout = 'grid', label, controls, level = 2, cards, bookmarks = false, cycle = false, align, fade, interval, narrow = false, class: extra, children }: CardGalleryProps) {
  if (cycle && cards) return <CardCycle cards={cards} label={label ?? 'Entries'} level={level} bookmarks={bookmarks} fade={fade} interval={interval} align={align} class={extra} />;
  const items = cards ? <LibraryItems cards={cards} level={level} bookmarks={bookmarks} /> : children;
  if (layout === 'carousel') {
    return (
      <Carousel label={label ?? 'Entries'} class={extra} controls={controls}>
        {items}
      </Carousel>
    );
  }
  return (
    <ul class={['card-grid', narrow && 'card-grid--narrow', extra].filter(Boolean).join(' ')} aria-label={label}>
      {items}
    </ul>
  );
}
