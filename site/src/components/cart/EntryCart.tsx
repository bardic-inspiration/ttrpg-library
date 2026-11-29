// A detail page's cart control (docs/site.md#detail-page): the shared "In cart" checkbox, which
// adds the entry to the print cart or removes it. It needs JavaScript, so it renders only once
// the island hydrates; without it the page shows none.
import { useEffect, useState } from 'preact/hooks';
import { cartKey, setInCart } from '../../lib/cart.ts';
import CartToggle from './CartToggle.tsx';
import { useCart } from './useCart.ts';

export interface EntryCartProps {
  entry: { ruleset: string; type: string; id: string; name: string };
  /** Renders before hydration; for tests. */
  ready?: boolean;
}

export default function EntryCart({ entry, ready: initial = false }: EntryCartProps) {
  const [ready, setReady] = useState(initial);
  const cart = useCart();
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return <CartToggle id={`cart-${entry.type}-${entry.id}`} name={entry.name} inCart={cart.includes(cartKey(entry))} onChange={(on) => setInCart(cartKey(entry), on)} />;
}
