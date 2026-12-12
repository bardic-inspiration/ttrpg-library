// The contents drawer's keyboard check in `npm run a11y` (docs/styling.md#accessibility): below the
// frame's breakpoint, a closed drawer's links take no focus, opening it moves focus to its first
// link, and Escape closes it and returns focus to the menu button (docs/site/shell.md#the-frame). happy-dom
// applies no CSS visibility, so only a browser can check it.

import type { Page } from 'playwright';

/** A phone's viewport, below the frame's `56rem` breakpoint. */
export const DRAWER_VIEWPORT = { width: 390, height: 844 };

/** The drawer's problems on `page`, a loaded page of the frame at `DRAWER_VIEWPORT`; none when it passes. */
export async function drawerProblems(page: Page): Promise<string[]> {
  const problems: string[] = [];
  const inContents = () => page.evaluate(() => document.activeElement?.closest('#contents') !== null);
  const links = await page.locator('#contents a[href]').count();
  if (links === 0) return ['the contents sidebar has no links'];

  // Tab through every focusable stop the sidebar could add; none of them may be in it.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  for (let i = 0; i < links + 1; i++) {
    await page.keyboard.press('Tab');
    if (await inContents()) {
      problems.push(`Tab press ${i + 1} focused a link in the closed drawer`);
      break;
    }
  }

  const button = page.locator('.site-header__menu');
  await button.click();
  const first = await page.evaluate(() => document.activeElement === document.querySelector('#contents a[href]'));
  if (!first) problems.push('opening the drawer didn’t move focus to its first link');

  await page.keyboard.press('Escape');
  if (!(await button.evaluate((el) => el === document.activeElement))) problems.push('Escape didn’t return focus to the menu button');
  // Once it has slid out, the closed drawer is out of the tab order again.
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#contents')!).visibility === 'hidden', undefined, { timeout: 2000 }).catch(() => {
    problems.push('the drawer stayed visible after closing');
  });
  return problems;
}
