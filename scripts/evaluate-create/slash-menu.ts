// Lens A's `/` matrix (issue #925): every item `/` offers in every form, put in at the start, middle, and end of a sentence, in a list
// item, and in a table cell, then taken out in one of six ways, after which `/` and `@` are typed again. All the items that differ
// between forms run in all; the ones every form shares run in full in one form and at one place in the rest.
//   npx tsx scripts/evaluate-create/slash-menu.ts      (`npm run build` first)
// ONLY (types), WORKERS (4), OUT (`snapshots/evaluate/slash-menu.json`).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { openLab, type Form } from './driver.ts';

/** A prose field of each form, opened from a blank page, and where the entry keeps it. */
const FIELDS: Record<string, { label: string; open?: (form: Form) => Promise<unknown>; text: (stats: Record<string, any>) => string | undefined }> = {
  creature: { label: 'Text', open: async (f) => { await f.press('+ Trait', f.sheet()); await f.openCard('traits.0'); }, text: (s) => s.traits?.[0]?.text },
  spell: { label: 'Effect', text: (s) => s.effect },
  item: { label: 'Effect', text: (s) => s.effect },
  equipment: { label: 'Rules text', text: (s) => s.text },
  condition: { label: 'Text', open: (f) => f.openCard('effects.0'), text: (s) => s.effects?.[0]?.text },
  feat: { label: 'Benefit', text: (s) => s.text },
  species: { label: 'Text', open: async (f) => { await f.press('+ Trait', f.sheet()); await f.openCard('traits.0'); }, text: () => undefined },
  subclass: { label: 'Intro', text: (s) => s.text },
  class: { label: 'Text', open: async (f) => { await f.press('+ Feature', f.sheet()); await f.openCard('features.0'); }, text: () => undefined },
};
const PLACES = ['start', 'middle', 'end', 'list', 'cell'] as const;
const WAYS = ['Backspace', 'Delete', 'select and Backspace', 'cut', 'undo', '×'] as const;
type Place = (typeof PLACES)[number];

interface Row { type: string; item: string; place: Place; way: string; bad: string[] }
const rows: Row[] = [];
const lab = await openLab();

