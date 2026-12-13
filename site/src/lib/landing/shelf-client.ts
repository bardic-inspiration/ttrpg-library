// The landing page's shelf in the browser (docs/site/landing.md#the-shelf): a click on a book makes
// room on its row (tipShifts), tips it onto its neighbour, pulls it out toward the middle of the
// page as the rest fades, then opens its page. The timings and distances are the shelf's tokens
// (tokens/components.css). A modified click, a click under reduced motion, and a click before the
// last one finishes are left to the link.

import { tipReach, tipShifts, type RowBook } from './shelf-motion.ts';

/** A token's value in milliseconds or pixels, or degrees for an angle. */
const read = (style: CSSStyleDeclaration, name: string): number => {
  const value = style.getPropertyValue(name).trim();
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return 0;
  return value.endsWith('ms') ? n : value.endsWith('s') && !value.endsWith('px') ? n * 1000 : n;
};

/** The books of the clicked book's row: the groups whose items share its group's top. */
function rowOf(shelf: HTMLElement, item: HTMLElement): { items: HTMLElement[]; books: RowBook[] } {
  const groups = [...shelf.children] as HTMLElement[];
  const top = item.closest<HTMLElement>('.shelves > li')!.offsetTop;
  const items: HTMLElement[] = [];
  const books: RowBook[] = [];
  groups.forEach((group, g) => {
    if (group.offsetTop !== top) return;
    for (const li of group.querySelectorAll<HTMLElement>('.shelf > li')) {
      const rect = li.getBoundingClientRect();
      items.push(li);
      books.push({ left: rect.left, width: rect.width, group: g });
    }
  });
  return { items, books };
}

export function initShelf(shelf: HTMLElement): void {
  const scope = shelf.closest<HTMLElement>('[data-shelf-scope]') ?? shelf;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timers: number[] = [];

  const reset = () => {
    timers.forEach((t) => window.clearTimeout(t));
    timers = [];
    scope.dataset.shelfPhase = 'reset';
    for (const li of shelf.querySelectorAll<HTMLElement>('.shelf > li')) li.style.removeProperty('--shift');
    for (const book of shelf.querySelectorAll<HTMLElement>('[data-tip]')) delete book.dataset.tip;
    scope.style.removeProperty('--pull-x');
    scope.style.removeProperty('--pull-y');
    requestAnimationFrame(() => requestAnimationFrame(() => delete scope.dataset.shelfPhase));
  };

  // Back to the landing page from the page it opened: the shelf as it was.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) reset();
  });

  shelf.addEventListener('click', (event) => {
    const book = (event.target as Element).closest<HTMLAnchorElement>('[data-volume]');
    if (!book || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (scope.dataset.shelfPhase) {
      event.preventDefault();
      return;
    }
    if (reduced.matches) return;
    event.preventDefault();

    const style = getComputedStyle(shelf);
    const item = book.parentElement as HTMLElement;
    const { items, books } = rowOf(shelf, item);
    const active = items.indexOf(item);
    const shifts = tipShifts(books, active, {
      reach: tipReach(book.offsetHeight, read(style, '--tip-angle')),
      spread: read(style, '--tip-spread'),
      minGap: read(style, '--tip-min-gap'),
    });
    scope.dataset.shelfPhase = 'tip';
    items.forEach((li, j) => li.style.setProperty('--shift', `${shifts[j]!.toFixed(2)}px`));
    book.dataset.tip = 'fall';
    const next = items[active + 1]?.querySelector<HTMLElement>('[data-volume]');
    if (next) next.dataset.tip = 'hit';

    const tipped = read(style, '--tip-delay') + read(style, '--tip-duration') + read(style, '--tip-rebound-duration') + read(style, '--tip-pause');
    const opened = read(style, '--pull-fade-delay') + read(style, '--pull-fade-duration');
    timers.push(
      window.setTimeout(() => {
        // Toward the middle of the landing's visible part, from the book's upright footprint; the
        // book grows about its foot's right corner, so its middle moves as it grows.
        const r = item.getBoundingClientRect();
        const m = scope.getBoundingClientRect();
        const top = Math.max(m.top, 0);
        const bottom = Math.min(m.bottom, window.innerHeight);
        const s = read(style, '--pull-scale');
        const x = m.left + m.width / 2 - (r.left + r.width / 2) + ((s - 1) * r.width) / 2;
        const y = (top + bottom) / 2 - (r.top + r.height / 2) + ((s - 1) * r.height) / 2;
        scope.style.setProperty('--pull-x', `${Math.round(x)}px`);
        scope.style.setProperty('--pull-y', `${Math.round(y)}px`);
        scope.dataset.shelfPhase = 'open';
        timers.push(window.setTimeout(() => window.location.assign(book.href), opened));
      }, tipped),
    );
  });
}
