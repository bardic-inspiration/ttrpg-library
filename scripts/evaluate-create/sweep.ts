// Lens A's sweep of every control (issue #925): on a copy of each form's most complex set-1 entry, opens every card and gives every box,
// number, list, and chip in it odd values, then undoes them. Nothing raw may print, nothing may throw, a number stays in its range, and
// Undo must bring back the exact entry (a class's, subclass's, or species' own parts aren't in that comparison). A chip turned off and on again must give back what it held.
//   npx tsx scripts/evaluate-create/sweep.ts           (`npm run build` first)
// ONLY (types), WORKERS (4), OUT (`snapshots/evaluate/sweep.json`).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Locator } from 'playwright';
import { RAW_SYNTAX, openLab, type Form } from './driver.ts';
import { differences } from './rebuild.ts';

const COPIES: Record<string, string> = { condition: 'fading', feat: 'grappler', background: 'feychild', equipment: 'hooked-glaive', species: 'human', subclass: 'champion', class: 'warlock', spell: 'summon-dragon', item: 'wand-of-fireballs', creature: 'adult-bronze-dragon' };
const LONG = 'Extraordinarily '.repeat(20).trim();
const TEXTS: [string, string][] = [['cleared', ''], ['very long', LONG], ['symbols', 'A {b} *c* |d| \\e <i>f</i> 😀 "g"']];
const NUMBERS: [string, string][] = [['zero', '0'], ['negative', '-5'], ['huge', '99999'], ['a word', 'many'], ['a fraction', '2.7'], ['nothing', '']];

interface Finding { type: string; path: string; label: string; value: string; what: string }
const findings: Finding[] = [];
const counts: Record<string, number> = {};
const lab = await openLab();
const whole = async (form: Form) => { const { name, summary, description, stats } = await form.entry(); return { name, summary, description, stats }; };
const same = (a: unknown, b: unknown) => [...new Set([...differences(a, b), ...differences(b, a)])];

