// `npm run snapshots [label]` (docs/styling.md#refinement-workflow): serves the built site
// (site/dist) under the site base and captures full-page screenshots of the
// pages snapshotPages picks, at each of SNAPSHOT_WIDTHS, into the git-ignored
// snapshots/<label>/ folder. Not a CI gate. Run `npm run build` first.

import { mkdir, readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { launchChromium } from '../browser/index.ts';
import type { IndexRecord } from '../a11y/index.ts';
import { serveSite } from '../serve/index.ts';
import { PROJECT_ROOT } from '../validate/schema.ts';
import { SNAPSHOT_WIDTHS, defaultLabel, isValidLabel, snapshotFile, snapshotPages, type SnapshotRulesPage } from './index.ts';

const DIST = join(PROJECT_ROOT, 'site/dist');

const label = process.argv[2] ?? defaultLabel();
if (!isValidLabel(label)) {
  console.error(`Invalid label "${label}": use letters, digits, ".", "_", or "-", starting with a letter or digit.`);
  process.exit(1);
}

const index = await readFile(join(DIST, 'library.json'), 'utf8').catch(() => {
  console.error('site/dist/library.json not found; run `npm run build` first.');
  process.exit(1);
});
const rulesPages: SnapshotRulesPage[] = [];
const RULESETS = join(PROJECT_ROOT, 'rulesets');
for (const dir of (await readdir(RULESETS, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory())) {
  const listed = await readFile(join(RULESETS, dir.name, 'rules/pages.json'), 'utf8').catch(() => undefined);
  if (listed === undefined) continue;
  const definition = JSON.parse(await readFile(join(RULESETS, dir.name, 'ruleset.json'), 'utf8')) as { id: string };
  for (const page of JSON.parse(listed) as { id: string; layout?: 'sections' | 'list' }[]) {
    rulesPages.push({ ruleset: definition.id, id: page.id, ...(page.layout !== undefined && { layout: page.layout }) });
  }
}
const pages = snapshotPages(JSON.parse(index) as IndexRecord[], rulesPages);
const out = join(PROJECT_ROOT, 'snapshots', label);
await mkdir(out, { recursive: true });

const server = await serveSite(DIST);
const browser = await launchChromium();
let failures = 0;

try {
  for (const width of SNAPSHOT_WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: 800 } });
    for (const page of pages) {
      const tab = await context.newPage();
      const response = await tab.goto(server.url + page.path, { waitUntil: 'networkidle' });
      const file = join(out, snapshotFile(page, width));
      if (!response?.ok()) {
        failures++;
        console.log(`✗ ${page.path || '/'} at ${width}px: HTTP ${response?.status() ?? 'no response'}`);
      } else {
        await tab.screenshot({ path: file, fullPage: true });
        console.log(`✓ ${relative(PROJECT_ROOT, file)}`);
      }
      await tab.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}

if (failures) {
  console.error(`\n${failures} snapshot(s) could not be captured.`);
  process.exit(1);
}
console.log(`\n${pages.length * SNAPSHOT_WIDTHS.length} snapshots in ${relative(PROJECT_ROOT, out)}/.`);
