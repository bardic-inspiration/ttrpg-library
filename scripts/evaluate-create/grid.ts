// Lens A's grid (issue #925): eleven things an author does to a form, in all ten forms, each cell with a result.
//   npx tsx scripts/evaluate-create/grid.ts            (`npm run build` first)
// ONLY (types), WORKERS (4), OUT (`snapshots/evaluate/grid.json`). A cell is `ok`, a list of what went wrong, or `n/a` with why.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Locator } from 'playwright';
import { RAW_SYNTAX, entryFile, openLab, type Form } from './driver.ts';
import { differences } from './rebuild.ts';

interface Part {
  /** The fixture it's copied from: the form's most complex in set 1. */
  id: string;
  /** The add of the form's list, and how many it holds. */
  add: string | RegExp;
  count: (stats: Record<string, any>) => number;
  /** An item's card, or undefined for one edited in place. */
  card?: (i: number) => string;
  /** An item's text box, by its label. */
  box: (i: number) => string;
  /** What the item reads as in the entry. */
  value: (stats: Record<string, any>, i: number) => unknown;
  remove: (i: number) => string;
  /** Why the list has no order to change. */
  unordered?: string;
}
const PARTS: Record<string, Part> = {
  condition: { id: 'fading', add: '+ Effect', count: (s) => s.effects.length, card: (i) => `effects.${i}`, box: (i) => `Effect ${i + 1} name`, value: (s, i) => s.effects[i]?.name, remove: () => 'Remove' },
  feat: { id: 'grappler', add: '+ Benefit', count: (s) => s.benefits.length, card: (i) => `benefits.${i}`, box: (i) => `Benefit ${i + 1} name`, value: (s, i) => s.benefits[i]?.name, remove: () => 'Remove' },
  background: { id: 'feychild', add: /^\+ Equipment option$/, count: (s) => s.equipment.length, card: (i) => `equipment.${i}`, box: (i) => `Add to option ${String.fromCharCode(65 + i)} from the library`, value: (s, i) => s.equipment[i]?.items?.[0], remove: () => 'Remove' },
  equipment: { id: 'hooked-glaive', add: /^\+ Variants?$/, count: (s) => s.variants?.length ?? 0, box: (i) => `Variant ${i + 1} name`, value: (s, i) => s.variants?.[i]?.name, remove: (i) => `Remove variant ${i + 1}` },
  species: { id: 'human', add: '+ Trait', count: (s) => s.traits.length, card: (i) => `traits.${i}`, box: () => 'Trait name', value: (s, i) => s.traits[i]?.ref, remove: () => 'Remove' },
  subclass: { id: 'champion', add: '+ Feature', count: (s) => s.features.length, card: (i) => `features.${i}`, box: () => 'Feature name', value: (s, i) => s.features[i]?.ref, remove: () => 'Remove' },
  class: { id: 'fighter', add: '+ Feature', count: (s) => s.features.length, card: (i) => `features.${i}`, box: () => 'Feature name', value: (s, i) => s.features[i]?.ref, remove: () => 'Remove' },
  spell: { id: 'summon-dragon', add: '+ Stat block', count: (s) => s.statBlocks?.length ?? 0, card: (i) => `statBlocks.${i}`, box: () => 'Name', value: (s, i) => s.statBlocks?.[i]?.name, remove: () => 'Remove', unordered: 'its stat blocks have no move' },
  item: { id: 'crown-of-the-blood-cathedral', add: '+ Modifier', count: (s) => s.modifiers?.length ?? 0, card: (i) => `modifiers.${i}`, box: () => 'Value', value: (s, i) => s.modifiers?.[i]?.value, remove: () => 'Remove', unordered: 'its modifiers and spells have no move' },
  creature: { id: 'elder-nightlord', add: '+ Trait', count: (s) => s.traits.length, card: (i) => `traits.${i}`, box: () => 'Name', value: (s, i) => s.traits[i]?.name, remove: () => 'Remove' },
};
const CELLS = ['blank', 'copy', 'add', 'edit', 'clear', 'reorder', 'remove', 'undo and redo', 'save and reload', 'problem link', 'phone'] as const;
type Cell = (typeof CELLS)[number];
export type Grid = Record<string, Record<Cell, string>>;

