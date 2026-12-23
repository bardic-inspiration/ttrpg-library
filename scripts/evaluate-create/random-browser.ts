// Lens A's random edits in a real browser (issue #925): the sequences of `random.ts`, typed with the keyboard and mouse into a creature
// trait's text, where the menus, focus, the clipboard, and the sheet's own printing are the page's. After every edit it checks that the
// sheet prints what the editor shows, one menu is open at a time, and nothing threw; after each sequence, that `/` and `@` still open.
//   npx tsx scripts/evaluate-create/random-browser.ts     (`npm run build` first)
// SEED (1), COUNT (200), WITHOUT (edits left out, `Shift+Enter`), WORKERS (4), OUT (`snapshots/evaluate/random-browser.json`).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { openLab, type Form } from './driver.ts';
import { causeOf, edits, say, type Edit } from './random.ts';

const FIRST = Number(process.env.SEED ?? 1);
const COUNT = Number(process.env.COUNT ?? 200);
const WITHOUT = new Set((process.env.WITHOUT ?? '').split(',').filter(Boolean));
const CARD = 'traits.0';

/** What the editor shows, what the sheet prints under its card, the menus open, and where focus is. */
const LOOK = `(() => {
  const field = document.querySelector('[data-card-body="${CARD}"] .rte__content');
  const line = document.querySelector('[data-card-path="${CARD}"] > .page-line__content');
  const read = (el) => el.nodeType === 3 ? el.textContent : el.nodeType !== 1 ? '' : el.matches('svg') ? (el.getAttribute('aria-label') ?? '') : el.matches('button, .page-placeholder, .page-inline-note, .visually-hidden') ? '' : [...el.childNodes].map(read).join('');
  const active = document.activeElement;
  const panel = document.querySelector('.rte-menu--chip');
  return {
    shown: field ? read(field) : null,
    printed: line ? read(line) : '',
    menus: [...document.querySelectorAll('.rte-menu')].map((m) => m.querySelector('.rte-menu__title')?.textContent ?? 'Format'),
    focus: !field ? 'no editor' : field.contains(active) || active === field ? 'editor' : panel?.contains(active) ? 'panel' : active?.tagName + '.' + active?.className,
  };
})()`;
interface Look { shown: string | null; printed: string; menus: string[]; focus: string }

async function play(form: Form, edit: Edit): Promise<void> {
  const { page } = form;
  const keys = page.keyboard;
  if (await page.locator('.rte-menu--chip').count()) await keys.press('Escape');
  const field = page.locator(`[data-card-body="${CARD}"] .rte__content`).first();
  switch (edit.do) {
    case 'type': return keys.type(edit.text);
    case 'key':
      for (let i = 0; i < (edit.times ?? 1); i++) await keys.press([...(edit.mods ?? []), edit.key].join('+'));
      return;
    case 'caret': {
      await keys.press('Control+Home');
      const length = (await field.innerText()).length;
      for (let i = 0; i < Math.min(60, Math.round(edit.at * length)); i++) await keys.press('ArrowRight');
      return;
    }
    case 'select': {
      const length = (await field.innerText()).length;
      const [a, b] = [edit.from, edit.to].sort((x, y) => x - y) as [number, number];
      await keys.press('Control+Home');
      for (let i = 0; i < Math.min(60, Math.round(a * length)); i++) await keys.press('ArrowRight');
      for (let i = 0; i < Math.min(60, Math.round((b - a) * length)); i++) await keys.press('Shift+ArrowRight');
      return;
    }
    case 'insert':
      await keys.type(` ${edit.trigger}${edit.query}`);
      if (await page.locator('.rte-menu [role=option]').count()) await keys.press('Enter');
      if (await page.locator('.rte-menu--chip').count()) await keys.press('Escape');
      return;
    case 'abandon':
      await keys.type(` ${edit.trigger}`);
      return keys.press('Escape');
    case 'chip': {
      const chip = field.locator('.rte-chip').nth(edit.nth);
      if (!(await chip.count())) return;
      if (edit.how === 'remove') return chip.locator('.rte-chip__remove').click({ timeout: 1500 });
      await chip.locator('.rte-chip__words').click({ timeout: 1500 });
      if (!(await page.locator('.rte-menu--chip').count())) return;
      return keys.press(edit.how === 'fill' ? 'Enter' : 'Escape');
    }
    case 'cut': return keys.press('Control+x');
    case 'copy': return keys.press('Control+c');
    case 'paste': return keys.press('Control+v');
    case 'reopen': {
      await form.done();
      await (await form.openCard(CARD)).locator('.rte__content').first().click();
    }
  }
}

