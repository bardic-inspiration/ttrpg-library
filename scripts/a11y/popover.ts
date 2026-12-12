// A filter popover in `npm run a11y` (docs/styling.md#accessibility): on a type's page, a filter
// button opens its popover, which axe then checks open; opening it moves focus into it, and Escape
// closes it and returns focus to its button (docs/site/gallery.md#gallery "Filters").

import type { Page } from 'playwright';

/** The filter button whose popover is checked: the type's first filter after Source that opens one. */
const BUTTON = '.toolbar__filters .filter:nth-of-type(2) > .filter-button';

/** Opens a filter's popover on `page`, a loaded type's page; its problems, none when it opened with focus inside. */
export async function openPopover(page: Page): Promise<string[]> {
  const button = page.locator(BUTTON).first();
  if ((await button.count()) === 0) return ['the page has no filter button with a popover'];
  await button.click();
  const open = await page.waitForSelector('.floating--popover[role="dialog"]', { timeout: 2000 }).then(() => true, () => false);
  if (!open) return ['the filter button didn’t open its popover'];
  if ((await button.getAttribute('aria-expanded')) !== 'true') return ['the open filter button isn’t aria-expanded'];
  const inside = await page.evaluate(() => document.activeElement?.closest('.floating--popover') !== null);
  return inside ? [] : ['opening the popover didn’t move focus into it'];
}

/** Closes the open popover by Escape; its problems, none when focus returned to its button. */
export async function closePopoverProblems(page: Page): Promise<string[]> {
  await page.keyboard.press('Escape');
  const problems: string[] = [];
  if (await page.locator('.floating--popover').count()) problems.push('Escape didn’t close the popover');
  const back = await page.evaluate((selector) => document.activeElement === document.querySelector(selector), BUTTON);
  if (!back) problems.push('Escape didn’t return focus to the filter button');
  return problems;
}
