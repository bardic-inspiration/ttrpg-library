// Lens C's proof of the census (issue #925): each row a change moved is worked in the built form, so `follows` is what the page does
// and not what its source suggests. Each check says what it saw and whether the row's claim holds. `npx tsx
// scripts/evaluate-create/census-checks.ts` (after `npm run build`) writes CHECKS (default `snapshots/evaluate/census-checks.json`);
// `standards.ts` adds it to the results. `ONLY=DC` runs the checks whose name holds it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openLab, type Form, type Lab } from './driver.ts';

const OUT = process.env.CHECKS ?? join(process.cwd(), 'snapshots/evaluate/census-checks.json');

interface Check {
  type: string;
  id?: string;
  run: (form: Form) => Promise<{ saw: unknown; holds: boolean }>;
}

const rows = (form: Form, selector: string) => form.page.locator(selector).count();

/** Opens a card and puts the cursor at the end of its first text. */
async function caretIn(form: Form, card: string): Promise<void> {
  await form.openCard(card);
  await form.card(card).locator('.rte__content').first().click();
  await form.page.keyboard.press('Control+End');
}

async function slash(form: Form, item: string): Promise<void> {
  await form.page.keyboard.type(' /');
  await form.page.waitForSelector('.rte-menu');
  await form.page.keyboard.type(item);
  await form.settle();
  await form.page.keyboard.press('Enter');
  await form.settle();
}

/** The labels of the open panel's controls, and its main button. */
const panel = async (form: Form): Promise<{ controls: string[]; button: string }> => {
  const at = form.page.locator('.rte-menu--chip').first();
  if (!(await at.count())) return { controls: [], button: '' };
  return at.evaluate((el) => ({
    controls: [...el.querySelectorAll('select, input, [role=spinbutton], button[aria-haspopup]')].map((c) => c.getAttribute('aria-label') ?? c.textContent?.trim() ?? ''),
    button: el.querySelector('.slot-editor__foot button')?.textContent ?? '',
  }));
};

/** Adds a value from `/`, then presses it: the same form must open again on it. */
const reopens = (item: string, chip: 'token' | 'words', type = 'creature', id = 'troll', card = 'traits.0', words = /./): Check => ({
  type,
  id,
  run: async (form) => {
    await caretIn(form, card);
    await slash(form, item);
    const added = await panel(form);
    await form.page.locator('.rte-menu--chip .slot-editor__foot button').click();
    await form.settle();
    const scope = form.card(card);
    const target = chip === 'token' ? scope.locator('.rte-chip[data-kind=token] .rte-chip__words').last() : scope.locator('.rte-value').filter({ hasText: words }).last();
    await target.click();
    await form.settle();
    const again = await panel(form);
    // The last value's words: a linked shape beside them opens its link instead.
    return { saw: { added, again }, holds: again.button === 'Update' && again.controls.join() === added.controls.join() };
  },
});