async function sweep(type: string): Promise<void> {
  let form = await lab.form(type, COPIES[type]);
  const start = async () => { await form.page.waitForTimeout(350); };
  await start();
  const paths = ['', ...new Set((await form.page.locator('[data-card-path]').evaluateAll((all) => all.map((e) => e.getAttribute('data-card-path') ?? ''))).filter((p) => p !== ''))];
  // Three of a kind are enough: a class has twenty features.
  const kinds = new Map<string, number>();
  const cards = paths.filter((p) => { const kind = p.replace(/\d+/g, 'n'); const n = kinds.get(kind) ?? 0; kinds.set(kind, n + 1); return n < 1; });
  for (const path of cards) {
    const within = async (): Promise<Locator> => (path === '' ? form.page.locator('.page-form') : form.openCard(path));
    const selector = 'input:not([type=hidden]):not([readonly]), textarea, select, [role=spinbutton], button[aria-pressed]';
    const list = async () => (await within()).locator(selector).locator('visible=true');
    let controls: { tag: string; label: string; path: string; combo: boolean }[];
    try {
      controls = await (await list()).evaluateAll((all) => all.map((e) => ({
        tag: e.getAttribute('role') === 'spinbutton' ? 'number' : e.tagName.toLowerCase(),
        label: (e.getAttribute('aria-label') ?? e.closest('label')?.textContent ?? e.textContent ?? '').trim(),
        path: e.closest('[data-control-path]')?.getAttribute('data-control-path') ?? '',
        combo: e.getAttribute('role') === 'combobox' || e.getAttribute('type') === 'number',
      })));
    } catch (error) { findings.push({ type, path, label: 'card', value: '', what: `didn’t open: ${String(error).split('\n')[0]}` }); continue; }
    const shapes = new Set<string>();
    for (const [i, control] of controls.entries()) {
      // One of each repeated kind: a class's table has a hundred cells.
      const shape = `${control.tag}:${control.path.replace(/\d+/g, 'n')}:${control.label.replace(/\d+/g, 'n')}`;
      if (shapes.has(shape) || control.combo) continue;
      shapes.add(shape);
      const at = async () => (await list()).nth(i);
      const tries: [string, string][] = control.tag === 'number' ? NUMBERS : control.tag === 'button' ? [['off and on', '']] : control.tag === 'select' ? [['the last choice', ''], ['the first choice', '']] : TEXTS;
      for (const [name, value] of tries) {
        counts[control.tag] = (counts[control.tag] ?? 0) + 1;
        const note = (what: string) => findings.push({ type, path: control.path || path, label: control.label, value: name, what });
        try {
          const before = await whole(form);
          const rawBefore = RAW_SYNTAX.test(await form.sheetText());
          const el = await at();
          if (control.tag === 'number') {
            await el.focus();
            await form.page.keyboard.press('Enter');
            await form.page.keyboard.press('Control+a');
            if (value) await form.page.keyboard.type(value); else await form.page.keyboard.press('Backspace');
            await form.page.keyboard.press('Enter');
          } else if (control.tag === 'button') {
            await el.click();
            await form.page.waitForTimeout(30);
            // Turning it on can move it or reword it ("Unlock"), so it's found again by its place, then by its words.
            const now = (await list()).nth(i);
            const words = (e: Locator) => e.evaluate((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').replace(/^(?:Unl|L)ock /, '').replace(/^(Level \d+).*/, '$1').replace(/^Save .*/, 'Save'));
            const wanted = control.label.replace(/^(?:Unl|L)ock /, '').replace(/^(Level \d+).*/, '$1').replace(/^Save .*/, 'Save');
            await ((await now.count()) && (await words(now)) === wanted ? now : (await within()).locator(`[data-control-path="${control.path}"]`).getByRole('button', { name: control.label, exact: true }).first()).click();
          } else if (control.tag === 'select') {
            // The choice before may have taken this list away.
            if ((await el.evaluate((e) => e.tagName)) !== 'SELECT') continue;
            const options = await el.locator('option').evaluateAll((all) => all.map((o) => (o as unknown as { value: string }).value));
            await el.selectOption(options.at(name === 'the last choice' ? -1 : 0)!);
          } else {
            await el.fill(value);
            // Some boxes take what was typed only as focus leaves.
            await el.blur();
          }
          await form.page.waitForTimeout(40);
          const after = await whole(form);
          const text = await form.sheetText();
          if (value !== TEXTS[2]![1]) {
            const raw = RAW_SYNTAX.exec(text);
            if (raw && !rawBefore) note(`the sheet reads ${JSON.stringify(text.slice(Math.max(0, raw.index - 25), raw.index + 35))}`);
          }
          const stored = JSON.stringify(after);
          if (/null/.test(JSON.stringify(after.stats)) && !/null/.test(JSON.stringify(before.stats))) note('the entry holds null');
          if (control.tag === 'number' && differences(before, after).some((d) => /→ (?:-?\d+\.7|-5)$/.test(d))) note(`stored as typed, ${(await form.problems()).some((p) => /integer|multiple|whole/.test(p)) ? 'with a problem' : 'with no problem shown'}: ${differences(before, after)[0]}`);
          if (control.tag === 'button') {
            // What's back in another place in its list is back.
            const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map((x) => JSON.stringify(sorted(x))).sort() : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'prerequisite' ? '' : sorted(x)])) : v);
            const lost = same(sorted(before), sorted(after)).length ? same(before, after) : [];
            if (lost.length) note(`gives ${lost.slice(0, 2).join(', ').slice(0, 260)}`);
          }
          if (form.errors.length) note(form.errors.splice(0).join(' | '));
          // Undo: as many steps as the edit took.
          if (stored !== JSON.stringify(before)) {
            // A tall card can lie over the header, so it closes first.
            await form.done();
            const undo = form.page.getByRole('button', { name: 'Undo', exact: true });
            let left = same(before, await whole(form));
            for (let n = 0; n < 3 && left.length && (await undo.isEnabled()); n++) { await undo.click(); left = same(before, await whole(form)); }
            if (left.length) note(`Undo leaves ${left.slice(0, 2).join(', ').slice(0, 240)}`);
          }
          // An undone edit starts the next step afresh, so no wait is needed between them.
        } catch (error) {
          // An edit can take its own control away (a list that becomes a box); the next try starts from a fresh page.
          if (/Timeout/.test(String(error))) counts['control gone'] = (counts['control gone'] ?? 0) + 1;
          else note(`stopped: ${String(error).split('\n')[0]!.slice(0, 180)}`);
          await form.close();
          form = await lab.form(type, COPIES[type]);
          await start();
        }
      }
    }
    await form.done();
  }
  await form.close();
}

const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
const queue = ['class', 'creature', 'spell', 'item', 'subclass', 'species', 'equipment', 'background', 'feat', 'condition'].filter((t) => only.length === 0 || only.includes(t));
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 4) }, async () => { for (let type = queue.shift(); type; type = queue.shift()) await sweep(type); }));
await lab.close();
const report = { tried: counts, findings };
const out = process.env.OUT ?? 'snapshots/evaluate/sweep.json';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(counts));
for (const f of findings) console.log(`${f.type} · ${f.path} · ${f.label} · ${f.value}: ${f.what}`);
