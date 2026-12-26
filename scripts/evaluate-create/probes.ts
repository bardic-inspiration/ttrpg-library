// Lens A's one-off cases (issue #925): each is a few steps an author could take, what should be true after them, and what the page did.
// Every bug the round lists by hand has one here, so a fix can be checked by running it again.
//   npx tsx scripts/evaluate-create/probes.ts          (`npm run build` first)
// ONLY (names, comma-separated), WORKERS (4), OUT (`snapshots/evaluate/probes.json`).
import type { Form, Lab } from './driver.ts';
import { runProbes, type Probe } from './probe-run.ts';

const effect = (form: Form) => form.editor('Effect', form.sheet());
const stat = async (form: Form, key: string) => String((await form.entry()).stats[key] ?? '');
/** Types into a spell's Effect from empty. */
const start = async (form: Form, text = '') => {
  await effect(form).click();
  if (text) await form.page.keyboard.type(text);
};
const menuTitle = async (form: Form) => (await form.menu().locator('.rte-menu__title').allInnerTexts()).join(' + ') || 'none';
const settled = (form: Form) => form.page.waitForTimeout(250);
/** Saves, opens the draft again, and returns the page's entry. */
export async function reopen(form: Form, lab: Lab) {
  await form.press('Save');
  await form.page.waitForTimeout(150);
  const id = (await form.entry()).id;
  await form.page.goto(`${lab.url}dnd-5e-2024/create/${form.type}/?draft=${encodeURIComponent(`dnd-5e-2024/${form.type}/${id}`)}`);
  await form.ready();
  return form.entry();
}

/** The menu after an unusual exit from a chip's panel, a menu, or a card. */
const menuAfter = (name: string, steps: (form: Form) => Promise<unknown>, setup = 'The target has the '): Probe => ({
  name: `menu after ${name}`,
  type: 'spell',
  expect: '`/` opens the menu',
  run: async (form) => {
    await start(form, setup);
    await steps(form);
    await form.page.keyboard.type(' /');
    await settled(form);
    const menu = await menuTitle(form);
    const focus = await form.page.evaluate(`(document.activeElement?.className || document.activeElement?.tagName) + ''`);
    return { ok: menu === 'Insert', saw: `menu: ${menu}; focus: ${focus}; text ${JSON.stringify(await stat(form, 'effect'))}` };
  },
});
const keys = (...list: string[]) => async (form: Form) => { for (const key of list) await form.page.keyboard.press(key); };
const type = (text: string) => (form: Form) => form.page.keyboard.type(text);
const then = (...steps: ((form: Form) => Promise<unknown>)[]) => async (form: Form) => { for (const step of steps) await step(form); };
const item = (label: string) => then(type(`/${label}`), keys('Enter'), settled);

