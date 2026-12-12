// The Collection's drawer in `npm run a11y` (docs/styling.md#accessibility): on a type's page, a
// card's bookmark collects its entry and the Collection button opens the drawer, which axe then
// checks open, at a phone's width and a desktop's; Escape closes it and returns focus to the
// Collection button (docs/site/collection.md#the-collection).

import type { Page } from 'playwright';

/** A phone's viewport and a desktop's, at which the open drawer is checked. */
export const COLLECTION_VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
];

/** Collects the first card on `page`, a loaded type's page, and opens the drawer; its problems, none when it opened. */
export async function openCollection(page: Page): Promise<string[]> {
  const bookmark = page.locator('.bookmark').first();
  if ((await bookmark.count()) === 0) return ['the page has no bookmark'];
  await bookmark.click();
  if ((await bookmark.getAttribute('aria-pressed')) !== 'true') return ['the bookmark didn’t collect its entry'];
  await page.locator('.collection-button > button').click();
  const open = await page.waitForSelector('dialog.collection[open]', { timeout: 2000 }).then(() => true, () => false);
  if (!open) return ['the Collection button didn’t open the drawer'];
  // Wait for the entry's name to replace its placeholder.
  await page.waitForFunction(() => document.querySelector('dialog.collection .entry-row__name')?.textContent !== '…', undefined, { timeout: 5000 }).catch(() => {});
  const inside = await page.evaluate(() => document.activeElement?.closest('dialog.collection') !== null);
  return inside ? [] : ['opening the drawer didn’t move focus into it'];
}

/** Closes the open drawer by Escape; its problems, none when focus returned to the Collection button. */
export async function closeCollectionProblems(page: Page): Promise<string[]> {
  await page.keyboard.press('Escape');
  const problems: string[] = [];
  if (await page.locator('dialog.collection[open]').count()) problems.push('Escape didn’t close the drawer');
  const back = await page.evaluate(() => document.activeElement === document.querySelector('.collection-button > button'));
  if (!back) problems.push('Escape didn’t return focus to the Collection button');
  return problems;
}