const lab = await openLab();
const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
const grid = {} as Grid;
const pause = (form: Form, ms = 60) => form.page.waitForTimeout(ms);
const statsOf = async (form: Form) => (await form.entry()).stats as Record<string, any>;
const same = (a: unknown, b: unknown) => differences(a, b).concat(differences(b, a));
const readable = async (form: Form): Promise<string[]> => {
  const text = await form.sheetText();
  const raw = RAW_SYNTAX.exec(text);
  return raw ? [`the sheet reads ${JSON.stringify(text.slice(Math.max(0, raw.index - 30), raw.index + 40))}`] : [];
};
const focusIn = (form: Form, selector: string) => form.page.evaluate(`!!document.activeElement?.closest(${JSON.stringify(selector)})`) as Promise<boolean>;

async function cells(type: string): Promise<void> {
  const part = PARTS[type]!;
  const row = (grid[type] = {} as Record<Cell, string>);
  const cell = async (name: Cell, run: (bad: string[]) => Promise<string | void>, forms: () => Form[]): Promise<void> => {
    const bad: string[] = [];
    try {
      const said = await run(bad);
      if (said) { row[name] = said; return; }
    } catch (error) {
      bad.push(`stopped: ${String(error).split('\n').slice(0, 2).join(' ').replace(/\u001b\[\d+m/g, '').slice(0, 260)}`);
    }
    for (const form of forms()) bad.push(...form.errors.splice(0));
    row[name] = bad.length ? [...new Set(bad)].join('; ') : 'ok';
  };
  const boxOf = async (form: Form, i: number): Promise<{ box: Locator; within: Locator }> => {
    const within = part.card ? await form.openCard(part.card(i)) : form.sheet();
    return { box: form.control(part.box(i), within), within };
  };
  /** Gives item `i` a value its box can take, and returns what the entry should hold. */
  const write = async (form: Form, i: number, text: string): Promise<void> => {
    const { box, within } = await boxOf(form, i);
    if (type === 'item') return form.number('Value', text, within);
    if (type === 'background') {
      await box.click();
      await box.fill(text);
      await form.page.locator('[role=option]:visible').last().click();
      return;
    }
    await box.fill(text);
  };
  const NEW = type === 'item' ? '7' : 'Quiet Zephyr';
  const holds = (value: unknown) => String(typeof value === 'object' ? JSON.stringify(value) : value).toLowerCase().replace(/-/g, ' ').includes(NEW.toLowerCase());
  const add = async (form: Form) => {
    await form.done();
    await form.press(part.add);
    await pause(form, 200);
  };
  const remove = async (form: Form, i: number) => {
    if (part.card) await form.openCard(part.card(i));
    const card = form.page.locator('.page-editor-card, .page-card-dialog').last();
    await form.press(part.remove(i), part.card ? card.locator('.page-editor-card__actions') : form.sheet());
    await pause(form);
  };

  const blank = await lab.form(type);
  const on = () => [blank];
  await cell('blank', async (bad) => {
    bad.push(...(await readable(blank)));
    if ((await blank.problems()).length === 0) bad.push('a blank entry shows no problems');
  }, on);
  await cell('problem link', async (bad) => {
    const links = blank.page.locator('.page-margin button').filter({ has: blank.page.locator(':scope') });
    const texts = (await blank.problems()).map((t) => t.trim());
    let reached = 0;
    for (const text of texts) {
      await blank.done();
      await blank.page.evaluate('document.activeElement?.blur()');
      const link = links.filter({ hasText: text }).first();
      if (!(await link.count())) { bad.push(`no link for ${JSON.stringify(text)}`); continue; }
      await link.click();
      await pause(blank, 120);
      const at = (await blank.page.evaluate(`(() => { const e = document.activeElement; const box = e?.getBoundingClientRect(); return { tag: e?.tagName + '.' + (e?.className || ''), control: !!e?.closest('[data-control-path], .page-editor-card, .rte'), seen: !!box && box.bottom > 0 && box.top < innerHeight }; })()`)) as { tag: string; control: boolean; seen: boolean };
      if (!at.control) bad.push(`${JSON.stringify(text)} goes to ${at.tag}`);
      else if (!at.seen) bad.push(`${JSON.stringify(text)} goes to a control off the screen`);
      else reached++;
    }
    if (!texts.length) bad.push('no problems to follow');
    if (bad.length) bad.push(`${reached} of ${texts.length} reached`);
  }, on);
  await blank.close();

  const original = entryFile(type, part.id);
  const form = await lab.form(type, part.id);
  const use = () => [form];
  await pause(form, 400);
  const first = await statsOf(form);
  await cell('copy', async (bad) => {
    // A copied class lists the spells that named the original, so its own list is the only difference meant.
    const diff = same(original.stats, first).filter((d) => !/^(spells|traits\.\d+\.ref|features\.\d+\.ref|optionLists\.\d+\.options\.\d+\.ref)/.test(d));
    if (diff.length) bad.push(`differs from the original: ${diff.slice(0, 3).join(', ')}`);
    bad.push(...(await readable(form)));
    const problems = (await form.problems()).filter((p) => !/Author|Name:|name/.test(p));
    if (problems.length) bad.push(`problems on a copy: ${problems.slice(0, 3).join(', ')}`);
  }, use);
  const n = part.count(first);
  await cell('add', async (bad) => {
    await add(form);
    // An item with nothing in it isn't in the entry yet (`toEntry` leaves out what's empty), so the lines on the page are counted.
    const lines = part.card ? await form.page.locator(`[data-card-path^="${part.card(0).slice(0, -1)}"]`).count() : part.count(await statsOf(form));
    if (lines !== n + (type === 'equipment' ? 2 : 1)) bad.push(`${n} → ${lines} items`);
    if (part.card) {
      if (!(await form.card(part.card(n)).count())) bad.push('the new item’s card isn’t open');
      else if (!(await focusIn(form, '.page-editor-card, .page-card-dialog'))) bad.push('focus isn’t in the new card');
    }
    bad.push(...(await readable(form)));
  }, use);
  await cell('edit', async (bad) => {
    await pause(form, 700);
    await write(form, n, NEW);
    await pause(form);
    if (!holds(part.value(await statsOf(form), n)) ) bad.push(`the entry holds ${JSON.stringify(part.value(await statsOf(form), n))}`);
    const page = await form.page.locator('.page-form').innerText();
    const inputs = await form.page.locator('.page-form input').evaluateAll((all) => all.map((i) => (i as unknown as { value: string }).value).join(' '));
    if (!`${page} ${inputs}`.includes(NEW)) bad.push('the page doesn’t print it');
    bad.push(...(await readable(form)));
  }, use);
  const edited = await statsOf(form);
  await cell('undo and redo', async (bad) => {
    await form.done();
    const undo = form.page.getByRole('button', { name: 'Undo', exact: true });
    const redo = form.page.getByRole('button', { name: 'Redo', exact: true });
    let steps = 0;
    while (steps < 60 && (await undo.isEnabled())) { await undo.click(); steps++; }
    const back = same(first, await statsOf(form));
    if (back.length) bad.push(`undoing everything leaves ${back.slice(0, 3).join(', ')}`);
    while (await redo.isEnabled()) await redo.click();
    const again = same(edited, await statsOf(form));
    if (again.length) bad.push(`redoing it gives ${again.slice(0, 3).join(', ')}`);
    if (steps < 2) bad.push(`an add and an edit undo in ${steps} step`);
  }, use);
  await cell('clear', async (bad) => {
    if (type === 'item') { row.clear = 'n/a'; return 'n/a: a modifier always holds a number'; }
    if (type === 'background') {
      const { within } = await boxOf(form, n);
      await form.press(`Remove Option ${String.fromCharCode(65 + n)} item 1`, within);
    } else await write(form, n, '');
    await pause(form, 120);
    bad.push(...(await readable(form)));
    if (type !== 'background' && (await form.problems()).length === 0) bad.push('an empty name is no problem');
    await write(form, n, NEW);
    await pause(form);
    const back = same(edited, await statsOf(form));
    if (back.length) bad.push(`clearing it and writing it again gives ${back.slice(0, 3).join(', ')}`);
  }, use);
  await cell('reorder', async (bad) => {
    if (part.unordered) return `n/a: ${part.unordered}`;
    const before = await statsOf(form);
    if (!part.card) {
      // A table's rows move in place.
      await form.press(`Later: variant ${n + 1}`, form.sheet());
      await pause(form, 120);
      if (!holds(part.value(await statsOf(form), n + 1))) bad.push(`item ${n + 2} holds ${JSON.stringify(part.value(await statsOf(form), n + 1))}`);
      await form.press(`Earlier: variant ${n + 2}`, form.sheet());
      await pause(form, 120);
      const moved = same(before, await statsOf(form));
      if (moved.length) bad.push(`moved down and up again: ${moved.slice(0, 3).join(', ')}`);
      return;
    }
    await form.openCard(part.card(n));
    await form.press(/^Earlier/, form.page.locator('.page-editor-card'));
    await pause(form, 120);
    const after = await statsOf(form);
    if (!holds(part.value(after, n - 1))) bad.push(`item ${n} holds ${JSON.stringify(part.value(after, n - 1))}`);
    if (!(await form.card(part.card!(n - 1)).count())) bad.push('the card didn’t follow the item');
    await form.press(/^Later/, form.page.locator('.page-editor-card'));
    await pause(form, 120);
    const back = same(before, await statsOf(form));
    if (back.length) bad.push(`moved up and down again: ${back.slice(0, 3).join(', ')}`);
  }, use);
  await cell('remove', async (bad) => {
    for (let i = part.count(await statsOf(form)) - 1; i >= n; i--) await remove(form, i);
    const back = same(first, await statsOf(form));
    if (back.length) bad.push(`adding and removing leaves ${back.slice(0, 4).join(', ')}`);
    if (await form.page.evaluate('document.activeElement === document.body')) bad.push('focus falls to the page');
    if (n > 1) {
      // Two edits within 0.6 seconds are one undo step (`COALESCE_MS`), so the second waits.
      await pause(form, 700);
      await remove(form, 0);
      const rest = await statsOf(form);
      if (part.count(rest) !== n - 1 || JSON.stringify(part.value(rest, 0)) !== JSON.stringify(part.value(first, 1))) bad.push('removing the first item changed the next');
      await form.press('Undo');
      const undone = same(first, await statsOf(form));
      if (undone.length) bad.push(`undoing a removal gives ${undone.slice(0, 3).join(', ')}`);
    }
  }, use);
  await cell('save and reload', async (bad) => {
    await form.done();
    await form.name('Grid Check');
    await form.press('Save');
    await pause(form, 200);
    const saved = await form.entry();
    for (const round of ['the first', 'a second']) {
      await form.page.goto(`${lab.url}dnd-5e-2024/create/${type}/?draft=${encodeURIComponent(`dnd-5e-2024/${type}/${saved.id}`)}`);
      await form.ready();
      const now = await form.entry();
      const diff = (['name', 'summary', 'description', 'stats'] as const).flatMap((key) => same(saved[key], now[key]));
      if (diff.length) bad.push(`${round} reload changes ${diff.slice(0, 3).join(', ')}`);
      await form.press('Save');
      await pause(form, 150);
    }
  }, use);
  await form.close();

  const phone = await lab.form(type, part.id, { width: 390, phone: true });
  await cell('phone', async (bad) => {
    await pause(phone, 300);
    const wide = await phone.page.evaluate('document.documentElement.scrollWidth - innerWidth');
    if (Number(wide) > 0) bad.push(`the page scrolls sideways by ${wide}px`);
    if (part.card && n > 0) {
      // A line's button lies under its words and takes the press.
      const line = phone.page.locator(`[data-card-path="${part.card(0)}"] > .page-line__trigger`);
      await line.scrollIntoViewIfNeeded();
      await line.tap();
      await phone.card(part.card(0)).waitFor();
      await write(phone, 0, NEW);
      await pause(phone);
      await phone.done();
      await pause(phone, 150);
      if (await phone.card(part.card(0)).count()) bad.push('Done doesn’t close the card');
      if (!(await focusIn(phone, `[data-card-path="${part.card(0)}"]`))) bad.push('focus doesn’t come back to the line');
    } else {
      await phone.press(part.add);
      await write(phone, n, NEW);
      await pause(phone);
    }
    const at = part.card && n > 0 ? 0 : n;
    if (type !== 'background' && !holds(part.value(await statsOf(phone), at))) bad.push(`the entry holds ${JSON.stringify(part.value(await statsOf(phone), at))}`);
    bad.push(...(await readable(phone)));
    // Between a phone and a desktop: only that it fits.
    const tablet = await lab.form(type, part.id, { width: 820 });
    const over = Number(await tablet.page.evaluate('document.documentElement.scrollWidth - innerWidth'));
    if (over > 0) bad.push(`at 820px the page scrolls sideways by ${over}px`);
    bad.push(...tablet.errors);
    await tablet.close();
  }, () => [phone]);
  await phone.close();
}

const queue = ['class', 'subclass', 'creature', 'spell', 'item', 'species', 'background', 'feat', 'condition', 'equipment'].filter((t) => only.length === 0 || only.includes(t));
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 4) }, async () => { for (let type = queue.shift(); type; type = queue.shift()) await cells(type); }));
await lab.close();
const all = Object.values(grid).flatMap((row) => Object.values(row));
const report = { cells: all.length, ok: all.filter((c) => c === 'ok').length, notApplicable: all.filter((c) => c.startsWith('n/a')).length, grid };
const out = process.env.OUT ?? 'snapshots/evaluate/grid.json';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
for (const [type, row] of Object.entries(grid)) for (const name of CELLS) if (row[name] !== 'ok') console.log(`${type} · ${name}: ${row[name]}`);
console.log(`${report.ok} ok, ${report.notApplicable} n/a of ${report.cells}`);