export const PROBES: Probe[] = [
  {
    name: 'A-1 Shift+Enter at the end', type: 'spell', expect: 'no backslash is stored or shown',
    run: async (form) => {
      await start(form, 'One line');
      await form.page.keyboard.press('Shift+Enter');
      const text = await stat(form, 'effect');
      return { ok: !text.includes('\\'), saw: JSON.stringify(text) };
    },
  },
  ...(['Do', '(', '—', '.', 'x/', ' /'] as const).map((before): Probe => ({
    name: `A-2 / after ${JSON.stringify(before)}`, type: 'spell', expect: 'the menu opens',
    run: async (form) => {
      await start(form, before === 'x/' || before === ' /' ? before : `Text ${before}`);
      await form.page.keyboard.type('/');
      await settled(form);
      const menu = await menuTitle(form);
      return { ok: menu === 'Insert', saw: `menu: ${menu}` };
    },
  })),
  menuAfter('Shift+Tab out of a chip’s panel', then(item('condition'), keys('Shift+Tab', 'End'))),
  menuAfter('Tab out of a chip’s panel and a click back', then(item('condition'), keys('Tab', 'Tab', 'Tab'), (f) => effect(f).click(), keys('Control+End'))),
  menuAfter('Shift+Tab out, then deleting the chip', then(item('condition'), keys('Shift+Tab', 'Control+End', 'Backspace', 'Backspace'))),
  menuAfter('/ Spell attack, Escape, and deleting it', then(item('spell attack'), keys('Escape', 'Control+a', 'Backspace')), ''),
  menuAfter('/ Spell attack, deleting it, and a click away and back', then(item('spell attack'), keys('Control+a', 'Backspace'), (f) => f.page.locator('h3.callout__title').first().click(), (f) => effect(f).click()), ''),
  menuAfter('/ Healing, Escape, and deleting it', then(item('healing'), keys('Escape', 'Control+a', 'Backspace')), ''),
  {
    name: 'focus after / Spell attack', type: 'spell', expect: 'its panel has focus, as every other slot’s does, and Escape closes it',
    run: async (form) => {
      await start(form);
      await item('spell attack')(form);
      const inPanel = await form.page.evaluate(`!!document.activeElement?.closest('.rte-menu--chip')`);
      await form.page.keyboard.press('Escape');
      await settled(form);
      const open = await form.page.locator('.rte-menu--chip').count();
      return { ok: Boolean(inPanel) && open === 0, saw: `focus in the panel: ${inPanel}; panel open after Escape: ${open === 1}` };
    },
  },
  menuAfter('a menu dismissed near a leftover /x on the same line', then(type('/x or /'), settled, keys('Escape', 'Backspace', 'Backspace'), settled)),
  menuAfter('a menu dismissed with no other / on the line', then(type('or /'), settled, keys('Escape', 'Backspace', 'Backspace'), settled)),
  menuAfter('Shift+Tab out, deleting the chip, and typing on', then(item('condition'), keys('Shift+Tab', 'Control+End', 'Backspace', 'Backspace'), type('and another sentence.'), keys('Enter'))),
  menuAfter('Enter pressed as fast as it can be typed', then(item('condition'), type('Prone'), keys('Enter', 'End'))),
  menuAfter('Escape from a chip’s panel', then(item('condition'), keys('Escape', 'End'))),
  menuAfter('a chip’s × while its panel is open', then(item('condition'), (f) => effect(f).locator('.rte-chip__remove').last().click(), keys('End'))),
  menuAfter('page Undo while a panel is open', then(item('condition'), (f) => f.press('Undo'), (f) => effect(f).click(), keys('Control+End'))),
  menuAfter('a click away and back with the menu open', then(type(' /'), (f) => f.page.locator('.statblock-header').click({ position: { x: 3, y: 3 } }), (f) => effect(f).click(), keys('Control+End', 'Backspace'))),
  menuAfter('a menu dismissed and its / retyped fast', then(type('/'), keys('Escape', 'Backspace'), type('/dam'), keys('Backspace', 'Backspace', 'Backspace', 'Backspace'))),
  {
    name: 'menu after Escape, delete, and / again at the same place', type: 'spell', expect: '`/` opens the menu',
    run: async (form) => {
      await start(form, 'Text /');
      await form.page.keyboard.press('Escape');
      await form.page.keyboard.press('Shift+ArrowLeft');
      await form.page.keyboard.type('/');
      await settled(form);
      const menu = await menuTitle(form);
      return { ok: menu === 'Insert', saw: `the / typed over the dismissed one: menu ${menu}` };
    },
  },
  {
    name: 'menu after a click away left a / behind', type: 'spell', expect: 'clicking back at the / or typing after it opens the menu again',
    run: async (form) => {
      await start(form, 'Text /');
      await settled(form);
      await form.page.locator('h3.callout__title').first().click();
      await effect(form).click();
      await form.page.keyboard.press('Control+End');
      await form.page.keyboard.type('dam');
      await settled(form);
      const menu = await menuTitle(form);
      return { ok: menu === 'Insert', saw: `menu ${menu}, text ${JSON.stringify(await stat(form, 'effect'))}` };
    },
  },
  {
    name: 'A-3 typing right after a chip', type: 'creature', expect: 'a space, or no gap that looks like one',
    run: async (form) => {
      await form.press('+ Trait', form.sheet());
      const card = await form.openCard('traits.0');
      await card.locator('.rte__content').click();
      await form.page.keyboard.type('Deals /damage roll');
      await settled(form);
      await form.page.keyboard.press('Enter');
      await form.page.keyboard.type('to the attacker');
      const text = String(((await form.entry()).stats.traits as { text: string }[])[0]!.text);
      return { ok: !/\}to/.test(text), saw: `${JSON.stringify(text)}, printed ${JSON.stringify(await form.page.locator('[data-card-path="traits.0"] > .page-line__content').innerText())}` };
    },
  },
  {
    name: 'A-4 Backspace over a /table', type: 'spell', expect: 'enough Backspaces remove it',
    run: async (form) => {
      await start(form, 'Text ');
      await item('table')(form);
      await form.page.keyboard.press('Control+End');
      for (let i = 0; i < 80; i++) await form.page.keyboard.press('Backspace');
      const text = await stat(form, 'effect');
      return { ok: !text.includes('|'), saw: `after 80: ${JSON.stringify(text)}` };
    },
  },
  {
    name: 'bold on a selection that ends in a space', type: 'spell', expect: 'it prints bold, with no asterisks',
    run: async (form, lab) => {
      await start(form, 'Each creature takes damage now.');
      await form.page.keyboard.press('Control+Home');
      await settled(form);
      // "Each creature " with its space, as dragging over words or Windows' double-click takes it.
      for (let i = 0; i < 14; i++) await form.page.keyboard.press('Shift+ArrowRight');
      await settled(form);
      await form.page.keyboard.press('Control+b');
      const text = await stat(form, 'effect');
      await form.name('Probe Spell');
      const again = String((await reopen(form, lab)).stats.effect);
      const shows = await effect(form).innerText();
      return { ok: !shows.includes('*'), saw: `stored ${JSON.stringify(text)}, reopened shows ${JSON.stringify(shows)}, then holds ${JSON.stringify(again)}` };
    },
  },
  {
    name: 'bold typed as a word and its space, then turned off', type: 'spell', expect: 'the word prints bold, with no asterisks',
    run: async (form, lab) => {
      await start(form, 'You have ');
      await form.page.keyboard.press('Control+b');
      await form.page.keyboard.type('Advantage ');
      await form.page.keyboard.press('Control+b');
      await form.page.keyboard.type('on it.');
      const text = await stat(form, 'effect');
      await form.name('Probe Spell');
      const again = String((await reopen(form, lab)).stats.effect);
      const shows = await effect(form).innerText();
      return { ok: !shows.includes('*'), saw: `stored ${JSON.stringify(text)}, reopened shows ${JSON.stringify(shows)}, holds ${JSON.stringify(again)}` };
    },
  },
  {
    name: 'Run-in heading on a selection that ends in a space', type: 'spell', expect: 'it prints as a heading, with no asterisks',
    run: async (form) => {
      await start(form, 'Each creature takes damage now.');
      await settled(form);
      await form.page.keyboard.press('Control+Home');
      await settled(form);
      for (let i = 0; i < 14; i++) await form.page.keyboard.press('Shift+ArrowRight');
      await settled(form);
      await form.press('Run-in heading', form.menu());
      const text = await stat(form, 'effect');
      return { ok: text === '***Each creature*** takes damage now.', saw: JSON.stringify(text) };
    },
  },
  {
    name: 'a run-in heading typed over, then bold turned off after a space', type: 'spell', expect: 'the heading prints bold italic, with no asterisks',
    run: async (form) => {
      await start(form);
      await item('run-in')(form);
      await form.page.keyboard.type('Using a slot. ');
      await form.page.keyboard.press('Control+b');
      await form.page.keyboard.press('Control+i');
      await form.page.keyboard.type('The damage rises.');
      const text = await stat(form, 'effect');
      return { ok: text === '***Using a slot.*** The damage rises.', saw: JSON.stringify(text) };
    },
  },
  {
    name: 'a link taken while italic is on', type: 'spell', expect: 'the link is italic, and typing goes on as italic',
    run: async (form) => {
      await start(form, 'Cast ');
      await form.page.keyboard.press('Control+i');
      await form.page.keyboard.type('@Fireball');
      await settled(form);
      await form.page.keyboard.press('Enter');
      await form.page.keyboard.press('Control+i');
      await form.page.keyboard.type(' now');
      const text = await stat(form, 'effect');
      return { ok: text === 'Cast *{ref:spell/fireball}* now', saw: JSON.stringify(text) };
    },
  },
  {
    name: 'a paragraph that starts with a number and a period', type: 'spell', expect: 'it prints as typed',
    run: async (form, lab) => {
      await start(form, 'First.');
      await form.page.keyboard.press('Enter');
      await form.page.keyboard.type('2. ');
      await form.page.keyboard.press('Backspace');
      await form.page.keyboard.type('is the least you can roll.');
      const text = await stat(form, 'effect');
      await form.name('Probe Spell');
      await reopen(form, lab);
      const shows = await effect(form).innerText();
      return { ok: !shows.includes('\\'), saw: `stored ${JSON.stringify(text)}, reopened shows ${JSON.stringify(shows)}` };
    },
  },
  {
    name: 'Shift+Enter in a table cell', type: 'spell', expect: 'the table survives a reopen',
    run: async (form, lab) => {
      await start(form);
      await item('table')(form);
      await form.page.keyboard.type('One');
      await form.page.keyboard.press('Shift+Enter');
      await form.page.keyboard.type('two');
      const text = await stat(form, 'effect');
      await form.name('Probe Spell');
      const again = String((await reopen(form, lab)).stats.effect);
      const tables = await effect(form).locator('table').count();
      const headers = await effect(form).locator('th').allInnerTexts();
      return { ok: tables === 1 && headers[0]!.includes('One'), saw: `stored ${JSON.stringify(text)}, reopened with ${tables} table(s), headers ${JSON.stringify(headers)}, holds ${JSON.stringify(again)}` };
    },
  },
  {
    name: 'a line after Shift+Enter that starts with a dash', type: 'spell', expect: 'it stays a line, or becomes a list everywhere',
    run: async (form, lab) => {
      await start(form, 'Choose one:');
      await form.page.keyboard.press('Shift+Enter');
      await form.page.keyboard.type('- fire');
      const text = await stat(form, 'effect');
      const before = await effect(form).locator('ul').count();
      await form.name('Probe Spell');
      const again = String((await reopen(form, lab)).stats.effect);
      return { ok: again === text && (await effect(form).locator('ul').count()) === before, saw: `stored ${JSON.stringify(text)}, reopened holds ${JSON.stringify(again)}, lists ${before} → ${await effect(form).locator('ul').count()}` };
    },
  },
  {
    name: 'Escape right after @', type: 'creature', expect: 'only the menu closes',
    run: async (form) => {
      await form.press('+ Trait', form.sheet());
      const card = await form.openCard('traits.0');
      await card.locator('.rte__content').click();
      await form.page.keyboard.type('See @');
      await settled(form);
      await form.page.keyboard.press('Escape');
      await settled(form);
      return { ok: (await card.count()) === 1, saw: (await card.count()) ? 'the card stayed open' : 'the whole card closed' };
    },
  },
  {
    name: 'an unfilled slot on a creature’s sheet', type: 'creature', expect: 'the sheet prints its label',
    run: async (form) => {
      await form.press('+ Trait', form.sheet());
      const card = await form.openCard('traits.0');
      await card.locator('.rte__content').click();
      await form.page.keyboard.type('/save or condition');
      await form.page.keyboard.press('Enter');
      const printed = await form.page.locator('[data-card-path="traits.0"] > .page-line__content').innerText();
      return { ok: !printed.includes('slot:'), saw: JSON.stringify(printed) };
    },
  },
  {
    name: 'a list first in a trait’s text', type: 'creature', expect: 'the sheet prints a list, as the editor shows one',
    run: async (form) => {
      await form.press('+ Trait', form.sheet());
      const card = await form.openCard('traits.0');
      await card.locator('.rte__content').click();
      await form.page.keyboard.type('- One');
      await form.page.keyboard.press('Enter');
      await form.page.keyboard.type('Two');
      const line = form.page.locator('[data-card-path="traits.0"] > .page-line__content');
      return { ok: (await line.locator('li').count()) === 2, saw: `${await line.locator('li').count()} list items; prints ${JSON.stringify(await line.innerText())}` };
    },
  },
  {
    name: 'the first press under a table’s editor', type: 'species', expect: 'it does what it says',
    run: async (form) => {
      await form.press('Add a trait…', form.sheet());
      const card = await form.openCard('traits.0');
      await card.locator('.rte__content').click();
      await item('table')(form);
      await form.page.keyboard.type('One');
      await card.getByRole('button', { name: '+ Grant' }).click();
      const rows = await card.getByLabel('Grant 1 kind').count();
      return { ok: rows === 1, saw: `${rows} grant rows after one press` };
    },
  },
  ...(['', 'evaluator'] as const).map((author): Probe => ({
    name: `problems for 2.7 hit dice ${author ? 'with an author' : 'on a first visit, no author'}`, type: 'creature', from: 'troll', author, expect: 'a whole number is kept, or a problem names the hit dice',
    run: async (form) => {
      await form.number('Hit dice', '2.7');
      await settled(form);
      const problems = await form.problems();
      const hp = /HP\n?([^\n]*)/.exec(await form.sheetText())?.[1];
      // A whole-number control rounds what's typed, so there may be nothing left to report.
      const kept = (await form.entry()).stats.hitDice as number;
      return { ok: Number.isInteger(kept) || problems.some((p) => /hit dice/i.test(p)), saw: `holds ${kept}; problems ${JSON.stringify(problems)}; the sheet prints HP ${hp}` };
    },
  })),
  {
    name: 'emptying an effect’s name', type: 'condition', from: 'fading', expect: 'a problem, which opens that effect',
    run: async (form) => {
      await form.fill('Effect 2 name', '', await form.openCard('effects.1'));
      await form.done();
      const problems = await form.problems();
      // The entry's name and author have problems of their own on a copy.
      const about = problems.filter((p) => !/^(Name|Author):/.test(p)).at(-1);
      if (!about) return { ok: false, saw: `no problem: ${JSON.stringify(problems)}` };
      await form.page.locator('.page-margin button').filter({ hasText: about }).first().click();
      await settled(form);
      return { ok: (await form.card('effects.1').count()) === 1, saw: `${JSON.stringify(problems)}; opened ${JSON.stringify(await form.page.locator('[data-card-body]').evaluateAll((all) => all.map((e) => e.getAttribute('data-card-body'))))}` };
    },
  },
  {
    name: 'a problem after an empty effect', type: 'condition', from: 'fading', expect: 'the link opens the effect it is about',
    run: async (form) => {
      // A new effect, moved to the front and left blank; then the last effect loses its text.
      await form.press('+ Effect', form.sheet());
      for (let i = 0; i < 4; i++) await form.press(/^Earlier/);
      await form.done();
      const card = await form.openCard('effects.4');
      await form.editor('Text', card).click();
      await form.page.keyboard.press('Control+a');
      await form.page.keyboard.press('Backspace');
      await form.done();
      const problems = await form.problems();
      // The entry's name and author have problems of their own on a copy.
      const about = problems.filter((p) => !/^(Name|Author):/.test(p)).at(-1);
      if (!about) return { ok: false, saw: `no problem: ${JSON.stringify(problems)}` };
      await form.page.locator('.page-margin button').filter({ hasText: about }).first().click();
      await settled(form);
      return { ok: (await form.card('effects.4').count()) === 1, saw: `${JSON.stringify(problems)}; opened ${JSON.stringify(await form.page.locator('[data-card-body]').evaluateAll((all) => all.map((e) => e.getAttribute('data-card-body'))))}` };
    },
  },
  {
    name: 'linking a new option from another in the same draft', type: 'class', expect: '`@` offers it',
    run: async (form, lab) => {
      const offers = async () => {
        const card = await form.openCard('optionLists.0.options.1');
        await card.locator('.rte__content[aria-label="Text"]').click();
        await form.page.keyboard.type('See @Zephyr');
        await settled(form);
        return (await form.menu().locator('[role=option]').allInnerTexts()).map((t) => t.replace(/\n/g, ' '));
      };
      await form.name('Probe Class');
      await form.press('+ Option list', form.sheet());
      await form.fill('Option name', 'Zephyr Step', await form.openCard('optionLists.0.options.0'));
      await form.done();
      await form.press('+ Option', form.sheet());
      const fresh = await offers();
      await reopen(form, lab);
      const saved = await offers();
      return { ok: fresh.some((t) => t.startsWith('Zephyr Step')), saw: `before saving: ${JSON.stringify(fresh)}; after saving and reopening: ${JSON.stringify(saved)}` };
    },
  },
];

if (import.meta.url === `file://${process.argv[1]}`) await runProbes(PROBES, 'snapshots/evaluate/probes.json');