/** The causes only the creature sheet has, then those of the text itself. */
const cause = (stored: string, printed: string): string =>
  /slot:[a-z-]+:/.test(printed) ? 'unfilled-slot' : /^\s*(?:- |\d+\. |\| )/.test(stored) ? 'list-or-table-first' : causeOf(stored, printed);

const lab = await openLab();
const found: Record<string, { sequences: number; examples: { seed: number; step: number; after: string[]; saw: string }[] }> = {};
let next = FIRST;
let played = 0;
let failing = 0;
const work = async () => {
  let form = await lab.form('creature');
  while (next < FIRST + COUNT) {
    const seed = next++;
    const list = edits(seed, 18).filter((edit) => !WITHOUT.has(say(edit)));
    const seen = new Set<string>();
    const note = (rule: string, step: number, saw: string) => {
      if (seen.has(rule)) return;
      seen.add(rule);
      const entry = (found[rule] ??= { sequences: 0, examples: [] });
      entry.sequences++;
      if (entry.examples.length < 4) entry.examples.push({ seed, step, after: list.slice(Math.max(0, step - 5), step + 1).map(say), saw: saw.slice(0, 400) });
    };
    try {
      await form.press('+ Traits', form.sheet());
      await form.fill('Name', 'Trait', await form.openCard(CARD));
      await form.card(CARD).locator('.rte__content').first().click();
      const flat = (text: string) => text.replace(/\s/g, '');
      for (const [step, edit] of list.entries()) {
        await play(form, edit);
        // Tab leaves the field, as it should; the next edit goes back to it. ProseMirror reads a paste through a box of its own.
        if (edit.do === 'paste') await form.page.waitForTimeout(60);
        if (edit.do === 'key' && edit.key === 'Tab' && !(await form.page.locator('.rte-menu--chip').count())) await form.card(CARD).locator('.rte__content').first().focus();
        const look = (await form.page.evaluate(LOOK)) as Look;
        const stored = (JSON.parse((await form.page.locator('.create-json').first().textContent())!) as { stats: { traits?: { text?: string }[] } }).stats.traits?.[0]?.text ?? '';
        if (look.shown === null) { note('card-closed', step, 'the card closed under the edit'); break; }
        const printed = flat(look.printed).replace(/^Trait\./, '');
        const shown = flat(look.shown);
        // The chip shows a slot's label; the sheet prints it in brackets.
        if (printed.replace(/[‹›]/g, '') !== shown.replace(/[‹›]/g, '')) note(`prints-other-text/${cause(stored, look.printed)}`, step, `shows ${JSON.stringify(look.shown)}, prints ${JSON.stringify(look.printed)}, stored ${JSON.stringify(stored)}`);
        if (/[{}\\]|undefined|NaN/.test(look.printed)) note(`prints-raw-syntax/${cause(stored, look.printed)}`, step, look.printed);
        if (look.menus.length > 1) note('two-menus', step, look.menus.join(' + '));
        if (look.focus !== 'editor' && look.focus !== 'panel') note('focus-lost', step, look.focus);
        if (form.errors.length) note('error', step, form.errors.splice(0).join(' | '));
      }
      if (await form.page.locator('.rte-menu--chip').count()) await form.page.keyboard.press('Escape');
      for (const trigger of ['/', '@']) {
        await form.page.keyboard.press('ArrowRight');
        await form.page.keyboard.type(` ${trigger}`);
        const look = (await form.page.evaluate(LOOK)) as Look;
        if (!look.menus.some((m) => m === 'Insert' || m === 'Link to the library')) note('menu-stuck', list.length, `after " ${trigger}": focus on ${look.focus}, shows ${JSON.stringify(look.shown)}`);
        await form.page.keyboard.press('Escape');
        await form.page.keyboard.press('Backspace');
        await form.page.keyboard.press('Backspace');
      }
      await form.openCard(CARD);
      // The caret is still in the text, so a press on Remove is one an author could make here.
      const remove = form.page.locator('.page-editor-card__actions').getByRole('button', { name: 'Remove', exact: true });
      await remove.click();
      await form.page.waitForTimeout(80);
      if (await form.card(CARD).count()) {
        note('press-lost', list.length, 'the first press on Remove did nothing');
        await remove.click();
      }
    } catch (error) {
      note('stuck', -1, String(error).split('\n').slice(0, 3).join(' '));
      await form.close();
      form = await lab.form('creature');
    }
    played++;
    if (seen.size) failing++;
  }
  await form.close();
};
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 4) }, work));
await lab.close();
const report = { seeds: [FIRST, FIRST + COUNT - 1], sequences: played, failing, without: [...WITHOUT], rules: found };
const out = process.env.OUT ?? 'snapshots/evaluate/random-browser.json';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ ...report, rules: Object.fromEntries(Object.entries(found).map(([rule, { sequences }]) => [rule, sequences])) }));