const CHECKS: Record<string, Check> = {
  'damage, creature text: the form adds it and opens again': reopens('damage roll', 'token'),
  'DC, creature text: the form adds it and opens again': reopens('save dc', 'token'),
  'attack bonus, creature text: the form adds it and opens again': reopens('attack bonus', 'token'),
  'ability modifier, creature text: the form adds it and opens again': reopens('ability modifier', 'token'),
  'damage, other text: the form adds it and opens again from its words': reopens('damage', 'words', 'species', 'dragonborn', 'traits.1'),
  'dice, other text: the form adds it and opens again from its words': reopens('dice', 'words', 'species', 'dragonborn', 'traits.1'),
  'area, text: the form adds it and opens again from its words': reopens('area', 'words', 'species', 'dragonborn', 'traits.1', /foot/),
  'condition, text: added and reopened in the list of conditions': {
    type: 'species',
    id: 'dragonborn',
    run: async (form) => {
      await caretIn(form, 'traits.1');
      await slash(form, 'condition');
      const added = await rows(form, '.rte-menu--chip [role=option]');
      await form.page.keyboard.press('Enter');
      await form.settle();
      await form.card('traits.1').locator('.rte-chip[data-kind=ref] .rte-chip__words').last().click();
      await form.settle();
      const again = await rows(form, '.rte-menu--chip [role=option]');
      return { saw: { added, again }, holds: added === 15 && again === 15 };
    },
  },
  'damage, typed in creature text: it becomes a value': {
    type: 'creature',
    id: 'troll',
    run: async (form) => {
      await form.page.waitForLoadState('networkidle');
      await caretIn(form, 'traits.0');
      const before = await rows(form, '[data-card-body="traits.0"] .rte-chip[data-kind=token]');
      await form.page.keyboard.type(' 3 (1d6) Fire damage.', { delay: 20 });
      await form.settle();
      const after = await rows(form, '[data-card-body="traits.0"] .rte-chip[data-kind=token]');
      return { saw: { before, after }, holds: after === before + 1 };
    },
  },
  'damage, an action and a weapon: rows of the same fields': {
    type: 'equipment',
    id: 'hooked-glaive',
    run: async (form) => {
      const weapon = await form.sheet().getByRole('textbox', { name: 'Damage: number of dice' }).count();
      await form.close();
      const action = await lab.form('creature', 'troll');
      await action.openCard('actions.1');
      const row = await action.card('actions.1').getByRole('textbox', { name: 'Damage 1: number of dice' }).count();
      await action.close();
      return { saw: { weapon, row }, holds: weapon === 1 && row === 1 };
    },
  },
  'damage rolls of an action: the order can be changed': {
    type: 'creature',
    id: 'troll',
    run: async (form) => {
      await form.openCard('actions.1');
      await form.press('+ Damage', form.card('actions.1'));
      const moves = await form.card('actions.1').getByRole('button', { name: /^(Earlier|Later): damage/i }).count();
      return { saw: { moves }, holds: moves > 0 };
    },
  },
  'area, whom a save targets: the area form beside the line': {
    type: 'creature',
    id: 'aboleth',
    run: async (form) => {
      await form.openCard('actions.2');
      await form.press('+ Area', form.card('actions.2'));
      const fields = await form.page.locator('.slot-editor .page-field__label:visible').allTextContents();
      return { saw: { fields }, holds: fields.includes('Shape') && fields.includes('Size') };
    },
  },
  'area, the Range line: a width for a line and a height for a cylinder': {
    type: 'spell',
    id: 'fire-bolt',
    run: async (form) => {
      await form.press('+ Area', form.sheet());
      const saw: Record<string, string[]> = {};
      for (const shape of ['line', 'cylinder']) {
        await form.sheet().locator('select[aria-label="Area shape"], select[aria-label="Area"]').first().selectOption(shape);
        await form.settle();
        const add = form.sheet().getByRole('button', { name: /^\+ (Width|Height)$/i });
        saw[shape] = await add.allTextContents();
      }
      return { saw, holds: saw.line!.join().includes('idth') && saw.cylinder!.join().includes('eight') };
    },
  },
  'condition immunities: a chip each': {
    type: 'creature',
    id: 'gelatinous-cube',
    run: async (form) => {
      await form.openCard('immunities');
      const chips = await form.card('immunities').getByRole('group', { name: /condition/i }).locator('button[aria-pressed]').count();
      return { saw: { chips }, holds: chips >= 15 };
    },
  },
  'a list of links, gear: a row\'s entry is changed in place': {
    type: 'creature',
    id: 'goblin-cutthroat',
    run: async (form) => {
      await form.openCard('gear');
      const pickers = await form.card('gear').getByRole('combobox').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
      return { saw: { pickers }, holds: pickers.some((label) => /1$/.test(label ?? '')) };
    },
  },
  'a list of links, spells: a row\'s spell is changed in place': {
    type: 'creature',
    id: 'mage',
    run: async (form) => {
      await form.openCard('spellcasting');
      const pickers = await form.card('spellcasting').getByRole('combobox', { name: /^Spell \d+$/ }).count();
      return { saw: { pickers }, holds: pickers > 0 };
    },
  },
  'a list of links, a class\'s tools: a picker per row': {
    type: 'class',
    id: 'barbarian',
    run: async (form) => {
      await form.page.getByRole('button', { name: 'None', exact: true }).first().click();
      await form.settle();
      const boxes = await form.page.locator('.page-editor-card').getByRole('combobox').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')));
      return { saw: { boxes }, holds: boxes.length > 0 };
    },
  },
  'links in one-line texts: no code is shown': {
    type: 'spell',
    id: 'divine-smite',
    run: async (form) => {
      const text = await form.editor('Trigger', form.sheet()).innerText();
      return { saw: text, holds: !text.includes('{') };
    },
  },
  'a stat block: the page\'s own controls': {
    type: 'spell',
    id: 'summon-dragon',
    run: async (form) => {
      await form.openCard('statBlocks.0');
      const saw = { scrubbed: await form.card('statBlocks.0').getByRole('spinbutton').count(), numberFields: await rows(form, '.number-field'), texts: await form.card('statBlocks.0').getByRole('textbox').count() };
      return { saw, holds: saw.scrubbed === 6 && saw.numberFields === 0 };
    },
  },
  'a number a phrase asks for: scrubbed, a distance in fives': {
    type: 'species',
    id: 'dragonborn',
    run: async (form) => {
      await caretIn(form, 'traits.1');
      await slash(form, 'area');
      const size = form.page.locator('.slot-editor [role=spinbutton][aria-label="Size"]');
      const before = await size.textContent();
      await size.focus();
      await form.page.keyboard.press('ArrowUp');
      await form.settle();
      const after = await size.textContent();
      return { saw: { before, after }, holds: Number.parseInt(after!) - Number.parseInt(before!) === 5 };
    },
  },
  'a spell\'s range in feet: steps of 5': {
    type: 'spell',
    id: 'fire-bolt',
    run: async (form) => {
      const range = form.sheet().getByRole('spinbutton', { name: 'Range distance' });
      const before = await range.textContent();
      await range.focus();
      await form.page.keyboard.press('ArrowUp');
      await form.settle();
      const after = await range.textContent();
      return { saw: { before, after }, holds: Number(after) - Number(before) === 5 };
    },
  },
  'a second size: an add with an ×': {
    type: 'creature',
    run: async (form) => {
      await form.press('+ Second size or swarm', form.sheet());
      await form.press('+ Second size');
      const removes = await form.page.locator('.page-editor-card').getByRole('button', { name: /^Remove .*size/i }).count();
      return { saw: { removes }, holds: removes === 1 };
    },
  },
  'the most Dexterity adds: an add with an ×': {
    type: 'equipment',
    id: 'silvered-chain-coat',
    run: async (form) => {
      const add = await form.sheet().getByRole('button', { name: '+ Max', exact: true }).count();
      if (add) await form.press('+ Max', form.sheet());
      const removes = await form.sheet().getByRole('button', { name: /^Remove .*max/i }).count();
      return { saw: { add, removes }, holds: removes === 1 };
    },
  },
  'equipment variants: an add, ↑ and ↓, and × on their heading': {
    type: 'equipment',
    run: async (form) => {
      await form.press('+ Variant', form.sheet());
      await form.press('+ Variant', form.sheet());
      const saw = { moves: await form.sheet().getByRole('button', { name: /(Earlier|Later|Move).*variant/i }).count(), all: await form.sheet().getByRole('button', { name: /^Remove variants$/i }).count() };
      return { saw, holds: saw.moves > 0 && saw.all === 1 };
    },
  },
  'a breath and charges: not offered as text': {
    type: 'creature',
    id: 'troll',
    run: async (form) => {
      await caretIn(form, 'traits.0');
      await form.page.keyboard.type(' /');
      await form.page.waitForSelector('.rte-menu');
      const items = await form.page.locator('.rte-menu .option-list__item span:first-child').allTextContents();
      return { saw: items, holds: !items.some((item) => /recharge breath|charges and recharge|attack with/i.test(item)) };
    },
  },
};

const only = process.env.ONLY;
const lab: Lab = await openLab();
const results: { name: string; saw: unknown; holds: boolean }[] = [];
// Three pages at a time: more, and a load outlasts the driver's wait.
const waiting = Object.entries(CHECKS).filter(([name]) => !only || name.includes(only));
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [name, check] = next;
      const form = await lab.form(check.type, check.id);
      const result = await check.run(form).catch((error: Error) => ({ saw: `failed: ${error.message.split('\n')[0]}`, holds: false }));
      await form.close();
      results.push({ name, ...result });
    }
  }),
);
results.sort((a, b) => a.name.localeCompare(b.name));
await lab.close();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(results, null, 1)}\n`);
for (const r of results) console.log(r.holds ? 'ok  ' : 'NO  ', r.name, r.holds ? '' : JSON.stringify(r.saw).slice(0, 400));
