// The card link (docs/site/components.md#component-reference "Click targets"): a card's title link. In a card
// whose root takes `linkedCard`, it covers the whole card so a click anywhere on it opens the entry,
// and every other control on the card is lifted above it; in any other card, such as a type list's,
// it's the name's link alone.
import type { ComponentChildren } from 'preact';
import './shared.css';

/** The class a card's root element carries. */
export const linkedCard = 'linked-card';

export default function CardLink({ href, children, onClick }: { href: string; children: ComponentChildren; onClick?: () => void }) {
  return (
    <a class="card-link" href={href} onClick={onClick}>
      {children}
    </a>
  );
}
