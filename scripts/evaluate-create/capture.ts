// A test aid for the create forms' /evaluate rounds, not an npm script: `npx tsx scripts/evaluate-create/capture.ts` serves the
// built site (`npm run build` first), captures the create page of every type with a form, blank and from one set-1 entry, at 390,
// 820, and 1440px into `snapshots/evaluate/captures/`, and measures the interactions from a printed line to its control: on a
// classic form from a preview line to its field, and on a page form from a line of the sheet, through its editor card, to the
// card's first control. It merges `browser` into `snapshots/evaluate/round-<ROUND>.json` (ROUND defaults to 1).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { serveSite } from '../serve/index.ts';
import { launchChromium } from '../browser/index.ts';
import { SHEET_LINE, cardOf, caseName, caseUrl, createCases, formTypes, lineReach, type CreateCase, type LineVisit } from './cases.ts';

const ROOT = process.cwd();
const OUT = join(ROOT, 'snapshots/evaluate');
const ROUND = process.env.ROUND ?? '1';
mkdirSync(join(OUT, 'captures'), { recursive: true });
const set = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/create/set-1.json'), 'utf8')) as { ids: Record<string, string[]> };
const registry = JSON.parse(readFileSync(join(ROOT, 'config/types.json'), 'utf8'));
const types = formTypes(registry);
const server = await serveSite(join(ROOT, 'site/dist'));
const browser = await launchChromium();
const url = (type: string, id?: string): string => caseUrl(server.url, { type, ...(id && { id }) });
const shot = (page: import('playwright').Page, name: string, full = false) => page.screenshot({ path: join(OUT, 'captures', `r${ROUND}-${name}.png`), fullPage: full, ...(full && { clip: { x: 0, y: 0, width: page.viewportSize()!.width, height: 1500 } }) });
const widths = [390, 820, 1440];
const errors: string[] = [];
// Every type with a form, blank and from its first set-1 entry, and the larger entries earlier rounds compared.
const extra: CreateCase[] = [{ type: 'creature', id: 'elder-nightlord' }, { type: 'spell', id: 'summon-dragon' }, { type: 'item', id: 'figurine-of-wondrous-power' }];
const cases = createCases(types, set, extra);

for (const width of process.env.REACH_ONLY || process.env.EDITOR_ONLY ? [] : widths) {
  for (const c of cases) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on('pageerror', (e) => errors.push(`${c.type}/${c.id ?? 'blank'}@${width}: ${e.message}`));
    await page.goto(caseUrl(server.url, c), { waitUntil: 'networkidle' });
    await page.waitForSelector('.create-header', { timeout: 15000 });
    const isPageForm = (await page.locator('.page-form').count()) > 0;
    await shot(page, `${caseName(c)}-${width}`, true);
    if (width === 390 && !isPageForm) {
      await page.click('.create-bar button:has-text("Preview")').catch(() => {});
      await shot(page, `${caseName(c)}-${width}-preview`);
    }
    // A page form with its first line's card open: inline on a desktop, a bottom dialog on a phone.
    if (isPageForm && c.id && (await page.locator(SHEET_LINE).count()) > 0) {
      const line = page.locator(SHEET_LINE).first();
      await line.scrollIntoViewIfNeeded().catch(() => {});
      await line.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(250);
      await shot(page, `${caseName(c)}-${width}-card`);
      await page.keyboard.press('Escape');
    }
    if (c.id === 'elder-nightlord' || c.id === 'summon-dragon') {
      await page.click('.create-header__problems, .create-bar button:has-text("Problems")').catch(() => {});
      await shot(page, `${caseName(c)}-${width}-problems`);
    }
    await page.close();
  }
}

