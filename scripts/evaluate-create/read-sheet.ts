// A test aid for the create forms' /evaluate rounds, lens B: what a create page shows, as named pieces of text, so two states of a
// draft can be compared. It reads the built page itself, so it sees what the sheet does rather than what the code says.
import { serveSite } from '../serve/index.ts';
import { launchChromium } from '../browser/index.ts';
import { caseUrl } from './cases.ts';
import type { Opened } from './perturb.ts';
import type { Page } from 'playwright';

export interface Reading {
  /** The sheet's and margin's text, by the line, fact, row, or panel that prints it. */
  text: Record<string, string>;
  problems: { level: string; message: string }[];
  chips: string[];
  percentiles: string[];
}

/** Reads the page, leaving out the text of the control that edits `own` (a string, so the bundler adds nothing to it). */
export const readPage = (own: string | undefined): string => `(() => {
  const own = ${JSON.stringify(own ?? null)};
  const root = document.querySelector('.page-form');
  const text = {};
  const clean = (s) => s.replace(/\\s+/g, ' ').trim();
  const label = (el) => {
    if (el.closest('.page-margin')) return 'margin ' + clean(el.closest('.page-margin__panel')?.querySelector('.page-margin__heading')?.childNodes[0]?.textContent ?? '');
    const card = el.closest('[data-card-path]');
    if (card) return 'line ' + card.getAttribute('data-card-path');
    const box = el.closest('.ability-strip__box');
    if (box) return 'ability ' + clean(box.querySelector('.ability-strip__ability').textContent);
    if (el.closest('[class*="level-track"]')) return 'track';
    const row = el.closest('tr');
    if (row) return 'row ' + clean(row.querySelector('th')?.textContent ?? '');
    const dd = el.closest('dd');
    if (dd) { let dt = dd.previousElementSibling; while (dt && dt.tagName !== 'DT') dt = dt.previousElementSibling; return 'fact ' + clean(dt?.textContent ?? ''); }
    if (el.closest('.statblock-header')) return 'header';
    const section = el.closest('section, .callout');
    const head = section?.querySelector('h3');
    return head && !section.classList.contains('statblock') ? 'section ' + clean(head.textContent) : 'sheet';
  };
  const CONTROL = 'input, select, textarea, button, [role=spinbutton], [contenteditable]';
  const add = (el, value) => { const v = clean(value); if (!v) return; const key = label(el); if (key === 'margin Problems') return; text[key] = (text[key] ? text[key] + ' ' : '') + v; };
  const mine = (el) => { const c = el.closest('[data-control-path]'); return own !== null && c !== null && c.getAttribute('data-control-path') === own && c.matches(CONTROL) && !c.classList.contains('page-line__trigger'); };
  const walk = (node) => {
    if (node.nodeType === 3) return add(node.parentElement, node.textContent);
    if (node.nodeType !== 1 || node.matches('svg, .suggest, .suggest__item, .suggest-strip, .create-lock')) return;
    if (mine(node)) return;
    if (node.matches('select')) return add(node, node.selectedOptions[0]?.textContent ?? '');
    if (node.matches('input, textarea')) return add(node, node.value);
    if (node.hasAttribute('aria-pressed')) add(node, node.getAttribute('aria-pressed') === 'true' ? '[on]' : '[off]');
    if (node.closest('[class*="level-track"]') && node.hasAttribute('aria-label')) add(node, node.getAttribute('aria-label'));
    node.childNodes.forEach(walk);
  };
  if (!root) return { text: {}, problems: [], chips: [], percentiles: [] };
  walk(root);
  return {
    text,
    problems: [...document.querySelectorAll('.page-margin__problems > li')].map((li) => ({ level: li.dataset.level, message: clean(li.textContent) })),
    chips: [...document.querySelectorAll('.suggest__item .chip')].map((c) => clean(c.textContent)),
    percentiles: [...document.querySelectorAll('.suggest-strip__text')].map((c) => clean(c.textContent)),
  };
})()`;

/** How long the page's suggestions and link checks take to follow an edit: 200 ms behind it, and a render. */
export const SETTLE_MS = 380;

/**
 * Hands the page an entry as an edit: it finds the mounted page form's own `onChange` in Preact's tree and calls it with the draft the
 * form makes of the entry, as a control does, so the sheet, problems, and suggestions follow without a reload.
 */
