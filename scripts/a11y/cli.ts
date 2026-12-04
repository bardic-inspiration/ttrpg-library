// `npm run a11y` (docs/styling.md#accessibility): runs axe-core through Playwright against the
// built site (site/dist) on the pages a11yPages picks and on a type's page with the Collection's
// drawer open (collection.ts), with a filter popover open (popover.ts), and with the preview pane open
// (preview.ts), checks the contents drawer's and the Collection drawer's keyboard
// focus (drawer.ts), checks that no page's text says "cart" (wording.ts), and exits non-zero on any
// serious or critical violation, drawer problem, or "cart". Run `npm run build` first.

import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { AxeBuilder } from '@axe-core/playwright';
import { launchChromium } from '../browser/index.ts';
import { PROJECT_ROOT } from '../validate/schema.ts';
import { serveSite } from '../serve/index.ts';
import { DRAWER_VIEWPORT, drawerProblems } from './drawer.ts';
import { COLLECTION_VIEWPORTS, closeCollectionProblems, openCollection } from './collection.ts';
import { closePopoverProblems, openPopover } from './popover.ts';
import { PREVIEW_VIEWPORTS, closePreviewProblems, openPreview } from './preview.ts';
import { closePaletteProblems, closeRulePreviewProblems, openPalette, openRulePreview, useRulesFind } from './lookup.ts';
import { cartProblems } from './wording.ts';
import { a11yPages, type IndexRecord, type RulesPageRef, type SourcePageRef } from './index.ts';

const DIST = join(PROJECT_ROOT, 'site/dist');
const BLOCKING = new Set(['serious', 'critical']);

const index = await readFile(join(DIST, 'library.json'), 'utf8').catch(() => {
  console.error('site/dist/library.json not found; run `npm run build` first.');
  process.exit(1);
});
const records = JSON.parse(index) as IndexRecord[];
// Each ruleset's rules pages, from rulesets/<ruleset>/rules/pages.json and ruleset.json.
const rulesPages: RulesPageRef[] = [];
const RULESETS = join(PROJECT_ROOT, 'rulesets');
for (const dir of (await readdir(RULESETS, { withFileTypes: true })).filter((d) => d.isDirectory())) {
  const listed = await readFile(join(RULESETS, dir.name, 'rules/pages.json'), 'utf8').catch(() => undefined);
  if (listed === undefined) continue;
  const definition = JSON.parse(await readFile(join(RULESETS, dir.name, 'ruleset.json'), 'utf8')) as { id: string; rules?: { extensions: boolean }[] };
  const extensions = (definition.rules ?? []).some((r) => r.extensions);
  for (const page of JSON.parse(listed) as { id: string; title: string }[]) rulesPages.push({ ruleset: definition.id, id: page.id, title: page.title, extensions });
}
// Each ruleset's source pages, as built.
const sourcePages: SourcePageRef[] = [];
for (const ruleset of new Set(records.map((r) => r.ruleset))) {
  const built = await readdir(join(DIST, ruleset, 'sources'), { withFileTypes: true }).catch(() => []);
  for (const dir of built.filter((d) => d.isDirectory())) sourcePages.push({ ruleset, slug: dir.name });
}
const pages = a11yPages(records, rulesPages, sourcePages);
const server = await serveSite(DIST);
const browser = await launchChromium();
let failures = 0;