// Interactions from a line to its control. A classic form: one click on a preview line should move focus into the form (or the
// phone sheet). A page form: one click on a line of the sheet should open its card, and one Tab from the line reach the card's
// first control (inline on a desktop, in the bottom dialog on a phone).
const reach: Record<string, { lines: number; reached: number; linksInLines: number; linkTaps: number; linkSelected: number; linkFailed: string[]; unreached: string[] }> = {};
const sheetLines: Record<string, ReturnType<typeof lineReach>> = {};
for (const width of process.env.EDITOR_ONLY ? [] : [390, 1440]) {
  let lines = 0, reached = 0, linksInLines = 0, linkTaps = 0, linkSelected = 0;
  const linkFailed: string[] = [];
  const unreached: string[] = [];
  const pageVisits: { case: CreateCase; visits: LineVisit[] }[] = [];
  const reachCases = createCases(types, { ids: {} }).concat(Object.entries(set.ids).flatMap(([type, ids]) => ids.map((id) => ({ type, id }))));
  for (const c of reachCases) {
    const { type, id } = c;
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(caseUrl(server.url, c), { waitUntil: 'networkidle' });
    const isPageForm = (await page.locator('.page-form').count()) > 0;
    if (isPageForm) {
      await page.waitForSelector(SHEET_LINE, { timeout: 5000 }).catch(() => {});
      const count = await page.locator(SHEET_LINE).count();
      const visits: LineVisit[] = [];
      for (let i = 0; i < count; i++) {
        const line = page.locator(SHEET_LINE).nth(i);
        const path = (await line.getAttribute('data-control-path')) ?? String(i);
        await line.scrollIntoViewIfNeeded().catch(() => {});
        await line.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(150);
        const opened = (await page.locator(cardOf(path)).count()) > 0;
        // On a phone the dialog takes focus itself; on a desktop focus stays on the line, and the card follows it.
        if (opened && width > 820) await page.keyboard.press('Tab');
        const ok = opened && (await page.evaluate((sel) => {
          const el = document.activeElement;
          const card = document.querySelector(sel);
          return !!el && !!card && (card.contains(el) || !!el.closest('dialog')?.contains(card)) && el.matches('input, textarea, select, button, [contenteditable], [tabindex]');
        }, cardOf(path)));
        visits.push({ path, opened, reached: ok });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(100);
      }
      pageVisits.push({ case: c, visits });
      await page.close();
      continue;
    }
    if (!id) {
      await page.close();
      continue;
    }
    await page.waitForSelector('.create-preview [data-field]', { timeout: 15000 }).catch(() => {});
    if (width === 390) await page.click('.create-bar button:has-text("Preview")').catch(() => {});
    const count = await page.locator('.create-preview [data-field]').count();
    for (let i = 0; i < count; i++) {
      lines++;
      const line = page.locator('.create-preview [data-field]').nth(i);
      await line.scrollIntoViewIfNeeded().catch(() => {});
      linksInLines += await line.locator('a').count();
      // A tap at the line's corner, clear of any link inside it: a link's own tap leaves the page by design.
      await line.click({ timeout: 3000, position: { x: 2, y: 2 } }).catch(() => {});
      const links = await line.locator('a').count();
      if (links) {
        // A tap on the line's first link: it should select the line, not leave the create page.
        linkTaps++;
        await page.keyboard.press('Escape');
        const before = page.url();
        await line.locator('a').first().click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(350);
        const stayed = page.url() === before;
        const focused = await page.evaluate(() => !!document.activeElement?.closest('.create-form, .create-sheet'));
        if (stayed && focused) linkSelected++;
        else { linkFailed.push(`${type}/${id}#${i}`); if (!stayed) await page.goto(before, { waitUntil: 'networkidle' }); }
        if (!stayed && width === 390) await page.click('.create-bar button:has-text("Preview")').catch(() => {});
      }
      await page.waitForTimeout(350);
      const ok = await page.evaluate(() => {
        const el = document.activeElement;
        return !!el && !!el.closest('.create-form, .create-sheet') && el.matches('input, textarea, select, button, summary, [contenteditable], [tabindex]');
      });
      if (ok) reached++;
      else unreached.push(`${type}/${id}#${i}`);
      if (width === 390) { await page.keyboard.press('Escape'); await page.waitForTimeout(350); }
    }
    await page.close();
  }
  reach[width] = { lines, reached, linksInLines, linkTaps, linkSelected, linkFailed: linkFailed.slice(0, 40), unreached: unreached.slice(0, 40) };
  sheetLines[width] = lineReach(pageVisits);
}

