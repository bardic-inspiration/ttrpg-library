// Runs one-off cases against the built create pages (issue #925): what an author does, what should be true after, and what the page did.
// `probes.ts` and `tools.ts` hold the cases. ONLY (names, comma-separated), WORKERS (4), and OUT choose what runs and where it's written.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { openLab, type Form, type Lab } from './driver.ts';

export interface Probe {
  name: string;
  type: string;
  from?: string;
  width?: number;
  /** The guest's name; `''` for a first visit. */
  author?: string;
  expect: string;
  /** Does it, and returns what it saw; `ok` says whether that's what was expected. */
  run: (form: Form, lab: Lab) => Promise<{ ok: boolean; saw: string }>;
}

export async function runProbes(probes: readonly Probe[], defaultOut: string): Promise<void> {
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
  const queue = probes.filter((p) => only.length === 0 || only.some((o) => p.name.includes(o)));
  const order = queue.map((p) => p.name);
  const lab = await openLab();
  const results: Record<string, unknown>[] = [];
  const work = async () => {
    for (let probe = queue.shift(); probe; probe = queue.shift()) {
      const form = await lab.form(probe.type, probe.from, { ...(probe.width && { width: probe.width, phone: probe.width < 500 }), ...(probe.author !== undefined && { author: probe.author }) });
      let result: { ok: boolean; saw: string };
      try {
        result = await probe.run(form, lab);
      } catch (error) {
        result = { ok: false, saw: `the steps stopped: ${String(error).split('\n').slice(0, 3).join(' ').slice(0, 300)}` };
      }
      results.push({ name: probe.name, form: probe.type, expect: probe.expect, ...result, ...(form.errors.length && { errors: form.errors }) });
      await form.close();
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 4) }, work));
  await lab.close();
  results.sort((a, b) => order.indexOf(String(a.name)) - order.indexOf(String(b.name)));
  const out = process.env.OUT ?? defaultOut;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(results, null, 2) + '\n');
  for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}: ${r.saw}${r.errors ? ` ERRORS ${JSON.stringify(r.errors)}` : ''}`);
}
