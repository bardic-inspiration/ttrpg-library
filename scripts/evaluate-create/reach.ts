// Lens E's reach count (issue #925): from every line of the sheet and the margin, in all ten blank forms and each set-1 entry, does one press
// open its card, and is a control of that card in view then, for the second press? At 1440 and 390px
// (`npx tsx scripts/evaluate-create/reach.ts`). `capture.ts` asks the same of the keyboard, for the sheet alone. A line that doesn't open in
// this many pages at once is tried again with a wait before it counts as a miss.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { formTypes, type CreateCase } from './cases.ts';
import { openLab, readJson } from './driver.ts';

const set = readJson<{ ids: Record<string, string[]> }>('tests/fixtures/create/set-1.json');
const types = formTypes(readJson('config/types.json'));
const cases: CreateCase[] = [...types.map((type) => ({ type })), ...Object.entries(set.ids).flatMap(([type, ids]) => ids.map((id) => ({ type, id })))];
const LINE = '.page-form .page-line > .page-line__trigger';
interface Count { lines: number; opened: number; inView: number; missed: string[]; /** Lines whose first word is a link, so a press on it opens the rules instead of the card. */ linkFirst: string[] }
const lab = await openLab();
const results: Record<string, Count> = {};
for (const width of [1440, 390]) {
  const count: Count = { lines: 0, opened: 0, inView: 0, missed: [], linkFirst: [] };
  const queue = [...cases];
  const work = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      const form = await lab.form(c.type, c.id, { width, phone: width < 500 });
      const lines = form.page.locator(LINE);
      const total = await lines.count();
      for (let i = 0; i < total; i++) {
        const line = lines.nth(i);
        if (!(await line.isVisible())) continue;
        const named = async () => `${c.type}/${c.id ?? 'blank'}: ${await line.evaluate((el) => (el.closest('[data-card-path]') as HTMLElement | null)?.dataset.cardPath ?? el.textContent)}`;
        const at = async (wait: number, end = false): Promise<{ opened: boolean; inView: boolean }> => {
          await line.scrollIntoViewIfNeeded().catch(() => {});
          // The line's first word, then its last corner, which holds no words unless the text fills the line.
          const box = await line.boundingBox();
          await line.click({ position: end && box ? { x: box.width - 3, y: box.height - 3 } : { x: 8, y: 12 }, timeout: 800 }).catch(() => {});
          const card = form.page.locator('[data-card-body]:visible').first();
          const opened = await card.waitFor({ timeout: wait }).then(() => true, () => false);
          const inView = opened && (await card.evaluate((el) => [...el.querySelectorAll('input, select, button, textarea, [contenteditable], [role=spinbutton]')].some((control) => {
            const r = control.getBoundingClientRect();
            return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
          })));
          if (opened) await form.page.keyboard.press('Escape');
          await card.waitFor({ state: 'hidden', timeout: 1000 }).catch(() => {});
          return { opened, inView };
        };
        let saw = await at(500);
        if (!saw.inView) {
          if (await line.evaluate((el) => { const r = el.getBoundingClientRect(); return !!document.elementFromPoint(r.left + 8, r.top + 12)?.closest('a'); })) count.linkFirst.push(await named());
          saw = await at(2000, true);
        }
        count.lines += 1;
        if (saw.opened) count.opened += 1;
        if (saw.inView) count.inView += 1;
        else count.missed.push(await named());
      }
      await form.close();
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 6) }, work));
  results[width] = count;
}
await lab.close();
const out = process.env.OUT ?? 'snapshots/evaluate/reach.json';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify(results));
