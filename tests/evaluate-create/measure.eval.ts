// A test aid for the create forms' /evaluate rounds (docs/site/create.md#round-trip), not an npm script. It lives under tests/ because it
// imports site code, which scripts/ may not:
// `EVAL_OUT=out.json npx vitest run --config tests/evaluate-create/vitest.config.ts` measures the forms over set 1 and the SRD corpus
// and writes the numbers a round scores from (default `snapshots/evaluate/round-1.json`). It runs under vitest because the forms import CSS.
import { it } from 'vitest';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { balance, estimateCr, estimateRarity, estimateSpellLevel } from '#rulesets/dnd-5e-2024/balance.ts';
import { calibrate } from '#rulesets/dnd-5e-2024/calibrate.ts';
import { itemHints, spellHints } from '#rulesets/dnd-5e-2024/hints.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { LinkedEntry } from '#rulesets/module.ts';
import type { CreatureStats, ItemStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { stringsIn } from '#lib/check/text.ts';
import { creatureChips, type Row } from '#site/lib/create/suggestions.ts';
import { CREATURE_TOKENS, refInsertable } from '#site/lib/create/editor-support.ts';
import { loadEntries, type Entry } from '#site/lib/data/library.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { lostPaths, roundTripLoss } from '#site/lib/create/problems.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';

const RULESET = 'dnd-5e-2024';
const ROOT = process.cwd();
const out = process.env.EVAL_OUT ?? 'snapshots/evaluate/round-1.json';
it('measures the create forms', () => {
const readJson = <T>(...p: string[]): T => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8')) as T;
const library = (type: string): Entry[] =>
  readdirSync(join(ROOT, 'content', RULESET, type)).filter((f) => f.endsWith('.json')).map((f) => readJson<Entry>('content', RULESET, type, f));
const setFile = process.env.EVAL_SET ?? 'tests/fixtures/create/set-1.json';
const set = readJson<{ ids: Record<string, string[]> }>(...setFile.split('/'));
const fixtures = Object.entries(set.ids).flatMap(([type, ids]) => ids.map((id) => ({ type, id, entry: readJson<Entry>('content', RULESET, type, `${id}.json`) })));
const all = Object.fromEntries(['creature', 'spell', 'item'].map((t) => [t, library(t)]));
const srd = (type: string): Entry[] => all[type]!.filter((e) => e.author === 'publisher');
const pct = (n: number, d: number): number => (d === 0 ? 100 : Math.round((n / d) * 1000) / 10);

// Share of an entry's stats leaves that are prose (a string over 40 characters or holding a token) against all leaves.
function leaves(value: unknown, acc = { prose: 0, total: 0 }): { prose: number; total: number } {
  if (Array.isArray(value)) value.forEach((v) => leaves(v, acc));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => leaves(v, acc));
  else {
    acc.total += 1;
    if (typeof value === 'string' && (value.length > 40 || /\{[^{}]+\}/.test(value))) acc.prose += 1;
  }
  return acc;
}
// Share of the entry's characters that are prose: what the prototype called "share of the content that is prose".
function proseChars(entry: Entry): number {
  const text = (v: unknown): number => (typeof v === 'string' ? v.length : Array.isArray(v) ? v.reduce((n: number, x) => n + text(x), 0) : v && typeof v === 'object' ? Object.values(v).reduce((n: number, x) => n + text(x), 0) : String(v ?? '').length);
  const prose = stringsIn(entry.stats, 'stats').filter(({ text: t }) => t.length > 40 || /\{[^{}]+\}/.test(t)).reduce((n, s) => n + s.text.length, 0) + String(entry.description ?? '').length;
  return pct(prose, text(entry.stats) + String(entry.description ?? '').length);
}

const linked = ['creature', 'spell', 'item'].flatMap((t) => all[t]!) as unknown as LinkedEntry[];
const rows = Object.fromEntries(['creature', 'spell', 'item'].map((t) => [t, calibrate(t, linked)!.rows as Row[]]));
const spellLevels = new Map(srd('spell').map((s) => [`spell/${s.id}`, (s.stats as SpellStats).level]));
const crs = balance.creature.map((r) => r.cr);
const rarities = balance.item.map((r) => r.rarity as string);

// 1. Round trip, per fixture.
const roundTrip = fixtures.map(({ type, id, entry }) => {
  const form = forms[type]!;
  const lost = roundTripLoss(entry, form).map((i) => i.message);
  const total = lostPaths(entry.stats, {}).length || 1;
  const { prose, total: leafCount } = leaves(entry.stats);
  return { type, id, lost, keptPct: pct(Math.max(0, leafCount - lost.length), leafCount), leaves: leafCount, proseLeaves: prose, proseCharsPct: proseChars(entry), _t: total };
}).map(({ _t, ...r }) => r);
const byType = (type: string) => roundTrip.filter((r) => r.type === type);
const mean = (xs: number[]): number => Math.round((xs.reduce((a, b) => a + b, 0) / (xs.length || 1)) * 10) / 10;

// 2. Token coverage.
const rules = loadRules();
const lookups = lookupEntries(rules.filter((r) => r.ruleset === RULESET));
const records = loadEntries(rules).map(({ entry: e }) => e).filter((e) => e.ruleset === RULESET).map((e) => ({ type: e.type, id: e.id, name: e.name }));
const kinds = new Set(CREATURE_TOKENS.map((t) => t.body.replace(/[:=].*$/, '')));
const producible = (body: string): boolean => (body.startsWith('ref:') ? refInsertable(body, records, lookups) : kinds.has(body.replace(/[:=].*$/, '')));
const tokens = fixtures.flatMap(({ type, entry }) =>
  [...stringsIn(entry.stats, 'stats'), ...stringsIn(entry.description ?? '', 'description')].flatMap(({ text }) => [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => ({ type, body: m[1]! }))),
);
const tokenCoverage = Object.fromEntries(['creature', 'spell', 'item', 'all'].map((t) => {
  const own = t === 'all' ? tokens : tokens.filter((x) => x.type === t);
  return [t, { tokens: own.length, insertable: own.filter((x) => producible(x.body)).length, pct: pct(own.filter((x) => producible(x.body)).length, own.length), missing: own.filter((x) => !producible(x.body)).map((x) => x.body) }];
}));

// 3. Suggestion accuracy on the fixtures, and over the SRD corpus.
const crStep = (cr: number): number => crs.indexOf(cr);
const crAcc = (entries: Entry[]) => {
  let exact = 0, within = 0;
  const flagged: string[] = [], chipped: string[] = [];
  for (const e of entries) {
    const s = e.stats as CreatureStats;
    const est = estimateCr(s, balance, tables);
    const d = Math.abs(crStep(est.cr) - crStep(s.cr));
    if (d === 0) exact++;
    if (d <= 1) within++;
    if (est.flags.length) flagged.push(e.id);
    if (creatureChips(s, balance, tables).length) chipped.push(e.id);
  }
  return { n: entries.length, exactPct: pct(exact, entries.length), within1Pct: pct(within, entries.length), flagged: flagged.length, flaggedPct: pct(flagged.length, entries.length), chipPct: pct(chipped.length, entries.length), chipped };
};
const spellAcc = (entries: Entry[]) => {
  let n = 0, exact = 0, within = 0, none = 0;
  for (const e of entries) {
    const level = estimateSpellLevel(spellHints(e.stats as SpellStats), balance);
    if (level === null) { none++; continue; }
    n++;
    const d = Math.abs(level - (e.stats as SpellStats).level);
    if (d === 0) exact++;
    if (d <= 1) within++;
  }
  return { n, noEstimate: none, exactPct: pct(exact, n), within1Pct: pct(within, n) };
};
const itemAcc = (entries: Entry[]) => {
  let n = 0, exact = 0, within = 0;
  for (const e of entries) {
    const s = e.stats as ItemStats;
    if (s.rarity === 'artifact' || s.rarity === 'varies') continue;
    n++;
    const { rarity } = estimateRarity(s, itemHints(s), balance, (ref) => spellLevels.get(ref));
    const d = Math.abs(rarities.indexOf(rarity) - rarities.indexOf(s.rarity));
    if (d === 0) exact++;
    if (d <= 1) within++;
  }
  return { n, exactPct: pct(exact, n), within1Pct: pct(within, n) };
};
const fx = (type: string) => fixtures.filter((f) => f.type === type).map((f) => f.entry);
const strip = <T extends { chipped?: string[] }>(x: T) => ({ ...x, chipped: undefined });
const suggestions = {
  fixtures: { creature: strip(crAcc(fx('creature'))), spell: spellAcc(fx('spell')), item: itemAcc(fx('item')) },
  srd: { creature: strip(crAcc(srd('creature'))), spell: spellAcc(srd('spell')), item: itemAcc(srd('item')) },
};

const result = {
  commit: process.env.EVAL_COMMIT ?? '',
  set: setFile,
  roundTrip: {
    perFixture: roundTrip,
    mean: Object.fromEntries(['creature', 'spell', 'item'].map((t) => [t, mean(byType(t).map((r) => r.keptPct))])),
    lossless: Object.fromEntries(['creature', 'spell', 'item'].map((t) => [t, `${byType(t).filter((r) => r.lost.length === 0).length} of ${byType(t).length}`])),
    proseShare: Object.fromEntries(['creature', 'spell', 'item'].map((t) => [t, mean(byType(t).map((r) => r.proseCharsPct))])),
    proseLeafShare: Object.fromEntries(['creature', 'spell', 'item'].map((t) => [t, pct(byType(t).reduce((n, r) => n + r.proseLeaves, 0), byType(t).reduce((n, r) => n + r.leaves, 0))])),
    wholeLibraryLoses: Object.fromEntries(['creature', 'spell', 'item'].map((t) => [t, all[t]!.filter((e) => roundTripLoss(e, forms[t]!).length > 0).map((e) => e.id)])),
  },
  tokenCoverage,
  suggestions,
};
mkdirSync(dirname(join(ROOT, out)), { recursive: true });
writeFileSync(join(ROOT, out), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ mean: result.roundTrip.mean, lossless: result.roundTrip.lossless, proseShare: result.roundTrip.proseShare, tokens: Object.fromEntries(Object.entries(tokenCoverage).map(([k, v]) => [k, `${v.insertable}/${v.tokens}`])), suggestions }, null, 1));
}, 300_000);