// The rules-text editor in use (390px with the on-screen keyboard emulated by a short viewport, and 1440px for comparison): per state,
// whether the menu is inside the visual viewport, its smallest target, whether the caret's line is visible, and any horizontal page scroll.
interface EditorState { state: string; menuInside: boolean | null; smallestTarget: number | null; caretVisible: boolean; pageScrollsSideways: boolean; fieldWidens: boolean | null }
const editorPass: Record<string, EditorState[]> = {};
for (const width of process.env.REACH_ONLY ? [] : [390, 1440]) {
  const rows: EditorState[] = [];
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  await page.goto(url('creature', 'elder-nightlord'), { waitUntil: 'networkidle' });
  await page.waitForSelector('.rte__content', { state: 'attached', timeout: 15000 });
  // On a phone the form is behind the bar's Form tab, and the first prose field is inside a collapsed item.
  if (width === 390) await page.click('.create-bar button:has-text("Form")').catch(() => {});
  await page.locator('.repeat-list__summary').first().click({ timeout: 3000, position: { x: 4, y: 4 } }).catch(() => {});
  const field = page.locator('.rte__content:visible').first();
  await field.scrollIntoViewIfNeeded();
  if (width === 390) await page.setViewportSize({ width, height: 420 }); // the keyboard takes the lower half
  await field.click();
  const measure = async (state: string, menuSelector?: string) => {
    await page.waitForTimeout(250);
    const m = await page.evaluate((sel) => {
      const vv = window.visualViewport!;
      const menu = sel ? document.querySelector<HTMLElement>(sel) : null;
      const r = menu?.getBoundingClientRect();
      const targets = menu ? [...menu.querySelectorAll<HTMLElement>('button, input, [role=option]')].map((e) => e.getBoundingClientRect().height).filter((h) => h > 0) : [];
      const sel2 = window.getSelection();
      let caret: DOMRect | null = sel2 && sel2.rangeCount ? sel2.getRangeAt(0).getBoundingClientRect() : null;
      if (!caret || !caret.height) { const n = sel2?.focusNode; const el = n instanceof Element ? n : n?.parentElement; caret = el ? el.getBoundingClientRect() : null; }
      const field = document.querySelector<HTMLElement>('.rte__box');
      return {
        menuInside: r && !menu?.classList.contains('rte-tools') ? r.top >= vv.offsetTop - 1 && r.bottom <= vv.offsetTop + vv.height + 1 && r.left >= -1 && r.right <= vv.width + 1 : null,
        smallestTarget: targets.length ? Math.round(Math.min(...targets)) : null,
        caretVisible: !caret || (caret.bottom >= vv.offsetTop && caret.top <= vv.offsetTop + vv.height),
        pageScrollsSideways: document.documentElement.scrollWidth > window.innerWidth,
        fieldWidens: field ? field.scrollWidth > field.clientWidth + 1 && field.getBoundingClientRect().right > window.innerWidth : null,
      };
    }, menuSelector ?? null);
    rows.push({ state, ...m });
    await page.screenshot({ path: join(OUT, 'captures', `r${ROUND}-editor-${state.replace(/\W+/g, '-')}-${width}.png`) });
  };
  await measure('focused');
  await page.keyboard.press('Shift+Home');
  await page.keyboard.press('Shift+ArrowUp').catch(() => {});
  await measure('selection bubble', '.rte-menu--bar');
  await page.keyboard.press('End');
  await page.keyboard.type(' /');
  await measure('slash menu', '.rte-menu');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(' @');
  await measure('at menu', '.rte-menu');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  await measure('empty line');
  await page.keyboard.type('/table');
  await page.keyboard.press('Enter');
  await measure('table grid', '.rte-tools');
  const chip = page.locator('.rte__content .rte-chip:visible').first();
  if (await chip.count()) { await chip.scrollIntoViewIfNeeded(); await chip.click(); await measure('chip selected', '.rte-menu--chip'); }
  editorPass[width] = rows;
  await page.close();
}

// Page heights, whether the page scrolls sideways, and tap targets under 24px, for every case.
const heights: Record<string, number> = {};
const sideways: string[] = [];
for (const width of process.env.EDITOR_ONLY ? [] : [390, 1440]) {
  for (const c of cases) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(caseUrl(server.url, c), { waitUntil: 'networkidle' });
    await page.waitForSelector('.create-header');
    const name = `${c.type}/${c.id ?? 'blank'}@${width}`;
    const m = await page.evaluate(() => ({
      height: document.documentElement.scrollHeight,
      sideways: document.documentElement.scrollWidth > window.innerWidth,
      small: [...document.querySelectorAll('.create-page button, .create-page a, .create-page input, .create-page select, .create-page [role=spinbutton]')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.height < 24 || r.width < 24);
      }).length,
    }));
    heights[name] = m.height;
    if (m.sideways) sideways.push(name);
    if (width === 390) heights[`smallTargets/${name}`] = m.small;
    await page.close();
  }
}
await browser.close();
await server.close();
const file = join(OUT, `round-${ROUND}.json`);
const base = (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}) as Record<string, unknown>;
base.browser = { ...(process.env.REACH_ONLY || process.env.EDITOR_ONLY ? (base.browser as object) : {}), reach, sheetLines, heights, sideways, ...(process.env.REACH_ONLY ? {} : { editorPass }), pageErrors: errors };
writeFileSync(file, JSON.stringify(base, null, 2) + '\n');
if (process.env.EDITOR_ONLY) for (const [w, rows] of Object.entries(editorPass)) for (const r of rows) console.log(`${w}px | ${r.state} | menu inside: ${r.menuInside} | smallest target: ${r.smallestTarget} | caret visible: ${r.caretVisible} | page sideways: ${r.pageScrollsSideways} | field widens page: ${r.fieldWidens}`);
else console.log(JSON.stringify(base.browser, null, 1));
