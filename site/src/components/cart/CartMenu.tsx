// The cart menu (docs/site.md#gallery "Cart and set actions"): a cart icon with the cart's count,
// a menu button named "Cart, 3 entries". Its menu lists the cart's entries in the order they were
// added, each by name and type, with a Remove control, then Clear and Close. A removed entry stays
// listed, marked removed, until the menu closes; then the cart's contents refresh, and every
// "In cart" checkbox and the count follow. Escape, Close, and moving focus out of it close it.
import { useEffect, useState } from 'preact/hooks';
import { writeCart } from '../../lib/cart.ts';
import { keyEntry } from '../../lib/gallery/selection.ts';
import CartIcon from '../../icons/Cart.tsx';
import Button, { PopoverButton } from '../shared/Button.tsx';
import './cart.css';

/** What the menu shows of an entry: its name and its type's label, once known. */
export interface CartEntry {
  key: string;
  name: string;
  type: string;
}

export interface CartMenuProps {
  /** The cart's keys, in the order they were added. */
  cart: string[];
  /** Names and type labels for the cart's keys; loads them when the menu opens, if needed. */
  describe: (keys: string[]) => Promise<CartEntry[]>;
  /** The panel's id, unique on the page. */
  id?: string;
  /** Starts open, with these entries described; for tests and the style guide. */
  open?: boolean;
  entries?: CartEntry[];
}

const entriesText = (n: number) => (n === 1 ? '1 entry' : `${n} entries`);

export default function CartMenu({ cart, describe, id = 'cart-menu', open: initial = false, entries: given = [] }: CartMenuProps) {
  const [open, setOpen] = useState(initial);
  // The cart as the menu opened on it, and what's been removed since.
  const [listed, setListed] = useState<string[]>(initial ? cart : []);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [entries, setEntries] = useState<Map<string, CartEntry>>(() => new Map(given.map((e) => [e.key, e])));
  const [failed, setFailed] = useState(false);
  const shown = open ? listed : cart;

  useEffect(() => {
    if (!open || listed.length === 0) return;
    let live = true;
    describe(listed)
      .then((found) => live && setEntries(new Map(found.map((e) => [e.key, e]))))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, listed]);

  const show = () => {
    setListed(cart);
    setRemoved(new Set());
    setFailed(false);
    setOpen(true);
  };
  // Closing applies the removals, so the cart, the count, and every "In cart" checkbox follow.
  const hide = () => {
    setOpen(false);
    if (removed.size > 0) writeCart(cart.filter((key) => !removed.has(key)));
    setRemoved(new Set());
  };
  const remove = (keys: string[]) => setRemoved((current) => new Set([...current, ...keys]));

  return (
    <PopoverButton
      id={id}
      class="cart-menu"
      panelClass="cart-menu__panel"
      label={`Cart, ${entriesText(cart.length)}`}
      panelLabel="Cart"
      open={open}
      onOpen={show}
      onClose={hide}
      panel={(close) => (
        <>
          {shown.length === 0 ? (
            <p class="cart-menu__empty">The cart is empty.</p>
          ) : (
            <ul class="cart-menu__list">
              {shown.map((key) => {
                const entry = entries.get(key);
                const gone = removed.has(key);
                const name = entry?.name ?? (failed ? (keyEntry(key)[0]?.id ?? key) : '…');
                return (
                  <li key={key} class="cart-menu__entry" data-removed={gone || undefined}>
                    <span class="cart-menu__name">
                      {name}
                      {entry && <span class="cart-menu__type"> {entry.type}</span>}
                    </span>
                    <Button
                      class="cart-menu__remove"
                      aria-disabled={gone || undefined}
                      aria-label={gone ? `${name} removed` : `Remove ${name}`}
                      onClick={() => !gone && remove([key])}
                    >
                      {gone ? 'Removed' : 'Remove'}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          <div class="cart-menu__actions">
            {shown.length > 0 && <Button onClick={() => remove(shown)}>Clear</Button>}
            <Button onClick={() => close(true)}>Close</Button>
          </div>
        </>
      )}
    >
      <CartIcon />
      <span class="cart-menu__count" aria-hidden="true">
        {cart.length}
      </span>
    </PopoverButton>
  );
}
