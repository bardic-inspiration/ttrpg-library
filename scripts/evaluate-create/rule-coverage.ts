// A test aid for the create forms' /evaluate rounds, lens B (rule coverage), not an npm script. On the built site (`npm run build`
// first), `npx tsx scripts/evaluate-create/rule-coverage.ts` changes one value at a time on set-1 entries of every form and records
// what moved, runs each rule's own test (`rules.ts`), works the controls whose handlers know a rule, and counts what the library
// breaks. It writes `tests/fixtures/create/rules-round-<ROUND>.json` (ROUND defaults to 1). `PASS=tests` (or `changes`, `controls`, `library`)
// runs one part, printing it without writing.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { explain, ruleMoves, testHolds } from './compare-rules.ts';
import { runControls } from './control-passes.ts';
import { creatureNumbers, type WrongNumber } from './creature-numbers.ts';
import { inLines } from './in-lines.ts';
import { countBreaks, loadLibraryFiles } from './library-breaks.ts';
import { changed, changesOf, onePerInput, type Change, type Opened, type Schemas } from './perturb.ts';
import { moved, readPage, startBench, type Reading } from './read-sheet.ts';
import { LIBRARY_BREAKS, type LibraryEntry } from './rule-breaks.ts';
import { runStarts } from './start-passes.ts';
import { COMPONENTS, GLOSSARY_WITHOUT_RULES, RULES, STATUSES, TABLES, glossaryRules } from './rules.ts';
import type { CreatureStats } from '../../rulesets/dnd-5e-2024/types.ts';

