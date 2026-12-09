// The one grid or carousel of cards (docs/site/components.md#component-reference "Card"): a type's cards view,
// the Library cards a module's parts show, and a rules page's cards. A grid fills as many columns as
// fit the card's minimum width; a carousel is one scrolling row named by `label`. Give it `cards`
// (the Library's card data) and it renders each as a Library card, its name at heading `level` and
// its bookmark kept in step with the Collection when `bookmarks` is set; give it children and they
// are its `<li>` items, so a caller can render its own cards, an embedded template stays a grid
// item, and the collection owns only the arrangement.
import type { ComponentChildren } from 'preact';
import Card from './Card.tsx';
import Carousel from './Carousel.tsx';
import { useCart } from '../cart/useCart.ts';
import { cartKey } from '../../lib/cart.ts';
import { collect } from '../../lib/collection.ts';
import type { EntryCardData } from '../../lib/entry-card.ts';
import './card.css';

export interface CardCollectionProps {
  layout?: 'grid' | 'carousel';
  /** What the cards are: a carousel's region name, and a grid's list name for assistive technology. */
  label?: string;
  /** The cards' name heading level, with `cards`. */
  level?: number;
  /** The Library's card data to show as Library cards. */
  cards?: EntryCardData[];
  /** Whether those cards have bookmarks; a static copy, as a preview fragment is, has none. */
  bookmarks?: boolean;
  class?: string;
  /** The collection's `<li>` items, instead of `cards`. */
  children?: ComponentChildren;
}

function LibraryItems({ cards, level, bookmarks }: { cards: EntryCardData[]; level: number; bookmarks: boolean }) {
  const inCart = new Set(useCart());
  return (
    <>
      {cards.map((card) => (
        <li key={card.record.url}>
          <Card
            {...card}
            level={level}
            inCart={inCart.has(cartKey(card.record))}
            onCart={bookmarks ? (on) => collect(cartKey(card.record), card.record.name, on) : undefined}
          />
        </li>
      ))}
    </>
  );
}

export default function CardCollection({ layout = 'grid', label, level = 2, cards, bookmarks = false, class: extra, children }: CardCollectionProps) {
  const items = cards ? <LibraryItems cards={cards} level={level} bookmarks={bookmarks} /> : children;
  if (layout === 'carousel') {
    return (
      <Carousel label={label ?? 'Entries'} class={extra}>
        {items}
      </Carousel>
    );
  }
  return (
    <ul class={['card-grid', extra].filter(Boolean).join(' ')} aria-label={label}>
      {items}
    </ul>
  );
}
