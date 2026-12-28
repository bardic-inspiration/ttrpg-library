// Accessibility checks for lookup at the table (docs/site/search.md#search, docs/site/search.md#recent-searches,
// docs/site/search.md#rule-and-entry-previews, docs/site/rules.md#rules-pages): the search field's dropdown open,
// the Recent Searches modal open, a rule preview dialog open, and a rules page with Find in use.
import type { Page } from 'playwright';

/** Focuses the search field via `/` and types a query so its dropdown suggests. */
export async function openSearch(page: Page): Promise<string[]> {
  const field = '[data-site-search]';
  await page.waitForSelector(field);
  await page.keyboard.press('/');
  const focused = await page.evaluate((selector) => document.activeElement?.matches(selector) ?? false, field);
  if (!focused) return ['Pressing / did not focus the search field'];
  await page.keyboard.type('grap');
  const hasOption = await page
    .waitForSelector('.site-search .entry-row--option:not(.site-search__recent)', { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!hasOption) return ['The search field suggested nothing for "grap"'];
  return [];
}

/** Opens the Recent Searches modal from the dropdown's last row. */
export async function openRecent(page: Page): Promise<string[]> {
  await page.click('.site-search__recent');
  const open = await page
    .waitForSelector('#recent-searches[open]', { timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  return open ? [] : ['Recent Searches did not open #recent-searches'];
}

/** Closes the open Recent Searches modal with Escape and verifies it closed. */
export async function closeRecentProblems(page: Page): Promise<string[]> {
  await page.keyboard.press('Escape');
  const stillOpen = await page.locator('#recent-searches[open]').count();
  return stillOpen ? ['Escape did not close #recent-searches'] : [];
}

/** Opens a rule preview dialog by clicking the first rule chip or ref link on the page. */
export async function openRulePreview(page: Page): Promise<string[]> {
  const link = page.locator("a.chip--rule, a.ref-link[href*='/rules/']").first();
  if ((await link.count()) === 0) return ['No rule link found on page to open preview'];
  await link.click();
  const opened = await page
    .waitForSelector('.hover-preview[role="dialog"]', { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!opened) return ['Clicking a rule link did not open .hover-preview[role="dialog"]'];
  const focusedInside = await page.evaluate(() => {
    const dialog = document.querySelector('.hover-preview[role="dialog"]');
    return dialog !== null && (document.activeElement === dialog || dialog.contains(document.activeElement));
  });
  if (!focusedInside) return ['Opening a rule preview by click did not move focus into the dialog'];
  return [];
}

/** Closes the open rule preview dialog with Escape and verifies it closed. */
export async function closeRulePreviewProblems(page: Page): Promise<string[]> {
  await page.keyboard.press('Escape');
  const stillOpen = await page.locator('.hover-preview[role="dialog"]').count();
  return stillOpen ? ['Escape did not close .hover-preview[role="dialog"]'] : [];
}

/**
 * Uses a rules page's Find and verifies it narrows what shows: on a list page (docs/site/rules.md), the
 * list's "Find a …" field and its rows; otherwise the page's "Find in …" field and its sections.
 */
export async function useRulesFind(page: Page): Promise<string[]> {
  const pageFind = page.locator('[data-rules-find]');
  const listFind = page.locator('.preview-list__search input').first();
  const onList = (await pageFind.count()) === 0;
  if (onList && (await listFind.count()) === 0) return ['Rules page has neither a [data-rules-find] input nor a list search'];
  const items = onList ? '.preview-list__rows > li' : '[data-rules-section]';
  const total = await page.locator(items).count();
  await (onList ? listFind : pageFind).fill('grap');
  // The list re-renders its rows after the input; give it a moment to narrow.
  await page
    .waitForFunction(([selector, before]) => [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => !el.hidden).length < before, [items, total] as const, { timeout: 3000 })
    .catch(() => {});
  const visible = await page.evaluate((selector) => [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => !el.hidden).length, items);
  if (visible === 0 || visible >= total) return [`Find did not narrow ${onList ? 'rows' : 'sections'} (${visible} visible of ${total})`];
  return [];
}