const ROOT = process.cwd();
const ROUND = process.env.ROUND ?? '1';
const OUT = join(ROOT, `tests/fixtures/create/rules-round-${ROUND}.json`);
const pass = process.env.PASS;
const wants = (name: string): boolean => pass === undefined || pass === name;
const SCHEMA_DIR = join(ROOT, 'rulesets/dnd-5e-2024/schemas');
const schemas = Object.fromEntries(readdirSync(SCHEMA_DIR).map((f) => [f, JSON.parse(readFileSync(join(SCHEMA_DIR, f), 'utf8'))])) as Schemas;
const set = (JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/create/set-1.json'), 'utf8')) as { ids: Record<string, string[]> }).ids;

const library = loadLibraryFiles(ROOT);
const refs = (type: string): string[] => library.entries.filter((e) => e.type === type).map((e) => `${e.type}/${e.id}`);
const PART = /^(class-feature|class-option|species-trait)\//;
const partsOf = (entry: LibraryEntry): LibraryEntry[] => {
  const out: LibraryEntry[] = [];
  JSON.stringify(entry.stats, (key, value: unknown) => {
    const part = key === 'ref' && typeof value === 'string' && PART.test(value) ? library.get(value) : undefined;
    if (part) out.push(part);
    return value;
  });
  return out;
};
const openedOf = (key: string): Opened => {
  const entry = library.get(key);
  if (!entry) throw new Error(`no ${key} in the library`);
  return { entry, components: partsOf(entry) };
};

/** The control that edits a value, by its path, where the two are named apart. */
const CONTROLS: readonly [RegExp, string][] = [[/^ac\.value$/, 'ac'], [/^size\.0$/, 'size'], [/^range\.(feet|miles)$/, 'range.distance'], [/^range\.kind$/, 'range'], [/^duration\.(kind|unit)$/, 'duration'], [/^weapon\.mastery\.ref$/, 'weapon.mastery'], [/^class\.ref$/, 'class']];
const controlOf = (path: string): string => CONTROLS.find(([p]) => p.test(path))?.[1] ?? path;

/** The set-1 entries that between them hold every input set 1 does: the two with the most, then one for each it still lacks. */
function plan(): { key: string; opened: Opened; changes: Change[] }[] {
  const input = (c: Change) => `${c.input}${c.to === undefined ? ' out' : ''}`;
  return Object.entries(set).flatMap(([type, ids]) => {
    const all = ids.map((id) => { const opened = openedOf(`${type}/${id}`); return { key: `${type}/${id}`, opened, changes: onePerInput(changesOf(opened, schemas, refs)) }; });
    const seen = new Set<string>();
    const picked: typeof all = [];
    for (;;) {
      const next = all.filter((a) => !picked.some((p) => p.key === a.key)).map((a) => ({ a, fresh: a.changes.filter((c) => !seen.has(input(c))) })).sort((x, y) => y.fresh.length - x.fresh.length)[0];
      if (!next || (next.fresh.length === 0 && picked.length >= 2)) return picked;
      picked.push({ ...next.a, changes: picked.length < 2 ? next.a.changes : next.fresh });
      for (const c of next.a.changes) seen.add(input(c));
    }
  });
}

/** Splits work on one entry into runs of at most `size`, each opened once. */
const inRuns = <T extends { changes: unknown[] }>(items: T[], size: number): T[] =>
  items.flatMap((item) => Array.from({ length: Math.ceil(item.changes.length / size) }, (_, i) => ({ ...item, changes: item.changes.slice(i * size, (i + 1) * size) })));

/** The SRD's glossary, each entry with the rules it gives a form, or why it gives none. */
function glossaryCoverage(): { entries: number; withRules: number; unread: string[]; map: Record<string, string[] | string> } {
  const ids = library.entries.filter((e) => e.type === 'glossary').map((e) => e.id).sort();
  const map = Object.fromEntries(ids.map((id) => [id, glossaryRules(id) ?? GLOSSARY_WITHOUT_RULES[id] ?? '']));
  return { entries: ids.length, withRules: Object.values(map).filter(Array.isArray).length, unread: ids.filter((id) => map[id] === ''), map };
}

/** The problems the broken rules brought, and those whose words name a field or a file rather than what a player would call it. */
function messagesOf(rows: { id: string; moved: string[] }[]): { distinct: number; naming: string[] } {
  const said = [...new Set(rows.flatMap((r) => r.moved.filter((m) => m.startsWith('problem + ')).map((m) => m.slice('problem + '.length))))];
  const CODE = /\b[a-z]+[A-Z]\w*|stats\.|\.md\b|pattern "|constant|NOT be valid|unknown key|\{dc:|\{atk:|\{dmg:|"any"|"oneOf"|equipment\/|its forms/;
  return { distinct: said.length, naming: said.filter((m) => CODE.test(m)) };
}

const started = Date.now();
const bench = await startBench();
const results: Record<string, unknown> = {};

if (wants('changes')) {
  const work = inRuns(plan(), 40);
  const runs = (await bench.over(work, async (page, { key, opened, changes }) => {
    await bench.open(page, opened);
    // A copy can open with more than the entry holds (a class's spells), so the first reading is after an edit too.
    await bench.edit(page, opened);
    const before = new Map<string, Reading>();
    for (const c of changes) if (!before.has(controlOf(c.path))) before.set(controlOf(c.path), (await page.evaluate(readPage(controlOf(c.path)))) as Reading);
    const out: { type: string; id: string; change: Change; moved: string[]; numbers?: { checked: number; wrong: WrongNumber[] } }[] = [];
    const type = key.split('/')[0]!;
    for (const change of changes) {
      const next = changed(opened, change.path, change.to);
      await bench.edit(page, next);
      const after = (await page.evaluate(readPage(controlOf(change.path)))) as Reading;
      // A creature's numbers are also worked out from the SRD's formulas, for every state whose stats can be read.
      const whole = type === 'creature' && change.to !== undefined ? ((await page.evaluate(readPage(undefined))) as Reading) : undefined;
      const numbers = whole && !whole.problems.some((p) => p.level === 'error' && !/^Name\b/.test(p.message)) ? creatureNumbers(next.entry.stats as CreatureStats, whole) : undefined;
      out.push({ type, id: key.split('/')[1]!, change, moved: moved(before.get(controlOf(change.path))!, after), ...(numbers && { numbers }) });
    }
    return out;
  })).flat();
  const rows = runs.map((r) => ({ ...r, moves: explain(RULES, r.type, r.change, r.moved) }));
  const unexplained = rows.flatMap((r) => r.moves.filter((m) => m.by.length === 0).map((m) => ({ type: r.type, id: r.id, path: r.change.path, moved: m.key })));
  const short = (v: unknown) => { const s = v === undefined ? undefined : typeof v === 'string' ? v : JSON.stringify(v); return s && s.length > 60 ? `${s.slice(0, 25)}…${s.slice(-25)}` : s; };
  results.changes = {
    count: rows.length,
    entries: Object.fromEntries(Object.keys(set).map((t) => [t, [...new Set(rows.filter((r) => r.type === t).map((r) => r.id))]])),
    byForm: Object.fromEntries(Object.keys(set).map((t) => { const of = rows.filter((r) => r.type === t); return [t, { changes: of.length, movedAnother: of.filter((r) => r.moves.some((m) => !m.by.includes('itself') && !m.by.includes('schema'))).length }]; })),
    unexplained,
    creatureNumbers: { states: rows.filter((r) => r.numbers).length, checked: rows.reduce((n, r) => n + (r.numbers?.checked ?? 0), 0), wrong: rows.flatMap((r) => (r.numbers?.wrong ?? []).map((w) => ({ id: r.id, path: r.change.path, ...w }))) },
    rules: ruleMoves(RULES, rows),
    rows: rows.map((r) => ({ entry: `${r.type}/${r.id}`, path: r.change.path, from: short(r.change.from), to: short(r.change.to) ?? 'taken out', moves: [...new Set(r.moves.filter((m) => m.by[0] !== 'itself').map((m) => `${m.key.replace(/^(percentile|chip|problem) ([+-]) .*/, '$1 $2').slice(0, 60)} (${m.by.join(', ') || 'unexplained'})`))] })),
  };
  if (pass) console.log(JSON.stringify({ unexplained: unexplained.slice(0, 80), numbers: (results.changes as { creatureNumbers: unknown }).creatureNumbers, still: (results.changes as { rules: { rule: string; changed: number; moved: number; still: string[] }[] }).rules.map((r) => ({ ...r, still: r.still.slice(0, 12) })) }, null, 1));
}

let testRows: { id: string; holds: boolean; moved: string[]; missing: string[]; extra: string[] }[] = [];
if (wants('tests')) {
  const tests = RULES.filter((r) => r.test);
  const keys = [...new Set(tests.map((r) => r.test!.from))].map((key) => ({ key, changes: tests.filter((r) => r.test!.from === key) }));
  testRows = (await bench.over(inRuns(keys, 12), async (page, { key, changes }) => {
    const opened = openedOf(key);
    await bench.open(page, opened);
    await bench.edit(page, opened);
    const before = (await page.evaluate(readPage(undefined))) as Reading;
    const out: typeof testRows = [];
    for (const rule of changes) {
      await bench.edit(page, rule.test!.set.reduce((o, [path, to]) => changed(o, path, to), opened));
      const after = moved(before, (await page.evaluate(readPage(undefined))) as Reading);
      out.push({ id: rule.id, moved: after.map((m) => m.slice(0, 200)), ...testHolds(rule, after) });
    }
    return out;
  })).flat();
  if (pass) for (const t of testRows) console.log(`${t.holds ? 'ok  ' : 'FAIL'} ${t.id} :: ${t.holds ? '' : `missing ${JSON.stringify(t.missing)} extra ${JSON.stringify(t.extra.map((e) => e.slice(0, 90)))}`} [${t.moved.map((m) => m.slice(0, 110)).join(' ; ')}]`);
}

if (wants('controls')) {
  results.controls = [...(await runControls(bench, openedOf)), ...(await runStarts(bench, openedOf))];
  if (pass) console.log(JSON.stringify(results.controls, null, 1));
}
const errors = bench.errors;
await bench.close();

const counts = Object.fromEntries(Object.keys(LIBRARY_BREAKS).map((key) => [key, { srd: countBreaks(key, library, true), homebrew: countBreaks(key, library, false) }]));
if (pass === undefined) {
  const previous = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as Record<string, unknown>) : {};
  const rules = RULES.map((r) => { const t = testRows.find((x) => x.id === r.id); return { ...r, test: r.test && { ...r.test, set: r.test.set.map(([path, to]) => [path, to ?? null]), saw: t?.moved ?? [], holds: t?.holds ?? false }, ...(r.library && { library: { predicate: r.library, ...counts[r.library] } }) }; });
  const tally = (of: typeof RULES) => Object.fromEntries(STATUSES.map((s) => [s, of.filter((r) => r.status === s).length]));
  writeFileSync(OUT, inLines({
    ...previous,
    lens: 'B. Rule coverage',
    round: Number(ROUND),
    commit: process.env.EVAL_COMMIT ?? execFileSync('git', ['rev-parse', '--short', 'origin/main'], { encoding: 'utf8' }).trim(),
    browser: 'Chromium, 1440px',
    status: { all: tally(RULES), ...Object.fromEntries(COMPONENTS.map((name, i) => [name, tally(RULES.filter((r) => r.component === i + 1))])) },
    tests: { count: testRows.length, hold: testRows.filter((t) => t.holds).length },
    messages: messagesOf(testRows),
    rules,
    library: counts,
    glossary: glossaryCoverage(),
    tables: TABLES,
    ...results,
    pageErrors: errors,
  }));
}
console.log(JSON.stringify({ rules: RULES.length, tests: testRows.length, failing: testRows.filter((t) => !t.holds).map((t) => t.id), errors, seconds: Math.round((Date.now() - started) / 1000) }));
