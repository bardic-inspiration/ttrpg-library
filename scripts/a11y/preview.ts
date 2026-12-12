// The preview pane in `npm run a11y` (docs/styling.md#accessibility): on a type's page, Enter on the
// first row or card opens its preview, which axe then checks open, beside the results at a desktop's
// width and as a sheet at a tablet's; Escape closes it and returns focus to the row
// (docs/site/gallery.md#gallery "The preview pane", "Keyboard").

import type { Page } from 'playwright';

/** A desktop's viewport, where the preview is a pane beside the results, and a tablet's, where it's a sheet. */
export const PREVIEW_VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 820, height: 1180 },
];

const ROW = '.type-list__results [data-key]';

/** Opens the first row's or card's preview on `page`, a loaded type's page; its problems, none when it opened with its stat block. */
export async function openPreview(page: Page): Promise<string[]> {
  const row = page.locator(ROW).first();
  if ((await row.count()) === 0) return ['the page has no focusable row or card'];
  await row.focus();
  await page.keyboard.press('Enter');
  const open = await page.waitForSelector('.preview-pane .preview-pane__fragment', { timeout: 5000 }).then(() => true, () => false);
  if (!open) return ['Enter on a row didn’t open its preview with its stat block'];
  const selected = (await row.getAttribute('aria-selected')) ?? (await row.getAttribute('aria-current'));
  return selected === 'true' ? [] : ['the previewed row isn’t marked selected'];
}

/** Closes the open preview by Escape; its problems, none when focus returned to its row. */
export async function closePreviewProblems(page: Page): Promise<string[]> {
  await page.keyboard.press('Escape');
  // The list re-renders after the key, so wait a moment for the pane to go and focus to return.
  const closed = await page.waitForSelector('.preview-pane', { state: 'detached', timeout: 2000 }).then(() => true, () => false);
  if (!closed) return ['Escape didn’t close the preview'];
  const back = await page
    .waitForFunction((selector) => document.activeElement === document.querySelector(selector), ROW, { timeout: 2000 })
    .then(() => true, () => false);
  return back ? [] : ['Escape didn’t return focus to the row'];
}
