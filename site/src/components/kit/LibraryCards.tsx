// The Library's cards for the entries a module's kit part shows (docs/site.md#kit-parts), in a card
// grid, or in a carousel's row when `row` names it, each bookmark kept in step with the Collection
// when the page runs it as an island.
import Card from '../gallery/Card.tsx';
import Carousel from '../shared/Carousel.tsx';
import { useCart } from '../cart/useCart.ts';
import { cartKey } from '../../lib/cart.ts';
import { collect } from '../../lib/collection.ts';
import type { EntryCardData } from '../../lib/entry-card.ts';

export interface LibraryCardsProps {
  cards: EntryCardData[];
  /** Each card's name heading level. */
  level: number;
  /** Whether the cards have bookmarks; a static copy, as a preview fragment is, has none. */
  bookmarks?: boolean;
  /** What the cards are, to show them in one carousel row named by it instead of a grid. */
  row?: string;
}

export default function LibraryCards({ cards, level, bookmarks = false, row }: LibraryCardsProps) {
  const inCart = new Set(useCart());
  const items = cards.map((card) => (
    <li key={card.record.url}>
      <Card
        {...card}
        level={level}
        inCart={inCart.has(cartKey(card.record))}
        onCart={bookmarks ? (on) => collect(cartKey(card.record), card.record.name, on) : undefined}
      />
    </li>
  ));
  return row !== undefined ? (
    <Carousel label={row} class="kit-library-cards">
      {items}
    </Carousel>
  ) : (
    <ul class="card-grid kit-library-cards">{items}</ul>
  );
}
