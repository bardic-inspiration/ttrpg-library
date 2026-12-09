// Rules page interactivity (docs/site.md#rules-pages): Find filtering over sections and contents,
// Copy link on section headings, arriving-at-section gilt flash, and current-section tracking.

import { fold } from './gallery/view.ts';
import { showToast } from './toast.ts';

/** Pages with more than this many top-level sections show the Find field above their contents. */
export const RULES_FIND_THRESHOLD = 12;

/** Filters top-level rules sections, table rows, and contents items whose titles don't contain `query` (accent- and case-insensitive). */
export function filterRulesSections(root: ParentNode, query: string): void {
  const q = fold(query.trim());
  for (const item of root.querySelectorAll<HTMLElement>('[data-rules-toc-item]')) {
    const title = item.getAttribute('data-rules-title') ?? item.textContent ?? '';
    item.hidden = q !== '' && !fold(title).includes(q);
  }
  for (const section of root.querySelectorAll<HTMLElement>('[data-rules-section], [data-rules-row]')) {
    const title = section.getAttribute('data-rules-title') ?? '';
    section.hidden = q !== '' && !fold(title).includes(q);
  }
}

/** Copies a rules section's URL and confirms in the toast ("Link to Grappled copied"). */
export async function copySectionLink(
  id: string,
  title: string,
  originAndPath: string = typeof location === 'undefined' ? '' : `${location.origin}${location.pathname}`,
  clipboard: { writeText(text: string): Promise<void> } | undefined = typeof navigator === 'undefined' ? undefined : navigator.clipboard,
  toast: (message: string) => void = showToast,
): Promise<boolean> {
  if (!clipboard?.writeText) {
    toast("Copying isn't allowed here");
    return false;
  }
  try {
    await clipboard.writeText(`${originAndPath}#${id}`);
    toast(`Link to ${title} copied`);
    return true;
  } catch {
    toast("Copying isn't allowed here");
    return false;
  }
}

/** Marks the contents link for `id` as current (`aria-current="location"`), clearing any previous one. */
export function markCurrentSection(root: ParentNode, id: string): void {
  for (const link of root.querySelectorAll<HTMLAnchorElement>('.rules-toc__list a[href^="#"]')) {
    if (link.getAttribute('href') === `#${id}`) {
      link.setAttribute('aria-current', 'location');
    } else {
      link.removeAttribute('aria-current');
    }
  }
}

/** Wires Find, Copy link, hash-arrival gilt flash, and current-section highlighting on a rules page. */
export function initRulesPage(root: HTMLElement): void {
  const find = root.querySelector<HTMLInputElement>('[data-rules-find]');
  if (find) {
    find.addEventListener('input', () => filterRulesSections(root, find.value));
  }

  root.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const copyBtn = target?.closest<HTMLButtonElement>('[data-copy-id]');
    if (copyBtn) {
      const id = copyBtn.getAttribute('data-copy-id') ?? '';
      const title = copyBtn.getAttribute('data-copy-title') ?? '';
      if (id && title) void copySectionLink(id, title);
      return;
    }
    const tocLink = target?.closest<HTMLAnchorElement>('.rules-toc__list a[href^="#"]');
    if (tocLink) {
      const id = tocLink.getAttribute('href')?.slice(1) ?? '';
      if (id) arriveAt(id);
    }
  });

  const arriveAt = (id: string) => {
    const section = document.getElementById(id);
    if (!section || !root.contains(section)) return;
    markCurrentSection(root, id);
    section.removeAttribute('data-flash');
    // Force reflow so re-arriving at the same section replays the gilt flash.
    void section.offsetWidth;
    section.setAttribute('data-flash', 'true');
    const clear = () => section.removeAttribute('data-flash');
    section.addEventListener('animationend', clear, { once: true });
  };

  if (typeof location !== 'undefined' && location.hash) {
    arriveAt(location.hash.slice(1));
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', () => {
      if (location.hash) arriveAt(location.hash.slice(1));
    });
  }

  // Track the visible section in the contents list while scrolling.
  if (typeof IntersectionObserver !== 'undefined') {
    const sections = [...root.querySelectorAll<HTMLElement>('[data-rules-section][id]')];
    if (sections.length > 0) {
      const observer = new IntersectionObserver(
        (entries) => {
          const visible = entries.find((e) => e.isIntersecting);
          if (visible?.target.id) markCurrentSection(root, visible.target.id);
        },
        { rootMargin: '-15% 0px -75% 0px' },
      );
      for (const s of sections) observer.observe(s);
    }
  }
}
