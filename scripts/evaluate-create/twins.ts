// Lens D's probes (issue #925), not an npm script: `DIST=<built site> npx tsx scripts/evaluate-create/twins.ts` opens the create pages and
// checks what a reader sees of the code that is written twice: two controls for one value on one page, one value worded two ways, and
// one job done by two dialogs. `ONLY=<part of a name>` runs those probes alone, and PROBES_ONLY leaves the captures out. It writes PROBES (default `snapshots/evaluate/twins.json`) and a capture of each page at three widths.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Page } from 'playwright';
import { launchChromium } from '../browser/index.ts';
import { serveSite } from '../serve/index.ts';
import { caseUrl } from './cases.ts';

const ROOT = process.cwd();
const OUT = process.env.PROBES ?? join(ROOT, 'snapshots/evaluate/twins.json');
const SHOTS = join(dirname(OUT), 'twins');
mkdirSync(SHOTS, { recursive: true });
const server = await serveSite(process.env.DIST ?? join(ROOT, 'site/dist'));
const browser = await launchChromium();
const found: Record<string, unknown> = {};

const open = async (type: string, id: string, width = 1440): Promise<Page> => {
  const page = await browser.newPage({ viewport: { width, height: 1000 } });
  page.setDefaultTimeout(8000);
  await page.goto(caseUrl(server.url, { type, id }), { waitUntil: 'networkidle' });
  await page.waitForSelector('.page-form__sheet', { timeout: 20000 });
  return page;
};
const line = (page: Page, path: string) => page.locator(`[data-card-path="${path}"] .page-line__content`).first().innerText();
const card = async (page: Page, path: string) => {
  await page.locator(`[data-card-path="${path}"] > .page-line__trigger`).first().focus();
  await page.keyboard.press('Enter');
  return page.locator(`[data-card-body="${path}"]`);
};
const controls = (body: ReturnType<Page['locator']>) =>
  body.evaluate((el) => [...el.querySelectorAll('button[aria-pressed], select, [role="spinbutton"], input')].map((c) => `${c.tagName === 'BUTTON' ? 'chip' : c.tagName === 'SELECT' ? 'list' : (c.getAttribute('role') ?? 'box')}: ${c.getAttribute('aria-label') ?? c.textContent}`));

/** Turns every pressed chip off. */
const clear = async (body: ReturnType<Page['locator']>) => {
  const pressed = body.locator('button[aria-pressed="true"]');
  while ((await pressed.count()) > 0) await pressed.first().click();
};

async function probe(name: string, run: () => Promise<unknown>) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  try {
    found[name] = await run();
  } catch (error) {
    found[name] = { failed: String(error).slice(0, 300) };
  }
}

await Promise.all([
  probe('a class’s armor and weapon training, on the sheet and in the margin', async () => {
    const page = await open('class', 'fighter');
    const read = async () => ({ sheetArmor: await line(page, 'armor'), sheetWeapons: await line(page, 'weapons') });
    const before = await read();
    const armor = await card(page, 'armor');
    const sheet = { armor: await controls(armor) } as Record<string, string[]>;
    await armor.locator('button[aria-pressed]', { hasText: 'Shields' }).click();
    await page.keyboard.press('Escape');
    const afterSheet = await read();
    sheet.weapons = await controls(await card(page, 'weapons'));
    await page.keyboard.press('Escape');
    const marginStart = await page.locator('[data-control-path="training.start"]').count();
    const marginControls = await controls(await card(page, 'training.multiclass'));
    await page.close();
    return { before, sheet, afterSheet, marginStart, marginControls };
  }),
  probe('a starting equipment option, on the sheet and on the page', async () => {
    const page = await open('background', 'criminal');
    const sheet = await line(page, 'equipment.0');
    await page.goto(`${server.url}dnd-5e-2024/background/criminal/`);
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    await page.close();
    return { sheet, page: /\(A\) [^;]*/.exec(text)?.[0] };
  }),
  probe('a card’s labels, in a creature and in the other forms', async () => {
    const hidden = async (type: string, id: string, path: string) => {
      const page = await open(type, id);
      const body = await card(page, path);
      const labels = await body.evaluate((el) => [...el.querySelectorAll('.page-card-label, .page-field__label')].map((l) => ({ label: l.textContent, class: l.className, hidden: l.getAttribute('aria-hidden') === 'true', width: Math.round(l.getBoundingClientRect().width) })));
      await page.close();
      return labels;
    };
    return { creature: await hidden('creature', 'troll', 'senses'), background: await hidden('background', 'criminal', 'tool') };
  }),
  probe('the two Compares', async () => {
    const page = await open('creature', 'troll');
    await page.locator('.neighbours__item').first().waitFor({ timeout: 15000 });
    const nearest = page.locator('.neighbours__item').first();
    await nearest.getByRole('button', { name: 'Compare' }).click();
    const dialog = page.locator('#create-compare');
    await dialog.waitFor();
    await page.waitForFunction(() => document.querySelectorAll('#create-compare .create-compare__side .statblock').length >= 2, undefined, { timeout: 15000 }).catch(() => undefined);
    await page.waitForTimeout(1000);
    const other = await dialog.locator('select').nth(1).inputValue();
    const fromNearest = { marked: await dialog.locator('[data-differs]').count(), pickers: await dialog.locator('select').count() };
    await dialog.getByRole('button', { name: 'Close' }).last().click();
    await page.getByRole('button', { name: 'More' }).first().click();
    await page.locator('.menu__item', { hasText: 'Compare' }).click();
    const more = page.locator('#create-compare');
    await more.waitFor();
    await more.locator('select').nth(1).selectOption(other);
    await page.waitForTimeout(1000);
    await page.waitForFunction(() => document.querySelectorAll('#create-compare .create-compare__side .statblock').length >= 2, undefined, { timeout: 15000 }).catch(() => undefined);
    const fromMore = { marked: await more.locator('[data-differs]').count(), pickers: await more.locator('select').count() };
    await page.close();
    return { fromNearest, fromMore };
  }),
  probe('chips for the same skills, in the order they are pressed', async () => {
    const page = await open('background', 'criminal');
    const body = await card(page, 'skills');
    await clear(body);
    for (const name of ['Survival', 'Arcana']) await body.locator('button[aria-pressed]', { hasText: name }).click();
    await page.keyboard.press('Escape');
    const background = await line(page, 'skills');
    await page.close();
    const other = await open('class', 'fighter');
    const from = await card(other, 'skills.from');
    await clear(from);
    for (const name of ['Survival', 'Arcana']) await from.locator('button[aria-pressed]', { hasText: name }).click();
    await other.keyboard.press('Escape');
    const classLine = await line(other, 'skills.from');
    await other.close();
    return { background, class: classLine };
  }),
]);

if (!process.env.PROBES_ONLY) for (const width of [390, 820, 1440]) {
  await Promise.all(
    ([['class', 'fighter'], ['creature', 'troll'], ['background', 'criminal'], ['item', 'acorn-purse']] as const).map(async ([type, id]) => {
      const page = await open(type, id, width);
      await page.screenshot({ path: join(SHOTS, `${type}-${width}.png`), fullPage: false });
      await page.close();
    }),
  );
}
await browser.close();
await server.close();
writeFileSync(OUT, `${JSON.stringify(found, null, 2)}\n`);
console.log(JSON.stringify(found, null, 1));
