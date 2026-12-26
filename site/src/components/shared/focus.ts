// Where focus goes when something is added or removed, so the keyboard never drops to the top of the page
// (docs/site/create.md#page-forms). Both are called before the change that redraws the page.

const BOX = 'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not(:disabled), textarea, select, [contenteditable="true"], [role="spinbutton"]';
const CONTROL = `${BOX}, button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])`;

/** After the redraw and the effects that follow it, such as a panel taking focus as it opens; nothing once the page is gone. */
const later = (run: () => void) => setTimeout(() => typeof document !== 'undefined' && run(), 50);

const controlIn = (el: Element | undefined): HTMLElement | null =>
  !el ? null : el.matches(CONTROL) ? (el as HTMLElement) : el.querySelector<HTMLElement>(CONTROL);

/** The part of a page form an add stands in. */
const PART = '.page-form__sheet, .page-margin__panel';

/**
 * Puts the cursor in the first box of what's about to be added: the card's that opens for it, else the first new one. Its words are
 * selected, so typing replaces a placeholder name. Given the `add` that was pressed, only its card and its part of the form are
 * looked in: a control the edit enables elsewhere, such as Undo, isn't what it added.
 */
export function focusAdded(add?: Element | null): void {
  const before = new Set(document.querySelectorAll(CONTROL));
  const part = add?.closest(PART);
  let tries = 10;
  const look = () => {
    const fresh = [...document.querySelectorAll<HTMLElement>(CONTROL)].filter((el) => !before.has(el) && (!part || part.contains(el) || el.closest('[data-card-body]')));
    const inCard = fresh.filter((el) => el.closest('[data-card-body]'));
    // With no card open, focus already on something new is in what was added, or back where its card closed: a box that draws late
    // elsewhere isn't it.
    const active = document.activeElement;
    if (inCard.length === 0 && active?.matches(CONTROL) && !before.has(active)) return;
    const found = inCard.length ? inCard : fresh;
    const target = found.find((el) => el.matches(BOX)) ?? (tries === 0 ? found[0] : undefined);
    if (!target) {
      // A rules-text box is drawn a moment after its card.
      if (tries-- > 0) later(look);
      return;
    }
    target.focus();
    if ((target instanceof HTMLInputElement && target.type === 'text') || target instanceof HTMLTextAreaElement) target.select();
  };
  later(look);
}

/**
 * Keeps focus near `item`, which is about to be removed: on what takes its place, else the one before it, else the add or whatever
 * else its list holds, and failing those the same around the list.
 */
export function keepFocus(item: Element | null | undefined): void {
  const chain: { parent: Element; index: number; tag: string; kind: string }[] = [];
  for (let el = item; el?.parentElement; el = el.parentElement) {
    chain.push({ parent: el.parentElement, index: [...el.parentElement.children].indexOf(el), tag: el.tagName, kind: el.classList[0] ?? '' });
  }
  const land = (): HTMLElement | undefined => {
    for (const { parent, index, tag, kind } of chain) {
      if (!parent.isConnected) continue;
      const kids = [...parent.children];
      const same = (el: Element | undefined) => (el && el.tagName === tag && (el.classList[0] ?? '') === kind ? el : undefined);
      // A value left out has no neighbour of its own: its add stands in its place.
      const alone = kind.startsWith('page-optional');
      const order = [same(kids[index]), alone ? kids[index] : same(kids[index - 1]), ...kids.slice(index), ...kids.slice(0, index).reverse()];
      for (const el of order) {
        const target = controlIn(el);
        if (!target) continue;
        target.focus();
        return target;
      }
    }
    return undefined;
  };
  later(() => {
    let target = land();
    // What it landed on may be about to go too, such as a chip that follows a value a beat later. A press in
    // the meantime puts focus where the reader wants it.
    let tries = 10;
    const pressed = () => (tries = 0);
    document.addEventListener('pointerdown', pressed, { capture: true, once: true });
    const hold = () => {
      if (tries > 0 && target && !target.isConnected && document.activeElement === document.body) target = land();
      if (tries-- > 0) later(hold);
      else document.removeEventListener('pointerdown', pressed, { capture: true });
    };
    later(hold);
  });
}

/** The item a × or a Remove beside it takes out: its row, a table's whole row. */
export const itemOf = (button: Element): Element | null => button.closest('tr') ?? button.parentElement;
