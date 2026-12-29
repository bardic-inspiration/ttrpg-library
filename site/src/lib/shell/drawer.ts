// The contents drawer (docs/site/shell.md#contents-sidebar): below the frame's breakpoint, the top bar's
// menu button opens the contents sidebar over the page, with a scrim. Escape, the scrim, and
// following a link close it, and focus returns to the button. While it's open, the main column is
// inert. Without JavaScript the button stays hidden and the sidebar follows the page.

import { OPEN_AUTH_DIALOG_EVENT } from '#site/lib/auth/dialog-event.ts';

export interface DrawerParts {
  /** The frame; `data-drawer` on it turns the sidebar into a drawer. */
  shell: HTMLElement;
  button: HTMLButtonElement;
  contents: HTMLElement;
  scrim: HTMLElement;
  /** The main column, inert while the drawer is open. */
  main: HTMLElement;
}

/** Wires the drawer up, returning a function that undoes it. */
export function initDrawer({ shell, button, contents, scrim, main }: DrawerParts): () => void {
  const skipLink = shell.ownerDocument.querySelector<HTMLElement>('.skip-link');
  const isOpen = () => contents.hasAttribute('data-open');
  // From the breakpoint up the button is hidden and the sidebar is a column, so a drawer left
  // open by widening the window closes without sliding.
  const shown = () => button.getClientRects().length > 0;
  const set = (open: boolean, refocus: boolean, animate = true) => {
    const wasOpen = isOpen();
    contents.toggleAttribute('data-closing', !open && wasOpen && animate && shown());
    contents.toggleAttribute('data-open', open);
    scrim.hidden = !open;
    main.inert = open;
    if (skipLink) skipLink.inert = open;
    button.setAttribute('aria-expanded', String(open));
    if (open) contents.querySelector<HTMLElement>('a[href], button')?.focus();
    else if (refocus) button.focus();
  };

  // Move only the sidebar. scrollIntoView would also move the article away from its hash.
  const revealCurrent = () => {
    const active = contents.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    if (!active) return;
    const box = contents.getBoundingClientRect();
    if (active.bottom > box.bottom) contents.scrollTop += Math.ceil(active.bottom - box.bottom);
    else if (active.top < box.top) contents.scrollTop += Math.floor(active.top - box.top);
  };
  const onButton = () => set(!isOpen(), true);
  const onScrim = () => set(false, true);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      set(false, true);
    }
  };
  const onLink = (event: MouseEvent) => {
    if (!isOpen() || !(event.target instanceof Element)) return;
    if (event.target.closest('.contents__close')) set(false, true);
    else if (event.target.closest('a[href]')) set(false, false);
  };
  const onAuthDialog = () => {
    if (isOpen()) set(false, false);
  };
  let narrow = false;
  const onResize = () => {
    const wasNarrow = narrow;
    narrow = shown();
    if (narrow && !wasNarrow && contents.contains(document.activeElement)) button.focus({ preventScroll: true });
    if (!narrow) {
      if (wasNarrow) revealCurrent();
      if (isOpen()) set(false, false, false);
      else contents.removeAttribute('data-closing');
    }
  };
  // Only the drawer's own slide ends the closing state; a link's transition inside it bubbles here too.
  const onTransitionEnd = (event: Event) => {
    if (event.target !== contents) return;
    if (!isOpen()) contents.removeAttribute('data-closing');
  };

  shell.setAttribute('data-drawer', '');
  button.hidden = false;
  button.setAttribute('aria-expanded', 'false');
  narrow = shown();
  if (!narrow) revealCurrent();
  button.addEventListener('click', onButton);
  scrim.addEventListener('click', onScrim);
  document.addEventListener('keydown', onKey);
  contents.addEventListener('click', onLink);
  contents.addEventListener('transitionend', onTransitionEnd);
  window.addEventListener('resize', onResize);
  window.addEventListener(OPEN_AUTH_DIALOG_EVENT, onAuthDialog);
  return () => {
    set(false, false, false);
    contents.removeAttribute('data-closing');
    shell.removeAttribute('data-drawer');
    button.hidden = true;
    button.removeEventListener('click', onButton);
    scrim.removeEventListener('click', onScrim);
    document.removeEventListener('keydown', onKey);
    contents.removeEventListener('click', onLink);
    contents.removeEventListener('transitionend', onTransitionEnd);
    window.removeEventListener('resize', onResize);
    window.removeEventListener(OPEN_AUTH_DIALOG_EVENT, onAuthDialog);
  };
}
