/**
 * Builds an internal link under Astro's `base` (docs/architecture.md#technology). Every internal
 * link goes through this, so the site works under any base, such as the next build's /next/.
 */
export function url(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
  return base + path.replace(/^\//, '');
}
