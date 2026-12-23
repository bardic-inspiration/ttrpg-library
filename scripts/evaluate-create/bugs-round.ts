// Puts the runs of lens A (issue #925) into one results file, the baseline a later round compares with.
//   RUNS=snapshots/evaluate OUT=tests/fixtures/create/bugs-round-1.json npx tsx scripts/evaluate-create/bugs-round.ts
// RUNS holds the scripts' own outputs: `plain-*.json`, `spell-*.json`, and `odd-*.json` (random-editor), `browser.json`, `slash.json`,
// `rebuild.json`, `grid.json`, `sweep.json`, `probes.json`, `tools.json`, and `findings.json`, the scores and findings written by hand.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RUNS = process.env.RUNS ?? 'snapshots/evaluate';
const read = <T>(name: string): T => JSON.parse(readFileSync(join(RUNS, name), 'utf8')) as T;
interface Random { type: string; alphabet: string; without: string[]; seeds: [number, number]; sequences: number; failing: number; serious: number; rules: Record<string, { sequences: number; seeds: number[]; examples: { seed: number; edits: string[]; saw: string }[] }> }

/** Shards of one random run as one: counts added up, and the shortest example of each break. */
function random(prefix: string) {
  const shards = readdirSync(RUNS).filter((f) => f.startsWith(prefix) && f.endsWith('.json')).map((f) => read<Random>(f)).sort((a, b) => a.seeds[0] - b.seeds[0]);
  const sum = (key: 'sequences' | 'failing' | 'serious') => shards.reduce((n, s) => n + s[key], 0);
  const rules: Record<string, { sequences: number; example?: { seed: number; edits: string[]; saw: string }; seeds: number[] }> = {};
  for (const shard of shards) {
    for (const [rule, r] of Object.entries(shard.rules)) {
      const at = (rules[rule] ??= { sequences: 0, seeds: [] });
      at.sequences += r.sequences;
      at.seeds = [...at.seeds, ...r.seeds].slice(0, 5);
      for (const e of r.examples) if (!at.example || e.edits.length < at.example.edits.length) at.example = e;
    }
  }
  return { type: shards[0]!.type, alphabet: shards[0]!.alphabet, without: shards[0]!.without, seeds: [shards[0]!.seeds[0], shards.at(-1)!.seeds[1]], sequences: sum('sequences'), broken: sum('serious'), brokenOrSpacing: sum('failing'), rules: Object.fromEntries(Object.entries(rules).sort(([, a], [, b]) => b.sequences - a.sequences)) };
}

const probes = (name: string) => {
  const rows = read<{ name: string; ok: boolean }[]>(name);
  return { cases: rows.length, held: rows.filter((r) => r.ok).length, rows };
};
const rebuild = read<{ diff: string[]; reloaded: string[]; failed?: string }[]>('rebuild.json');
const result = {
  lens: 'A (Bugs)',
  round: 1,
  issue: 925,
  commit: process.env.COMMIT ?? '5e561d8',
  set: 'tests/fixtures/create/set-1.json',
  ...read<object>('findings.json'),
  random: { editor: random('plain-'), editorSpellWithoutBreaks: random('spell-'), editorOddWithoutBreaks: random('odd-'), browser: read<object>('browser.json') },
  slashMenu: read<object>('slash.json'),
  rebuild: { fixtures: rebuild.length, same: rebuild.filter((r) => !r.failed && r.diff.length === 0).length, sameAfterReload: rebuild.filter((r) => !r.failed && r.reloaded.length === 0).length, rows: rebuild },
  grid: read<object>('grid.json'),
  sweep: read<object>('sweep.json'),
  probes: probes('probes.json'),
  tools: probes('tools.json'),
};
const out = process.env.OUT ?? 'tests/fixtures/create/bugs-round-1.json';
writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
console.log(`${out}: ${result.random.editor.broken} of ${result.random.editor.sequences} sequences broke a rule; ${result.rebuild.same} of ${result.rebuild.fixtures} rebuilds the same; probes ${result.probes.held} of ${result.probes.cases}, tools ${result.tools.held} of ${result.tools.cases}`);
