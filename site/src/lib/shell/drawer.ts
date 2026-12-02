// The contents drawer (docs/site.md#the-frame): below 56rem, the top bar's menu button opens the
// contents sidebar over the page, with a scrim. Escape, the scrim, and following a link close it,
// and closing it returns focus to the button. While it's open, the page behind it is inert. Without
// JavaScript the drawer never forms: the sidebar follows the page instead.

/** The breakpoint from which the sidebar is a column, not a drawer (tokens/components.css). */
export const FRAME_QUERY = '(width >= 56rem)';

export interface Drawer {
  open: () => void;
  close: (restoreFocus?: boolean) => void;
  isOpen: () => boolean;
}

/** Wires the drawer on a page that has the frame; does nothing on one without it. */
export function initDrawer(doc: Document): Drawer | undefined {
  const button = doc.querySelector<HTMLButtonElement>('.top-bar__menu');
  const drawer = doc.getElementById('contents');
  const scrim = doc.querySelector<HTMLElement>('.shell__scrim');
  const main = doc.querySelector<HTMLElement>('.shell__main');
  if (!button || !drawer || !scrim || !main) return undefined;
  doc.documentElement.dataset.drawer = '';
  button.hidden = false;

  const isOpen = () => drawer.hasAttribute('data-open');
  const open = () => {
    drawer.setAttribute('data-open', '');
    button.setAttribute('aria-expanded', 'true');
    scrim.hidden = false;
    main.inert = true;
    (drawer.querySelector<HTMLElement>('[aria-current="page"]') ?? drawer.querySelector<HTMLElement>('a'))?.focus();
  };
  const close = (restoreFocus = true) => {
    if (!isOpen()) return;
    drawer.removeAttribute('data-open');
    button.setAttribute('aria-expanded', 'false');
    scrim.hidden = true;
    main.inert = false;
    if (restoreFocus) button.focus();
  };

  button.addEventListener('click', () => (isOpen() ? close() : open()));
  scrim.addEventListener('click', () => close());
  drawer.addEventListener('click', (event) => {
    if ((event.target as Element | null)?.closest('a')) close();
  });
  doc.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      close();
    }
  });
  // Widening past the breakpoint turns the drawer back into a column, so it closes without moving focus.
  doc.defaultView?.matchMedia?.(FRAME_QUERY).addEventListener('change', (event) => {
    if (event.matches) close(false);
  });
  return { open, close, isOpen };
}
