// Lens E's one-off checks (issue #925), one per finding a count can show (`npx tsx scripts/evaluate-create/ux-probes.ts`). Each says what it
// saw, and `holds` whether the page does what an author would expect.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { openLab, type Form } from './driver.ts';

const lab = await openLab();
interface Probe { id: string; what: string; run(): Promise<{ holds: boolean; saw: unknown }> }
const using = async <T>(type: string, id: string | undefined, options: Parameters<typeof lab.form>[2], work: (form: Form) => Promise<T>): Promise<T> => {
  const form = await lab.form(type, id, options);
  try { return await work(form); } finally { await form.close(); }
};
/** A creature with a trait whose text holds one value from `/`, its form open again and one choice changed in it. */
const withValue = (item: string, field: string, choice: string, leave: (form: Form) => Promise<void>) => using('creature', undefined, {}, async (form) => {
  const { page } = form;
  await form.press('+ Trait');
  const card = page.locator('[data-card-body]:visible').first();
  await form.editor('Text', card).click();
  await page.keyboard.type(`It takes /${item.split(' ')[0]}`);
  await page.locator('.rte-menu:visible [role=option]').filter({ hasText: item }).first().click();
  await form.press('Insert');
  await page.locator('.rte-chip__words').last().click();
  const box = page.locator('.rte-menu--chip').getByLabel(field, { exact: true });
  await box.focus();
  await box.selectOption({ label: choice });
  await leave(form);
  await page.waitForTimeout(200);
  const text = (await form.entry()).stats.traits as { text: string }[];
  return text[0]!.text;
});
const valueProbe = (id: string, item: 'Damage roll' | 'Save DC', way: string, leave: (form: Form) => Promise<void>): Probe => ({
  id, what: `${item}: change it in its form, then ${way}`, run: async () => {
    const [field, choice, code] = item === 'Damage roll' ? ['Type', 'Cold', 'dmg:2d6:cold'] : ['Ability', 'Strength (DC 10)', 'dc:str'];
    const text = await withValue(item, field!, choice!, leave);
    return { holds: text === `It takes {${code}}`, saw: text };
  },
});
const enter = (f: Form) => f.page.keyboard.press('Enter');
/** Tab past the form's button, so focus leaves it. */
const tabOut = async (f: Form) => { for (let i = 0; i < 3; i++) await f.page.keyboard.press('Tab'); };
const search = (type: string, field: string, words: string[], trigger = '/') => using(type, undefined, {}, async (form) => {
  // The values a creature’s text can hold come with the ruleset’s tables, a moment after the page.
  await form.page.waitForTimeout(2000);
  if (type === 'creature') await form.press('+ Trait');
  await form.editor(field).click();
  const out: Record<string, string[]> = {};
  for (const word of words) {
    for (const key of ['Escape', 'Control+a', 'Backspace']) await form.page.keyboard.press(key);
    await form.page.keyboard.type(trigger + word);
    await form.page.waitForTimeout(120);
    out[word] = (await form.page.locator('.rte-menu:visible [role=option]').allInnerTexts()).map((t) => t.replace(/\n+/g, ' · '));
  }
  return out;
});

