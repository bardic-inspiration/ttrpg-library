// The page's hash target (docs/site/detail.md#detail-page): one place that reads it and hears it change.
// A section that opens for it (Accordion) and a diagram that marks its zone (MapPage) both ask here.

/** The id the URL's hash names, decoded; empty when there's none. */
export const hashId = (): string => decodeURIComponent(location.hash.slice(1));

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
    const link = (event.target as Element | null)?.closest?.('a[href*="#"]');
    if (link instanceof HTMLAnchorElement && link.pathname === location.pathname && link.hash !== '' && link.hash === location.hash) {
      event.preventDefault();
      run();
    }
  });
}
