// The breadcrumb's list, rebuilt in the page (docs/site/shell.md#breadcrumbs): the markup of one item in
// Breadcrumb.astro, built from a resolved trail. A detail page's set navigation rewrites its middle
// item once the reader's set is known.
import type { ResolvedCrumb } from '#site/lib/detail/set.ts';

/** Syncs the static `<nav class="breadcrumb">` list to a resolved trail. */
export function syncBreadcrumb(crumbs: ResolvedCrumb[]): void {
  const list = document.querySelector<HTMLOListElement>('.detail-nav .breadcrumb__list');
  if (!list) return;
  // Keep the decorative icon rendered by Astro on the link back to the active set.
  const back = list.querySelector('.breadcrumb__back');
  list.replaceChildren(
    ...crumbs.map((crumb, i) => {
      const li = document.createElement('li');
      li.className = 'breadcrumb__item';
      if (crumb.href !== undefined) {
        const a = document.createElement('a');
        a.href = crumb.href;
        a.textContent = crumb.label;
        if (back && i === crumbs.length - 2) a.prepend(back);
        li.appendChild(a);
      } else {
        const span = document.createElement('span');
        span.setAttribute('aria-current', 'page');
        span.textContent = crumb.label;
        li.appendChild(span);
      }
      if (i < crumbs.length - 1) {
        const sep = document.createElement('span');
        sep.className = 'breadcrumb__separator';
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '/';
        li.appendChild(sep);
      }
      return li;
    }),
  );
}
