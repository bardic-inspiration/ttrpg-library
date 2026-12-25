// Lens E's keyboard run (issue #925): tasks 1 and 4 at 1440px with no pointer. Every control is reached by Tab from where focus is, and
// each step says how many Tabs it took, where focus was, and whether it was lost to the page (`npx tsx scripts/evaluate-create/keyboard.ts`).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { openLab, type EntryFile, type Form } from './driver.ts';

const lab = await openLab();
interface Step { step: string; tabs: number; focusWas: string; lost: boolean }
class Hands {
  readonly steps: Step[] = [];
  keys = 0;
  constructor(readonly form: Form) {}
  focus = (): Promise<string> => this.form.page.evaluate(() => {
    const el = document.activeElement;
    return !el || el === document.body ? 'the page' : (el.getAttribute('aria-label') ?? (el as HTMLInputElement).labels?.[0]?.textContent ?? el.textContent ?? '').trim().slice(0, 40);
  });
  /** Tabs forward until focus is on the control named `to`, at most 150 times. */
  async reach(to: string | RegExp, step = String(to)): Promise<void> {
    const focusWas = await this.focus();
    const at = async () => { const now = await this.focus(); return typeof to === 'string' ? now === to : to.test(now); };
    let tabs = 0;
    while (!(await at())) {
      if (tabs++ >= 150) throw new Error(`Tab never reached ${String(to)}`);
      await this.form.page.keyboard.press('Tab');
    }
    this.keys += tabs;
    this.steps.push({ step, tabs, focusWas, lost: focusWas === 'the page' && this.steps.length > 0 });
  }
  /** Past the site's shell, by the first link a Tab reaches. */
  async skip(): Promise<void> {
    await this.reach('Skip to content');
    await this.press('Enter');
  }
  async press(...keys: string[]): Promise<void> {
    for (const key of keys) { await this.form.page.keyboard.press(key); await this.form.page.waitForTimeout(80); this.keys += 1; }
  }
  async type(text: string): Promise<void> { await this.form.page.keyboard.type(text); await this.form.page.waitForTimeout(120); }
}
const runs: Record<string, { type: string; run(h: Hands): Promise<void> }> = {
  'task 1, damage typed': { type: 'creature', run: async (h) => {
    await h.skip(); await h.reach('Name'); await h.type('Cinder Hound');
    await h.reach('+ Trait'); await h.press('Enter');
    await h.reach('Name', 'trait name'); await h.type('Burning Hide');
    await h.reach('Uses per day'); await h.press('ArrowUp');
    await h.reach('Text'); await h.type('A creature that hits it with a melee attack takes 1d6 Fire damage.');
    await h.reach('Done'); await h.press('Enter');
    await h.reach('Summary', 'Summary box'); await h.type('A hound with a burning hide.');
    await h.reach('Author', 'Author box'); await h.type('Newcomer'); await h.press('Tab');
  } },
  'task 1, damage from /': { type: 'creature', run: async (h) => {
    await h.skip(); await h.reach('Name'); await h.type('Cinder Hound');
    await h.reach('+ Trait'); await h.press('Enter');
    await h.reach('Text'); await h.type('A creature that hits it takes /damage'); await h.press('ArrowDown', 'Enter');
    // The value’s form holds the cursor. Enter inserts the value, which an arrow selects and Enter opens again.
    await h.press('Enter'); await h.press('ArrowLeft', 'Enter');
    const box = await h.form.page.locator('.rte-menu--chip input').count();
    h.steps.push({ step: `open the value’s box: ${box ? 'opened' : 'didn’t open'}`, tabs: 0, focusWas: await h.focus(), lost: false });
  } },
  'task 4': { type: 'spell', run: async (h) => {
    await h.skip(); await h.reach('Name'); await h.type('Cinder Burst');
    await h.reach('Level'); await h.press('ArrowUp', 'ArrowUp');
    await h.reach('+ Area'); await h.press('Enter');
    await h.reach('Effect'); await h.type('/area sp'); await h.press('Enter', 'Enter');
    // The phrase opens its blanks in turn: the area as it starts, the save, then the damage as it starts.
    await h.press('Enter'); await h.type('dex'); await h.press('Enter', 'Enter');
    await h.reach('Using a Higher-Level Spell Slot'); await h.type('/high'); await h.press('Enter');
    // The phrase starts at the spell’s own die and level.
    await h.press('Enter', 'Enter', 'Enter');
    await h.reach('Summary', 'Summary box'); await h.type('A burst of cinders around a point.');
    await h.reach('Author', 'Author box'); await h.type('Newcomer'); await h.press('Tab');
  } },
};
const results: Record<string, unknown> = {};
await Promise.all(Object.entries(runs).map(async ([task, { type, run }]) => {
  const form = await lab.form(type, undefined, { author: '' });
  const hands = new Hands(form);
  let failed: string | undefined;
  try { await run(hands); } catch (e) { failed = (e as Error).message; }
  await form.page.waitForTimeout(300);
  const entry: EntryFile = await form.entry();
  results[task] = { finished: !failed, ...(failed && { failed }), keysBesidesTyping: hands.keys, steps: hands.steps, problems: await form.problems(), stats: type === 'creature' ? { traits: entry.stats.traits } : { effect: entry.stats.effect, higherLevels: entry.stats.higherLevels } };
}));
await lab.close();
const out = process.env.OUT ?? 'snapshots/evaluate/keyboard.json';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(results, null, 2) + '\n');
for (const [task, r] of Object.entries(results)) console.log(task, JSON.stringify(r));
