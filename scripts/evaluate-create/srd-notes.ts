// A test aid for the create forms' /evaluate rounds: how many SRD entries of each type a form says something about. It opens every one
// on the built site and reads its chips and its Notes (the Problems panel's warnings). `DIST=<site/dist> OUT=<file> npx tsx
// scripts/evaluate-create/srd-notes.ts`; `ONLY=item,feat` takes some types. DIST may be an earlier build, to compare with.
import { writeFileSync } from 'node:fs';
import { loadLibraryFiles } from './library-breaks.ts';
import type { Opened } from './perturb.ts';
import { readPage, startBench, type Reading } from './read-sheet.ts';

const TYPES = ['creature', 'spell', 'item', 'equipment', 'class', 'subclass', 'species', 'background', 'feat', 'condition'];
const PART = /^(class-feature|class-option|species-trait)\//;
const only = process.env.ONLY?.split(',') ?? TYPES;

const library = loadLibraryFiles();
const entries = library.entries.filter((e) => only.includes(e.type) && e.author === 'publisher');
const opened: Opened[] = entries.map((entry) => {
  const components: Opened['components'] = [];
  JSON.stringify(entry.stats, (key, value: unknown) => {
    const part = key === 'ref' && typeof value === 'string' && PART.test(value) ? library.get(value) : undefined;
    if (part) components.push(part);
    return value;
  });
  return { entry, components };
});

const bench = await startBench(process.env.DIST ?? 'site/dist');
const rows = await bench.over(
  opened,
  async (page, one) => {
    const id = `${one.entry.type}/${one.entry.id}`;
    try {
      await bench.open(page, one);
      await bench.edit(page, one);
      // Suggestions that need another entry's level or price load it first.
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(300);
      const read = (await page.evaluate(readPage(undefined))) as Reading;
      const said = (level: string) => read.problems.filter((p) => p.level === level).map((p) => p.message);
      return { id, chips: read.chips, notes: said('warning'), errors: said('error') };
    } catch (error) {
      return { id, chips: [], notes: [], errors: [], notRun: String(error).split('\n')[0]!.slice(0, 200) };
    }
  },
  4,
);
await bench.close();

const byType = Object.fromEntries(
  only.map((type) => {
    const of = rows.filter((r) => r.id.startsWith(`${type}/`));
    const share = (n: number) => ({ count: n, pct: of.length ? Math.round((1000 * n) / of.length) / 10 : 0 });
    return [type, {
      entries: of.length,
      chip: share(of.filter((r) => r.chips.length).length),
      note: share(of.filter((r) => r.notes.length).length),
      either: share(of.filter((r) => r.chips.length || r.notes.length).length),
      error: share(of.filter((r) => r.errors.length).length),
      notRun: of.filter((r) => 'notRun' in r).length,
    }];
  }),
);
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ byType, rows: rows.filter((r) => r.chips.length || r.notes.length || r.errors.length || 'notRun' in r), pageErrors: bench.errors }, null, 1));
console.log(JSON.stringify(byType));
console.log(JSON.stringify({ pageErrors: bench.errors.length, firstErrors: bench.errors.slice(0, 5) }));
