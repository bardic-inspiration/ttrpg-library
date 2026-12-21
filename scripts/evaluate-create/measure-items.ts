// A test aid for the create forms' /evaluate rounds, not an npm script: `npx tsx scripts/evaluate-create/measure-items.ts` serves the
// built site (`npm run build` first) and, at 390 and 1440px, reports for each create case (every type with a form, blank and from
// one set-1 entry; cases.ts) the lines its sheet prints: how many, each line's width as a share of the sheet's column, and its
// height (mean, smallest, largest), the smallest being the line's tap target.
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
  }
}
await browser.close();
await server.close();
