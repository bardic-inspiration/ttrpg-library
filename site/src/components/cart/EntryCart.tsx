// A detail page's Collection button (docs/site.md#detail-page, docs/site.md#the-collection), which a
// type list's preview pane shows too, as a secondary button: the
// primary button "Add to collection" with a plus, which reads "In collection" with a check, pressed,
// while the entry is collected. Pressing it adds the entry to the end of the Collection or removes
// it, and the toast says so. It needs JavaScript, so it renders only once the island hydrates;
// without it the page shows none.
import { useEffect, useState } from 'preact/hooks';
import { cartKey } from '#site/lib/collection/store.ts';
import { collect } from '#site/lib/collection/view.ts';
import CheckIcon from '#site/icons/Check.tsx';
import PlusIcon from '#site/icons/Plus.tsx';
import Button from '../shared/Button.tsx';
import { useCart } from './useCart.ts';
import './collection.css';

export interface EntryCartProps {
  entry: { ruleset: string; type: string; id: string; name: string };
  /** Primary on a detail page; secondary in the preview pane, beside Open page. */
  variant?: 'primary' | 'secondary';
  class?: string;
  /** Renders before hydration; for tests. */
  ready?: boolean;
}

export default function EntryCart({ entry, variant = 'primary', class: extra, ready: initial = false }: EntryCartProps) {
  const [ready, setReady] = useState(initial);
  const cart = useCart();
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  const key = cartKey(entry);
  const inCart = cart.includes(key);
  return (
    <Button variant={variant} class={extra ? `entry-cart ${extra}` : 'entry-cart'} aria-pressed={inCart} onClick={() => collect(key, entry.name, !inCart)}>
      {inCart ? <CheckIcon /> : <PlusIcon />}
      {inCart ? 'In collection' : 'Add to collection'}
    </Button>
  );
}