const editPage = (opened: Opened): string => `(() => {
  const opened = ${JSON.stringify(opened)};
  const seen = new Set();
  const find = (node) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return undefined;
    seen.add(node);
    const p = node.props;
    if (p && p.form && p.draft && typeof p.onChange === 'function' && typeof p.form.toDraft === 'function') return p;
    for (const key of Object.keys(node)) {
      const v = node[key];
      if (Array.isArray(v)) { for (const x of v) { const hit = find(x); if (hit) return hit; } }
    }
    return undefined;
  };
  let hit;
  for (let el = document.querySelector('.page-form'); el && !hit; el = el.parentElement) for (const key of Object.keys(el)) { if (key.startsWith('__') && el[key] && typeof el[key] === 'object') hit = hit ?? find(el[key]); }
  if (!hit) throw new Error('no page form found');
  const { form } = hit;
  const draft = form.toDraft(opened.entry);
  if (form.components) draft.components = Object.fromEntries(form.components.map((spec) => [spec.type, spec.toDraft(opened.components.filter((c) => c.type === spec.type))]));
  hit.onChange(draft);
})()`;

export interface Bench {
  url: string;
  /** Opens `opened` as a copy on a create page, in place of the library's file of its id. */
  open(page: Page, opened: Opened): Promise<void>;
  /** Changes the open page's draft to `opened`, as one edit. */
  edit(page: Page, opened: Opened): Promise<void>;
  /** Runs `work` over `cases`, a page to each of `size` workers, in order of the cases. */
  over<C, R>(cases: readonly C[], work: (page: Page, item: C) => Promise<R>, size?: number): Promise<R[]>;
  /** A page whose guest is `author`, or nobody with an empty string. */
  newPage(viewport?: { width: number; height: number }, author?: string): Promise<Page>;
  errors: string[];
  close(): Promise<void>;
}

export async function startBench(dist = 'site/dist'): Promise<Bench> {
  const server = await serveSite(dist);
  const browser = await launchChromium();
  const errors: string[] = [];
  const now = new WeakMap<Page, Opened>();
  const newPage = async (viewport = { width: 1440, height: 900 }, author = 'Rule Tester') => {
    const page = await browser.newPage({ viewport });
    // Without an author the page stops at the envelope and checks no rule (lib/check/index.ts runChecks).
    if (author) await page.addInitScript((name) => window.localStorage.setItem('ttrpg-library:author', name), author);
    page.on('pageerror', (e) => errors.push(`${now.get(page)?.entry.type}/${now.get(page)?.entry.id}: ${e.message}`));
    await page.route('**/data/dnd-5e-2024/*/*.json', async (route) => {
      const opened = now.get(page);
      const path = new URL(route.request().url()).pathname;
      const at = opened && `/data/dnd-5e-2024/${opened.entry.type}/${opened.entry.id}`;
      if (at && path.endsWith(`${at}.json`)) return route.fulfill({ json: opened.entry });
      if (at && path.endsWith(`${at}.components.json`)) return route.fulfill({ json: opened.components });
      return route.continue();
    });
    return page;
  };
  const open = async (page: Page, opened: Opened) => {
    now.set(page, opened);
    await page.goto(caseUrl(server.url, { type: opened.entry.type, id: opened.entry.id }));
    await page.waitForSelector('.page-form', { timeout: 20000 });
    await page.waitForTimeout(SETTLE_MS);
  };
  return {
    url: server.url,
    open,
    async edit(page, opened) {
      // A half-made value no control can leave can take the page down; the next edit then starts from a fresh one.
      if ((await page.locator('.page-form').count()) === 0) await open(page, opened);
      await page.evaluate(editPage(opened));
      await page.waitForTimeout(SETTLE_MS);
    },
    newPage,
    errors,
    async over(cases, work, size = 5) {
      const results: Awaited<ReturnType<typeof work>>[] = new Array(cases.length);
      let next = 0;
      await Promise.all(
        Array.from({ length: Math.min(size, cases.length) }, async () => {
          const page = await newPage();
          while (next < cases.length) {
            const i = next++;
            results[i] = await work(page, cases[i]!);
          }
          await page.close();
        }),
      );
      return results;
    },
    async close() {
      await browser.close();
      await server.close();
    },
  };
}

/** What differs between two readings: the text that moved, and the problems, chips, and percentiles that came or went. */
export function moved(before: Reading, after: Reading): string[] {
  const keys = [...new Set([...Object.keys(before.text), ...Object.keys(after.text)])].filter((k) => before.text[k] !== after.text[k]);
  const list = (label: string, a: string[], b: string[]) => [...b.filter((x) => !a.includes(x)).map((x) => `${label} + ${x}`), ...a.filter((x) => !b.includes(x)).map((x) => `${label} - ${x}`)];
  return [...keys, ...list('problem', before.problems.map((p) => p.message), after.problems.map((p) => p.message)), ...list('chip', before.chips, after.chips), ...list('percentile', before.percentiles, after.percentiles)];
}
