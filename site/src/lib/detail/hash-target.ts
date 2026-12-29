// The page's hash target (docs/site/detail.md#detail-page): one place that reads it and hears it change.
// A section that opens for it (Accordion) and a diagram that marks its zone (MapPage) both ask here.

import { openAround } from '../entries/accordion.ts';

/** Mark both layouts, and reveal a selected feature even when its accordion was closed since the last visit. */
export function revealEntryTarget(root: HTMLElement, id: string): void {
  const target = id ? root.ownerDocument.getElementById(id) : null;
  for (const link of root.querySelectorAll<HTMLAnchorElement>('.page-contents a[href^="#"]')) {
    if (target && link.getAttribute('href') === `#${id}`) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
  if (!target || !root.contains(target)) return;
  openAround(target);
  target.scrollIntoView();
}

/** The id the URL's hash names, decoded; empty when there's none. */
export function hashId(hash = location.hash): string {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return '';
  }
}

/**
 * Calls `handler` with the hash's id on load and on every new hash. With `again`, a click on a link
 * to the hash already showing calls it too, since that fires no hashchange.
 */
export function onHashTarget(handler: (id: string) => void, { again = false }: { again?: boolean } = {}): void {
  const run = () => handler(hashId());
  run();
  addEventListener('hashchange', run);
  if (!again) return;
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = (event.target as Element | null)?.closest?.('a[href*="#"]');
    if (link instanceof HTMLAnchorElement && !link.target && link.origin === location.origin && link.search === location.search && link.pathname === location.pathname && link.hash !== '' && link.hash === location.hash) {
      // Reveal a closed section before the browser follows the link. A skip link also needs the native focus change.
      run();
    }
  });
}