const probes: Probe[] = [
  valueProbe('E-6', 'Damage roll', 'press Enter', enter),
  valueProbe('E-6', 'Save DC', 'press Enter', enter),
  valueProbe('E-6', 'Damage roll', 'Tab out of it', tabOut),
  valueProbe('E-6', 'Damage roll', 'press elsewhere in the card', (f) => f.page.locator('[data-card-body]').getByText('Uses', { exact: true }).click()),
  valueProbe('E-6', 'Damage roll', 'press Done', (f) => f.press('Done')),
  { id: 'E-2', what: 'The / menu: point at a row that isn’t the one Enter takes', run: () => using('creature', undefined, {}, async (form) => {
    await form.press('+ Trait');
    await form.editor('Text').click();
    await form.page.keyboard.type('/');
    const rows = form.page.locator('.rte-menu:visible [role=option]');
    await rows.nth(4).hover();
    await form.page.waitForTimeout(200);
    const colors = await rows.evaluateAll((all) => all.map((el) => getComputedStyle(el).backgroundColor));
    const lit = colors.filter((c) => c !== 'rgba(0, 0, 0, 0)');
    return { holds: lit.length === 1, saw: { rowsHighlighted: lit.length, sameColor: new Set(lit).size === 1 } };
  }) },
  { id: 'E-3, E-9', what: 'What / finds in a creature', run: async () => {
    const found = await search('creature', 'Text', ['damage', 'fire', 'save', 'poison', 'half']);
    return { holds: found.damage![0]!.startsWith('Damage roll') && Object.values(found).every((f) => f.length > 0), saw: found };
  } },
  { id: 'E-9', what: 'What / finds in a spell', run: async () => {
    const found = await search('spell', 'Effect', ['sav', 'save', 'fire', 'half', 'dex', 'damage']);
    return { holds: found.sav![0]!.startsWith('Saving throw') && Object.values(found).every((f) => f.length > 0), saw: found };
  } },
  { id: 'E-4', what: 'A trait’s name: is there a bold italic face for it?', run: () => using('creature', 'troll', {}, async (form) => {
    const faces = await form.page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded' && f.family.replace(/"/g, '') === 'Alegreya').map((f) => `${f.weight} ${f.style}`));
    return { holds: faces.includes('700 italic'), saw: faces };
  }) },
  { id: 'E-5', what: 'The skills card at 1440px: names on more than one line', run: () => using('creature', 'troll', {}, async (form) => {
    await form.openCard('skills');
    const wrapped = await form.page.evaluate(() => {
      const names: string[] = [];
      const walker = document.createTreeWalker(document.querySelector('[data-card-body]')!, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(n);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) names.push(n.textContent!);
      }
      return names;
    });
    return { holds: wrapped.length === 0, saw: wrapped };
  }) },
  { id: 'E-7', what: 'Press + Traits, then type “Burning Hide”', run: () => using('creature', undefined, {}, async (form) => {
    await form.press('+ Trait');
    await form.page.waitForTimeout(200);
    await form.page.keyboard.type('Burning Hide');
    await form.page.waitForTimeout(400);
    const scrolled = await form.page.evaluate(() => Math.round(scrollY));
    return { holds: scrolled === 0 && (await form.sheetText()).includes('Burning Hide'), saw: { nameTyped: (await form.sheetText()).includes('Burning Hide'), pageScrolledBy: scrolled } };
  }) },
  { id: 'E-8', what: 'A wand: + Spells, then add one spell from From Library', run: () => using('item', undefined, {}, async (form) => {
    await form.press('+ Spells');
    await form.pick('Add a spell from the library', 'Gust of Wind');
    await form.done();
    await form.fill('Effect', 'x').catch(() => {});
    const line = (await form.sheetText()).split('\n').find((l) => l.includes('Gust of Wind'));
    const saved = ((await form.entry()).stats.spells as unknown[]).length;
    return { holds: !line?.includes('Unnamed'), saw: { sheet: line, spellsSaved: saved } };
  }) },
  { id: 'E-10', what: 'A blank species, named, with a summary, author, and trait: what’s asked for, and how Height looks', run: () => using('species', undefined, {}, async (form) => {
    await form.name('Mossling');
    const before = await form.problems();
    await form.fill('Summary', 'Small folk of the wet woods.');
    await form.press('+ Trait');
    await form.fill('Trait name', 'Damp Skin');
    await form.editor('Text').click();
    await form.page.keyboard.type('You are damp.');
    await form.done();
    await form.page.waitForTimeout(300);
    const after = await form.problems();
    return { holds: before.some((p) => /height/i.test(p)), saw: { before, after, control: await form.sheet().getByRole('button', { name: /height/i }).first().innerText() } };
  }) },
  { id: 'E-15', what: 'Set an attack bonus by hand, and look for a way to “confirm the deviation”', run: () => using('creature', 'troll', {}, async (form) => {
    await form.openCard('actions.1');
    await form.number('Attack bonus', 9);
    await form.done();
    await form.name('Ironback Trollkin');
    await form.page.waitForTimeout(300);
    const problems = await form.problems();
    await form.openCard('actions.1');
    const buttons = await form.page.locator('[data-card-body] button:visible').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label') ?? b.textContent));
    return { holds: !problems.some((p) => /confirm/.test(p)) || buttons.some((b) => /confirm|accept/i.test(b ?? '')), saw: { problems, buttons } };
  }) },
  { id: 'E-16', what: 'A warning and an error in the Problems panel: do they look different?', run: () => using('class', undefined, {}, async (form) => {
    const styles = await form.page.locator('.page-margin__problems li').evaluateAll((all) => all.map((li) => {
      const c = getComputedStyle(li.querySelector('button')!);
      return { level: (li as HTMLElement).dataset.level, style: `${c.color} ${c.fontWeight} ${c.textDecorationColor}` };
    }));
    const of = (level: string) => new Set(styles.filter((s) => s.level === level).map((s) => s.style));
    return { holds: ![...of('warning')].some((s) => of('error').has(s)), saw: { error: [...of('error')], warning: [...of('warning')] } };
  }) },
  { id: 'E-17', what: 'Type “3 (1d6) Fire damage” in a trait: does it become a value, or a note in a player’s words?', run: () => using('creature', undefined, {}, async (form) => {
    await form.press('+ Trait');
    await form.editor('Text').click();
    // The values a text can hold come with the ruleset’s tables, a moment after the page.
    await form.page.waitForTimeout(2000);
    await form.page.keyboard.type('It takes 3 (1d6) Fire damage.');
    await form.page.waitForTimeout(400);
    const text = ((await form.entry()).stats.traits as { text: string }[])[0]!.text;
    const note = (await form.page.locator('[data-card-body]:visible').first().innerText()).split('\n').filter((l) => /by hand|token|^Convert/i.test(l));
    return { holds: text.includes('{dmg:1d6:fire}') && note.length === 0, saw: { text, note } };
  }) },
  { id: 'E-19', what: 'A creature in plate armor and a shield: what its chips say about AC', run: () => using('creature', undefined, {}, async (form) => {
    await form.select('Armor', 'plate armor');
    await form.press('Shield');
    await form.page.waitForTimeout(500);
    const chips = (await form.page.getByRole('button').allInnerTexts()).filter((t) => /give \d|AC is off/.test(t));
    return { holds: chips.some((c) => /armor/i.test(c)), saw: chips };
  }) },
  { id: 'E-21', what: 'An empty text box: does it say / and @ before it’s pressed?', run: () => using('spell', undefined, {}, async (form) => {
    const hint = () => form.editor('Effect').locator('p').first().evaluate((el) => getComputedStyle(el, '::before').content);
    const before = await hint();
    await form.editor('Effect').click();
    return { holds: before !== 'none', saw: { before, after: await hint() } };
  }) },
  { id: 'E-24', what: 'The first Tab stops of the page: is there a way past the menu?', run: () => using('creature', undefined, {}, async (form) => {
    const stops: string[] = [];
    for (let i = 0; i < 3; i++) {
      await form.page.keyboard.press('Tab');
      stops.push(await form.page.evaluate(() => (document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '').trim().slice(0, 40)));
    }
    return { holds: stops.some((s) => /skip/i.test(s)), saw: stops };
  }) },
  { id: 'E-25', what: 'Compare on a copy of the Troll: does it print a link by its name?', run: () => using('creature', 'troll', {}, async (form) => {
    await form.press('More');
    await form.page.locator('[role=menuitem]:visible, .menu button:visible').filter({ hasText: 'Compare' }).first().click();
    const dialog = form.page.locator('dialog[open]');
    await form.page.waitForTimeout(800);
    const text = await dialog.innerText();
    const rawName = /regains ([a-z]+-[a-z]+)/.exec(text)?.[1];
    return { holds: rawName === undefined, saw: { rawName } };
  }) },
  { id: 'E-26', what: 'A class’s level track at 390px: is there a sign that there are more levels than show?', run: () => using('class', undefined, { width: 390, phone: true }, async (form) => {
    const saw = await form.page.locator('.page-level-track__scroll').first().evaluate((el) => ({ hidden: el.scrollWidth - el.clientWidth, faded: getComputedStyle(el).maskImage !== 'none', after: getComputedStyle(el).getPropertyValue('--fade-after').trim() }));
    return { holds: saw.hidden <= 0 || (saw.faded && !['', '0', '0px'].includes(saw.after)), saw };
  }) },
];
const results: Record<string, unknown>[] = [];
const queue = [...probes.entries()];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    const [i, { id, what, run }] = next;
    try { results[i] = { id, what, ...(await run()) }; } catch (e) { results[i] = { id, what, failed: (e as Error).message.split('\n')[0] }; }
  }
}));
await lab.close();
const out = process.env.OUT ?? 'snapshots/evaluate/ux-probes.json';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(results, null, 2) + '\n');
for (const r of results) console.log(JSON.stringify(r));
