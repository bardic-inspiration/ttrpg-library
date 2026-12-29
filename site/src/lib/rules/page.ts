// Rules page interactivity (docs/site/rules.md#rules-pages): Find filtering over sections and contents,
// Copy link on section headings, arriving-at-section gilt flash, and current-section tracking.

import { fold } from '#lib/text.ts';
import { initCopyLinks } from '../shared/copy-link.ts';

/** The selector of a Contents rail's list, whose links `markCurrentSection` marks. */
export const CONTENTS_RAIL = '.page-contents--rail';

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

/** Filter the extension links independently from the chapter's Find field. */
export function initExtensionSearch(list: HTMLElement): void {
  const input = list.querySelector('input')!;
  const items = [...list.querySelectorAll<HTMLElement>('li[data-search]')];
  const empty = list.querySelector<HTMLElement>('[data-empty]')!;
  const status = empty.querySelector('[role="status"]')!;
  const filter = () => {
    const query = fold(input.value.trim());
    for (const item of items) item.hidden = query !== '' && !(item.dataset.search ?? '').includes(query);
    empty.hidden = items.some((item) => !item.hidden);
    status.textContent = empty.hidden ? '' : `No extensions match “${input.value.trim()}”.`;
  };
  input.addEventListener('input', filter);
  empty.querySelector('button')!.addEventListener('click', () => {
    input.value = '';
    filter();
    input.focus();
  });
}

/** Marks the contents link for `id` as current (`aria-current="location"`), clearing any previous one. */
export function markCurrentSection(root: ParentNode, id: string): void {
  for (const link of root.querySelectorAll<HTMLAnchorElement>(`${CONTENTS_RAIL} a[href^="#"]`)) {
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

  initCopyLinks(root);
  root.addEventListener('click', (event) => {
    const tocLink = (event.target instanceof Element ? event.target : null)?.closest<HTMLAnchorElement>(`${CONTENTS_RAIL} a[href^="#"]`);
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
