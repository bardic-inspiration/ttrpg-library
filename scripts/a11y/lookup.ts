// Accessibility checks for lookup at the table (docs/site.md#search-palette,
// docs/site.md#rule-and-entry-previews, docs/site.md#rules-pages): the search palette open, a rule
// preview dialog open, and a rules page with Find in use.
import type { Page } from 'playwright';

/** Opens the search palette via `/` and types a query so results and preview render. */
export async function openPalette(page: Page): Promise<string[]> {
  await page.waitForSelector('.header-search--button, [data-landing-palette]');
  await page.keyboard.press('/');
  const open = await page
    .waitForSelector('#search-palette[open]', { timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  if (!open) return ['Pressing / did not open #search-palette'];
  await page.fill('#search-palette .palette__input', 'grap');
  const hasOption = await page
    .waitForSelector('#search-palette [role="option"]', { timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!hasOption) return ['Search palette showed no results for "grap"'];
  return [];
}

/** Closes the open search palette with Escape and verifies it closed. */
export async function closePaletteProblems(page: Page): Promise<string[]> {
  await page.keyboard.press('Escape');
  const stillOpen = await page.locator('#search-palette[open]').count();
  return stillOpen ? ['Escape did not close #search-palette'] : [];
}

/** Opens a rule preview dialog by clicking the first rule chip or ref link on the page. */
export async function openRulePreview(page: Page): Promise<string[]> {
  const link = page.locator("a.term-chip, a.ref-link[href*='/rules/']").first();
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

/** Uses the Find field on a rules page and verifies non-matching sections hide. */
export async function useRulesFind(page: Page): Promise<string[]> {
  const find = page.locator('[data-rules-find]');
  if ((await find.count()) === 0) return ['Rules page has no [data-rules-find] input'];
  await find.fill('grap');
  const counts = await page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>('[data-rules-section]')];
    const visible = all.filter((s) => !s.hidden);
    return { total: all.length, visible: visible.length };
  });
  if (counts.visible === 0 || counts.visible >= counts.total) {
    return [`Find did not narrow sections (${counts.visible} visible of ${counts.total})`];
  }
  return [];
}