async function one(form: Form, type: string, item: string, place: Place, way: (typeof WAYS)[number]): Promise<Row> {
  const { page } = form;
  const keys = page.keyboard;
  const bad: string[] = [];
  const field = form.editor(FIELDS[type]!.label);
  const chips = () => field.locator('.rte-chip').count();
  const shown = async () => (await field.innerText()).replace(/\s+/g, ' ').trim();
  const wait = () => page.waitForTimeout(40);
  // A caret key sent the instant after typing can be lost, faster than anyone types, so it's sent again once the page has settled.
  const caret = async (key: string) => { await page.waitForTimeout(80); await keys.press(key); await wait(); await keys.press(key); await wait(); };
  await field.click();
  await keys.press('Control+a');
  await keys.press('Backspace');
  await keys.press('Control+a');
  await keys.press('Backspace');
  if (place === 'cell') { await keys.type('/table'); await wait(); await keys.press('Enter'); await keys.press('Shift+End'); await keys.press('Backspace'); }
  if (place === 'list') await keys.type('- ');
  await keys.type(place === 'start' ? 'takes hold.' : 'The target takes hold.');
  await wait();
  if (place === 'start') await caret('Home');
  if (place === 'middle') { await caret('Home'); for (let i = 0; i < 11; i++) await keys.press('ArrowRight'); }
  await wait();
  // Typing and what follows it within half a second are one step of the editor's own history.
  if (way === 'undo') await page.waitForTimeout(550);
  const before = await shown();
  await keys.type(place === 'end' || place === 'cell' || place === 'list' ? ' /' : '/');
  await wait();
  const menu = form.menu();
  if (!(await menu.count())) return { type, item, place, way, bad: ['the menu didn’t open'] };
  await keys.insertText(item);
  await wait();
  const options = menu.locator('[role=option]');
  const labels = await options.locator('span:first-child').allInnerTexts();
  const at = labels.indexOf(item);
  if (at === -1) return { type, item, place, way, bad: [`not offered: ${labels.join(', ')}`] };
  await options.nth(at).click();
  await wait();
  if ((await form.menu().count()) > 1) bad.push('two menus open');
  if (await page.locator('.rte-menu--chip').count()) { await keys.press('Escape'); await wait(); }
  const after = await shown();
  if (after.includes(`/${item}`)) bad.push('the typed query stayed');
  if (after === before && !/list/i.test(item)) bad.push('nothing went in');
  if (/undefined|NaN|\{|\\/.test(after)) bad.push(`raw text: ${after}`);
  const structured = /list|Table/.test(item);
  // Taking it out.
  if (way === 'undo') {
    for (let i = 0; i < 6 && (await shown()) !== before; i++) await keys.press('Control+z');
    if ((await shown()) !== before) bad.push(`undo doesn’t bring back the text: ${JSON.stringify(await shown())}`);
  } else if (way === '×') {
    for (let n = await chips(); n > 0; n--) await field.locator('.rte-chip__remove').first().click();
    if (await chips()) bad.push('× left a chip');
  } else if (way === 'Backspace' || way === 'Delete') {
    // Ctrl+Home and Ctrl+End don't leave a selected blank, so an arrow does first.
    if (await field.locator('.ProseMirror-selectednode').count()) await keys.press('ArrowLeft');
    await caret(way === 'Backspace' ? 'Control+End' : 'Control+Home');
    // Until it's empty, or a dozen presses in a row change nothing.
    for (let i = 0, still = 0, was = ''; i < 260 && still < 12; i++) {
      const now = await field.innerHTML();
      still = now === was ? still + 1 : 0;
      was = now;
      if ((await shown()) === '' && !(await field.locator('table, li').count())) break;
      await keys.press(way);
    }
    if ((await shown()) !== '' || (await field.locator('table').count())) bad.push(`${way} until nothing moves leaves ${(await field.locator('table').count()) ? 'the table' : JSON.stringify(await shown())}`);
  } else {
    await keys.press('Control+a');
    await wait();
    await keys.press(way === 'cut' ? 'Control+x' : 'Backspace');
    await wait();
    if ((await shown()) !== '') bad.push(`${way} leaves ${JSON.stringify(await shown())}${structured ? '' : ''}`);
  }
  await wait();
  // Both menus again, where the caret was left.
  for (const trigger of ['/', '@']) {
    await keys.press('ArrowRight');
    await keys.type(` ${trigger}`);
    await wait();
    const title = await form.menu().locator('.rte-menu__title').allInnerTexts();
    if (!title.length) bad.push(`no ${trigger} menu afterwards (${JSON.stringify(await shown())})`);
    await keys.press('Escape');
    if (trigger === '@' && FIELDS[type]!.open && !(await field.count())) {
      bad.push('Escape at @ closed the card');
      return { type, item, place, way, bad };
    }
    await keys.press('Backspace');
    await keys.press('Backspace');
  }
  return { type, item, place, way, bad };
}

const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
const types = Object.keys(FIELDS).filter((t) => only.length === 0 || only.includes(t));
const openField = async (type: string): Promise<Form> => {
  const form = await lab.form(type);
  form.page.setDefaultTimeout(2500);
  await FIELDS[type]!.open?.(form);
  await form.page.waitForTimeout(400);
  return form;
};
const SHARED = new Set(['Bulleted list', 'Numbered list', 'Table', 'Run-in heading', 'Damage', 'Dice', 'Area', 'Ability', 'Condition', 'Damage type', 'Duration']);
const queue: { type: string; item: string; place: Place; way: (typeof WAYS)[number] }[] = [];
const offered: Record<string, string[]> = {};
for (const type of types) {
  const form = await openField(type);
  await form.editor(FIELDS[type]!.label).click();
  await form.page.keyboard.type('/');
  await form.page.waitForTimeout(80);
  offered[type] = await form.menu().locator('[role=option] span:first-child').allInnerTexts();
  await form.close();
  for (const [i, item] of offered[type]!.entries()) {
    const full = !SHARED.has(item) || type === 'spell' || type === 'creature';
    for (const [p, place] of PLACES.entries()) {
      if (!full && p !== i % PLACES.length) continue;
      queue.push({ type, item, place, way: WAYS[(i + p) % WAYS.length]! });
    }
  }
}
// The six ways out of one of each sort of item, whatever the turns above gave it.
for (const item of ['Condition', 'Save or condition', 'Table', 'Bulleted list']) if (offered.spell) for (const way of WAYS) queue.push({ type: 'spell', item, place: 'middle', way });
const work = async () => {
  let form: Form | undefined;
  for (let job = queue.shift(); job; job = queue.shift()) {
    if (form && form.type !== job.type) { await form.close(); form = undefined; }
    form ??= await openField(job.type);
    let row: Row;
    try {
      row = await one(form, job.type, job.item, job.place, job.way);
    } catch (error) {
      row = { ...job, bad: [`the steps stopped: ${String(error).split('\n')[0]!.slice(0, 160)}`] };
    }
    if (form.errors.length) row.bad.push(...form.errors.splice(0));
    rows.push(row);
    if (row.bad.length) { await form.close(); form = undefined; }
  }
  await form?.close();
};
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 4) }, work));
await lab.close();
const tally: Record<string, { cases: number; examples: string[] }> = {};
for (const row of rows) for (const bad of row.bad) {
  const kind = bad.replace(/[:(].*$/, '').trim();
  const entry = (tally[kind] ??= { cases: 0, examples: [] });
  entry.cases++;
  if (entry.examples.length < 8) entry.examples.push(`${row.type} · ${row.item} · ${row.place} · ${row.way}: ${bad}`);
}
const report = { cases: rows.length, clean: rows.filter((r) => r.bad.length === 0).length, offered, tally };
const out = process.env.OUT ?? 'snapshots/evaluate/slash-menu.json';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ cases: report.cases, clean: report.clean, tally }, null, 1));
