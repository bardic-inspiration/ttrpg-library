// No reader-facing "cart" in `npm run a11y` (docs/site.md#the-collection): the Collection is the
// cart's reader-facing name, so no page's interface says "cart". The library's own text may: an
// SRD rule lists a cart among vehicles. So a page's interface is its text outside `main` and
// inside any button, label, dialog, or status region, hidden or not (never a script's, style's, or
// template's), and every `aria-label` and placeholder.

import type { Page } from 'playwright';

const CART = /\bcarts?\b/i;

/** The texts that say "cart". */
export const cartWording = (texts: readonly string[]): string[] => texts.filter((text) => CART.test(text));

/** The interface's text on `page`: what the site says, not what an entry or rule says. */
export async function readerText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const texts: string[] = [];
    // No callbacks: tsx would name them with a helper the page doesn't have.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      const parent = node.parentElement;
      if (!text || !parent || parent.closest('script, style, template')) continue;
      if (!parent.closest('main') || parent.closest('button, label, dialog, [role="status"]')) texts.push(text);
    }
    for (const name of ['aria-label', 'placeholder']) {
      for (const el of document.querySelectorAll(`[${name}]`)) texts.push(el.getAttribute(name) ?? '');
    }
    return texts;
  });
}

/** The page's problems: each text that says "cart". */
export async function cartProblems(page: Page): Promise<string[]> {
  return cartWording(await readerText(page)).map((text) => `says "cart": ${text.slice(0, 80)}`);
}
