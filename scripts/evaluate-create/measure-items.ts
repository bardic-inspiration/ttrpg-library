// A test aid for the create forms' /evaluate rounds, not an npm script: `npx tsx scripts/evaluate-create/measure-items.ts` serves the
// built site (`npm run build` first) and, at 390 and 1440px, reports for each create case (every type with a form, blank and from
// one set-1 entry; cases.ts):
// - on a classic form (the creature), its collapsed list items: how many, the line's width as a share of the row, and the item
//   height (mean, longest), with Elder Nightlord's as before;
// - on a page form, the lines its sheet prints: how many, each line's width as a share of the sheet's column, and its height
//   (mean, smallest, largest), the smallest being the line's tap target.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveSite } from '../serve/index.ts';
import { launchChromium } from '../browser/index.ts';
import { SHEET_LINE, caseName, caseUrl, createCases, formTypes, spread, type CreateCase } from './cases.ts';

const ROOT = process.cwd();
const set = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/create/set-1.json'), 'utf8')) as { ids: Record<string, string[]> };
const registry = JSON.parse(readFileSync(join(ROOT, 'config/types.json'), 'utf8'));
const cases: CreateCase[] = createCases(formTypes(registry), set, [{ type: 'creature', id: 'elder-nightlord' }]);

const server = await serveSite(join(ROOT, 'site/dist'));
const browser = await launchChromium();
for (const width of [390, 1440]) {
  for (const c of cases) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(caseUrl(server.url, c), { waitUntil: 'networkidle' });
    await page.waitForSelector('.create-header', { timeout: 15000 });
    if ((await page.locator('.page-form').count()) > 0) {
      await page.waitForSelector(SHEET_LINE, { timeout: 5000 }).catch(() => {});
      // A string, so the bundler adds no helpers to the browser-side code.
      const rows = (await page.evaluate(`(() => {
        const sheet = document.querySelector('.page-form__sheet');
        const style = getComputedStyle(sheet);
        const column = sheet.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        return [...document.querySelectorAll(${JSON.stringify(SHEET_LINE)})].map((el) => {
          const r = el.getBoundingClientRect();
          return { share: r.width / column, height: r.height };
        }).filter((r) => r.height > 0);
      })()`)) as { share: number; height: number }[];
      console.log(width, caseName(c), JSON.stringify({ lines: rows.length, share: spread(rows.map((r) => r.share), 3), height: spread(rows.map((r) => r.height)) }));
      await page.close();
      continue;
    }
    await page.waitForSelector('.repeat-list__item', { state: 'attached', timeout: 5000 }).catch(() => {});
    if (width === 390) await page.click('.create-bar button:has-text("Form")').catch(() => {});
    // Sections collapsed on load hide their items; open them so every item is measured collapsed.
    await page.evaluate(`document.querySelectorAll('details:not(.repeat-list__item details)').forEach((d) => (d.open = true))`);
    const stats = await page.evaluate(`(() => {
      const items = [...document.querySelectorAll('.repeat-list__item')];
      if (!items.length) return { items: 0 };
      const rect = (el, sel) => el.querySelector(sel).getBoundingClientRect();
      const share = items.map((li) => rect(li, '.repeat-list__summary').width / li.getBoundingClientRect().width);
      const h = items.map((li) => li.getBoundingClientRect().height);
      const mean = (n) => n.reduce((a, b) => a + b, 0) / n.length;
      return { items: items.length, lineShare: +mean(share).toFixed(3), minShare: +Math.min(...share).toFixed(3), meanItemH: Math.round(mean(h)), maxItemH: Math.round(Math.max(...h)), meanLineH: Math.round(mean(items.map((li) => rect(li, '.repeat-list__line').height))) };
    })()`);
    console.log(width, caseName(c), JSON.stringify(stats));
    await page.close();
  }
}
await browser.close();
await server.close();
