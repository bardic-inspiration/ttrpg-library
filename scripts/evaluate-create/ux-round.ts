// Puts the runs of lens E (issue #925) into one results file, the baseline a later round compares with.
//   ROUND=2 COMMIT=<sha> npx tsx scripts/evaluate-create/ux-round.ts
// RUNS holds the scripts' own outputs (`tasks.json`, `keyboard.json`, `reach.json`, `ux-probes.json`) and `ux-judged.json`, the scores, the
// verdict on each message, and whether each task's entry keeps the rules its goal calls for, all by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RUNS = process.env.RUNS ?? 'snapshots/evaluate';
const ROUND = Number(process.env.ROUND ?? 1);
const read = <T>(name: string): T => JSON.parse(readFileSync(join(RUNS, name), 'utf8')) as T;
interface Row { task: number; width: number; finished: boolean; interactions: number; detours: { interactions: number }[]; offScreen: string[]; cursorLost: string[]; rawSyntax: unknown[]; validator: { errors: string[]; warnings: string[] } }
const tasks = read<Row[]>('tasks.json');
const judged = read<{ taskSound: Record<string, boolean> }>('ux-judged.json');
const reach = read<Record<string, { lines: number; inView: number }>>('reach.json');
const probes = read<{ holds?: boolean }[]>('ux-probes.json');
/** Task 1.5 is a second route to task 1, kept as a row but left out of the counts. */
const ten = tasks.filter((t) => Number.isInteger(t.task));
const at = (width: number) => {
  const rows = ten.filter((t) => t.width === width);
  const sum = (of: (row: Row) => number) => rows.reduce((n, row) => n + of(row), 0);
  return {
    finished: sum((r) => Number(r.finished)),
    withoutCode: sum((r) => Number(r.finished && r.rawSyntax.length === 0)),
    valid: sum((r) => Number(r.finished && r.validator.errors.length === 0)),
    sound: sum((r) => Number(judged.taskSound[r.task])),
    interactions: sum((r) => r.interactions),
    inDetours: sum((r) => r.detours.reduce((n, d) => n + d.interactions, 0)),
    offScreen: sum((r) => r.offScreen.length),
    cursorLost: sum((r) => r.cursorLost.length),
  };
};
const summary = { tasks: { 1440: at(1440), 390: at(390) }, reach: Object.fromEntries(Object.entries(reach).map(([w, r]) => [w, `${r.inView} of ${r.lines}`])), probes: `${probes.filter((p) => p.holds).length} of ${probes.length} hold` };
const result = { lens: 'E (UI/UX)', round: ROUND, issue: 925, commit: process.env.COMMIT ?? '5e561d8', set: 'tests/fixtures/create/set-1.json', summary, ...judged, tasks, keyboard: read<object>('keyboard.json'), reach, probes };
const out = process.env.OUT ?? `tests/fixtures/create/ux-round-${ROUND}.json`;
writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
console.log(out, JSON.stringify(summary, null, 1));
