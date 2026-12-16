// A test aid for the create forms' /evaluate rounds, not an npm script: `npx tsx scripts/evaluate-create/measure-items.ts` serves the
// built site and reports the collapsed list items of Elder Nightlord's create page at 390 and 1440px: how many, the line's width as a
// share of the row, and the item height (mean, longest).
import { join } from 'node:path';
import { serveSite } from '../serve/index.ts';
import { launchChromium } from '../browser/index.ts';

const server = await serveSite(join(process.cwd(), 'site/dist'));
const browser = await launchChromium();
for (const width of [390, 1440]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(`${server.url}dnd-5e-2024/create/creature/?from=elder-nightlord`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.repeat-list__item', { state: 'attached' });
  if (width === 390) await page.click('.create-bar button:has-text("Form")').catch(() => {});
  // Sections collapsed on load hide their items; open them so every item is measured collapsed.
  await page.evaluate(() => document.querySelectorAll('details:not(.repeat-list__item details)').forEach((d) => ((d as HTMLDetailsElement).open = true)));
  // A string, so the bundler adds no helpers to the browser-side code.
  const stats = await page.evaluate(`(() => {
    const items = [...document.querySelectorAll('.repeat-list__item')];
    const rect = (el, sel) => el.querySelector(sel).getBoundingClientRect();
    const share = items.map((li) => rect(li, '.repeat-list__summary').width / li.getBoundingClientRect().width);
    const h = items.map((li) => li.getBoundingClientRect().height);
    const mean = (n) => n.reduce((a, b) => a + b, 0) / n.length;
    return { items: items.length, lineShare: +mean(share).toFixed(3), minShare: +Math.min(...share).toFixed(3), meanItemH: Math.round(mean(h)), maxItemH: Math.round(Math.max(...h)), meanLineH: Math.round(mean(items.map((li) => rect(li, '.repeat-list__line').height))) };
  })()`);
  console.log(width, JSON.stringify(stats));
  await page.close();
}
await browser.close();
await server.close();