/** Runs axe on `tab`, logging the result and counting serious and critical violations and any "cart". */
async function check(tab: import('playwright').Page, label: string): Promise<void> {
  const wording = await cartProblems(tab);
  failures += wording.length;
  for (const problem of wording) console.log(`✗ ${label}: ${problem}`);
  const { violations } = await new AxeBuilder({ page: tab }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const blocking = violations.filter((v) => BLOCKING.has(v.impact ?? ''));
  const other = violations.length - blocking.length;
  console.log(`${blocking.length ? '✗' : '✓'} ${label}${other ? `, ${other} minor or moderate` : ''}`);
  for (const v of blocking) {
    failures++;
    console.log(`  ${v.impact}: ${v.id}: ${v.help} (${v.helpUrl})`);
    for (const node of v.nodes) console.log(`    ${node.target.join(' ')}`);
  }
}

try {
  const context = await browser.newContext();
  // The print view opens the print dialog on load; there is no one to close it.
  await context.addInitScript(() => {
    window.print = () => {};
  });
  for (const page of pages) {
    const tab = await context.newPage();
    await tab.goto(server.url + page.path, { waitUntil: 'networkidle' });
    if (page.ready) await tab.waitForSelector(page.ready);
    await check(tab, page.label);
    await tab.close();
  }
  await context.close();

  // The Collection's drawer, open, on the filtered type's page, at a phone's width and a desktop's.
  const typePage = pages.find((p) => p.label.endsWith(' page, filtered'));
  if (typePage) {
    for (const viewport of COLLECTION_VIEWPORTS) {
      const sized = await browser.newContext({ viewport });
      const tab = await sized.newPage();
      await tab.goto(server.url + typePage.path, { waitUntil: 'networkidle' });
      const label = `Collection drawer open at ${viewport.width}px: ${typePage.label}`;
      const problems = await openCollection(tab);
      if (problems.length === 0) {
        await check(tab, label);
        problems.push(...(await closeCollectionProblems(tab)));
      }
      if (problems.length) console.log(`✗ ${label}`);
      for (const problem of problems) {
        failures++;
        console.log(`  ${problem}`);
      }
      await sized.close();
    }
  }

  // A filter popover, open, on the filtered type's page, at a phone's width and a desktop's.
  if (typePage) {
    for (const viewport of COLLECTION_VIEWPORTS) {
      const sized = await browser.newContext({ viewport });
      const tab = await sized.newPage();
      await tab.goto(server.url + typePage.path, { waitUntil: 'networkidle' });
      const label = `filter popover open at ${viewport.width}px: ${typePage.label}`;
      const problems = await openPopover(tab);
      if (problems.length === 0) {
        await check(tab, label);
        problems.push(...(await closePopoverProblems(tab)));
      }
      if (problems.length) console.log(`✗ ${label}`);
      for (const problem of problems) {
        failures++;
        console.log(`  ${problem}`);
      }
      await sized.close();
    }
  }

  // The preview, open, on the filtered type's page: a pane at a desktop's width, a sheet at a tablet's.
  if (typePage) {
    for (const viewport of PREVIEW_VIEWPORTS) {
      const sized = await browser.newContext({ viewport });
      const tab = await sized.newPage();
      await tab.goto(server.url + typePage.path, { waitUntil: 'networkidle' });
      const label = `preview open at ${viewport.width}px: ${typePage.label}`;
      const problems = await openPreview(tab);
      if (problems.length === 0) {
        await check(tab, label);
        problems.push(...(await closePreviewProblems(tab)));
      }
      if (problems.length) console.log(`✗ ${label}`);
      for (const problem of problems) {
        failures++;
        console.log(`  ${problem}`);
      }
      await sized.close();
    }
  }

  // The contents drawer, below the frame's breakpoint, on the first detail page or else the first page.
  const drawerPage = pages.find((p) => p.label.includes(' detail: ')) ?? pages[0];
  if (drawerPage) {
    const phone = await browser.newContext({ viewport: DRAWER_VIEWPORT });
    const tab = await phone.newPage();
    await tab.goto(server.url + drawerPage.path, { waitUntil: 'networkidle' });
    const problems = await drawerProblems(tab);
    console.log(`${problems.length ? '✗' : '✓'} contents drawer at ${DRAWER_VIEWPORT.width}px: ${drawerPage.label}`);
    for (const problem of problems) {
      failures++;
      console.log(`  ${problem}`);
    }
    await phone.close();
  }

  // The search palette open, on the first detail page or landing page.
  const palettePage = drawerPage ?? pages[0];
  if (palettePage) {
    const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tab = await desk.newPage();
    await tab.goto(server.url + palettePage.path, { waitUntil: 'networkidle' });
    const label = `search palette open: ${palettePage.label}`;
    const problems = await openPalette(tab);
    if (problems.length === 0) {
      await check(tab, label);
      problems.push(...(await closePaletteProblems(tab)));
    }
    if (problems.length) console.log(`✗ ${label}`);
    for (const problem of problems) {
      failures++;
      console.log(`  ${problem}`);
    }
    await desk.close();
  }

  // A rule preview dialog open, on the landing page (Quick reference chips) or a detail page.
  const previewRulePage = pages.find((p) => p.label.includes('landing')) ?? palettePage;
  if (previewRulePage) {
    const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tab = await desk.newPage();
    await tab.goto(server.url + previewRulePage.path, { waitUntil: 'networkidle' });
    const label = `rule preview open: ${previewRulePage.label}`;
    const problems = await openRulePreview(tab);
    if (problems.length === 0) {
      await check(tab, label);
      problems.push(...(await closeRulePreviewProblems(tab)));
    }
    if (problems.length) console.log(`✗ ${label}`);
    for (const problem of problems) {
      failures++;
      console.log(`  ${problem}`);
    }
    await desk.close();
  }

  // A rules page with Find in use (Glossary).
  const glossaryPage = pages.find((p) => p.path.endsWith('/rules/glossary/'));
  if (glossaryPage) {
    const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const tab = await desk.newPage();
    await tab.goto(server.url + glossaryPage.path, { waitUntil: 'networkidle' });
    const label = `rules page with Find in use: ${glossaryPage.label}`;
    const problems = await useRulesFind(tab);
    if (problems.length === 0) {
      await check(tab, label);
    } else {
      console.log(`✗ ${label}`);
      for (const problem of problems) {
        failures++;
        console.log(`  ${problem}`);
      }
    }
    await desk.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures) {
  console.error(`\n${failures} serious or critical accessibility violation(s), drawer problem(s), or "cart"(s).`);
  process.exit(1);
}
console.log(`\nNo serious or critical violations on ${pages.length} pages.`);
