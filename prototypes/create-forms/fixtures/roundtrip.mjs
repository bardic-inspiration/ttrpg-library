// Loads each fixture into each form's own logic (the `class Component` script, run with a stand-in for the canvas's
// DCLogic), then compares what the form writes back with the fixture. Prints a fidelity table, and with --detail the
// lost and changed paths. Run from the repo root after build.mjs:
//   node prototypes/create-forms/fixtures/roundtrip.mjs [--detail] [--json <file>]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const here = path.dirname(new URL(import.meta.url).pathname);
const forms = { creature: 'Main.dc.html', spell: 'Spell.dc.html', item: 'Item.dc.html' };
const detail = process.argv.includes('--detail');
const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;

const STUB = `class DCLogic { constructor(p) { this.props = p || {}; }
  setState(u, cb) { Object.assign(this.state, typeof u === 'function' ? u(this.state) : u); if (cb) cb(); } }`;

const report = {};
for (const [type, file] of Object.entries(forms)) {
  const html = fs.readFileSync(path.join(here, '..', 'mockup', file), 'utf8');
  const script = /<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(html)[1];
  const ctx = vm.createContext({ console, setTimeout: () => 0, clearTimeout: () => 0 });
  vm.runInContext(STUB + '\n' + script + '\n;globalThis.__ = { Component, FIXTURES, roundTrip };', ctx);
  const { Component, FIXTURES, roundTrip } = ctx.__;
  report[type] = FIXTURES.map((f) => {
    const c = new Component({});
    c.flash = () => {};
    c.loadFixture(f.entry.id);
    const e = c.entry(), rt = roundTrip(f.entry, e), problems = c.problems(e);
    // What the form's suggestion would say for this entry, against the entry's real value.
    const st = f.entry.stats, guess = type === 'creature' ? ((c.estimate() || [])[1] ?? null) : type === 'spell' ? ((c.suggestLevel() || {}).level ?? null) : c.suggestRarity();
    const actual = type === 'creature' ? ({ 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' }[st.cr] || String(st.cr)) : type === 'spell' ? st.level : st.rarity;
    return { id: f.entry.id, name: f.entry.name, tag: f.tag, n: rt.n, pct: rt.pct, lost: rt.lost, changed: rt.changed, added: rt.added, problems, suggestion: { guess, actual } };
  });
}

for (const [type, rows] of Object.entries(report)) {
  const avg = Math.round(rows.reduce((a, r) => a + r.pct, 0) / rows.length);
  console.log(`\n${type} (mean ${avg}% kept)`);
  for (const r of rows) {
    console.log(`  ${String(r.pct).padStart(3)}%  ${String(r.n).padStart(4)} values  lost ${String(r.lost.length).padStart(3)}  changed ${String(r.changed.length).padStart(3)}  added ${String(r.added.length).padStart(3)}  ${r.problems.length ? r.problems.length + ' problems  ' : ''}suggests ${r.suggestion.guess ?? '—'} (is ${r.suggestion.actual})  ${r.name}`);
    if (detail) {
      r.lost.forEach((x) => console.log('        - ' + x));
      r.changed.forEach((x) => console.log('        ~ ' + x));
      r.added.forEach((x) => console.log('        + ' + x));
      r.problems.forEach((x) => console.log('        ! ' + x));
    }
  }
}
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(report, null, 2) + '\n');
