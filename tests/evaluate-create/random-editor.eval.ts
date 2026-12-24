// @vitest-environment happy-dom
// Lens A's random edits (`tests/support/random-editor.ts`) over thousands of seeds, with each break shrunk to the edits that cause it.
// `npm test` runs a few fixed seeds (`tests/site/create/random-editor.test.ts`).
//   npx vitest run --config tests/evaluate-create/vitest.config.ts random-editor
// SEED (first seed, 1), COUNT (sequences, 500), ALPHABET (`plain` or `odd`), TYPE (`creature` or `spell`), OUT (a JSON report).
// Run it four times at once with SEED=1, 501, … to cover 2,000. A replay is SEED=<the seed printed> COUNT=1.
import { expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { edits, say, shrink } from '#scripts/evaluate-create/random.ts';
import { ALPHABET, realError, run, TYPE } from '../support/random-editor.ts';

const FIRST = Number(process.env.SEED ?? 1);
const COUNT = Number(process.env.COUNT ?? 500);
const OUT = process.env.OUT;
/** Edits to leave out, as `say` words them and separated by commas, so one known bug doesn't hide the rest: WITHOUT=Shift+Enter. */
const WITHOUT = new Set((process.env.WITHOUT ?? '').split(',').filter(Boolean));

const EXAMPLES = Number(process.env.EXAMPLES ?? 6);
it('holds its rules through random edits', async () => {
  const rulesBroken: Record<string, { sequences: number; seeds: number[]; tries?: number; examples: { seed: number; edits: string[]; saw: string }[] }> = {};
  let failing = 0;
  /** Sequences that broke something other than where blank space sits. */
  let serious = 0;
  for (let seed = FIRST; seed < FIRST + COUNT; seed++) {
    if (process.env.TRACE) writeFileSync(process.env.TRACE, `${seed} ${Math.round(process.memoryUsage().rss / 1e6)}MB\n`, { flag: 'a' });
    const list = edits(seed, undefined, ALPHABET).filter((edit) => !WITHOUT.has(say(edit)));
    const found = await run(list);
    if (Object.keys(found).length) failing++;
    if (Object.keys(found).some((rule) => rule !== 'resave-moves-space')) serious++;
    for (const [rule, { step }] of Object.entries(found)) {
      const entry = (rulesBroken[rule] ??= { sequences: 0, seeds: [], examples: [] });
      entry.sequences++;
      if (entry.seeds.length < 40) entry.seeds.push(seed);
      if (entry.examples.length < EXAMPLES && (entry.tries = (entry.tries ?? 0) + 1) <= EXAMPLES * 4) {
        const small = await shrink(list.slice(0, step + 1), async (l) => rule in (await run(l)));
        const words = small.map(say);
        // Each kind of sequence once: two that differ only in what was typed are one cause.
        if (!entry.examples.some((e) => e.edits.map((w) => w.split(' ')[0]).join() === words.map((w) => w.split(' ')[0]).join())) {
          entry.examples.push({ seed, edits: words, saw: (await run(small))[rule]?.saw ?? 'gone once shrunk' });
        }
      }
    }
  }
  const report = { type: TYPE, alphabet: ALPHABET, without: [...WITHOUT], seeds: [FIRST, FIRST + COUNT - 1], sequences: COUNT, failing, serious, rules: rulesBroken };
  if (OUT) {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n');
  }
  console.log(JSON.stringify(report, null, 1));
  console.error = realError;
  expect(Object.keys(rulesBroken), `${failing} of ${COUNT} sequences broke a rule`).toEqual([]);
}, 1_800_000);
