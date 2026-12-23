// A test aid for the create forms' /evaluate rounds, lens B: the rules a control's own handler keeps, or doesn't. Each pass works the
// real controls of a blank or copied page, then says what the sheet held before and after, so a rule that lives in a click is tested
// by the click (`rule-coverage.ts` runs them).
import type { Locator, Page } from 'playwright';
import { caseUrl } from './cases.ts';
import type { Opened } from './perturb.ts';
import { SETTLE_MS, readPage, type Bench, type Reading } from './read-sheet.ts';

export interface ControlPass {
  id: string;
  /** What a reader would do. */
  steps: string;
  /** What the rules say should follow. */
  expected: string;
  /** What did: named pieces of the sheet, and the problems. */
  saw: Record<string, unknown>;
  holds: boolean;
}

const at = (page: Page, path: string): Locator => page.locator(`[data-control-path="${path}"]`).first();
const settle = (page: Page) => page.waitForTimeout(SETTLE_MS + 60);
const read = async (page: Page): Promise<Reading> => (await page.evaluate(readPage(undefined))) as Reading;
const pick = async (page: Page, path: string, value: string) => { await at(page, path).selectOption(value); await settle(page); };
const press = async (page: Page, target: Locator) => { await target.click(); await settle(page); };
const chip = (page: Page, name: string, exact = true): Locator => page.getByRole('button', { name, exact }).first();
/** Types a number into a scrubbed value. */
const type = async (page: Page, target: Locator, value: string) => {
  await target.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
  await settle(page);
};
const openCard = async (page: Page, path: string) => press(page, page.locator(`[data-card-path="${path}"] > .page-line__trigger`).first());
const messages = (r: Reading): string[] => r.problems.map((p) => p.message).filter((m) => !/^(Author|Summary|Name)\b/.test(m));

export async function runControls(bench: Bench, openedOf: (key: string) => Opened): Promise<ControlPass[]> {
  const blank = async (page: Page, form: string) => {
    await page.goto(caseUrl(bench.url, { type: form }));
    await page.waitForSelector('.page-form', { timeout: 20000 });
    await settle(page);
  };
  const passes: { id: string; steps: string; expected: string; run: (page: Page) => Promise<{ saw: Record<string, unknown>; holds: boolean }> }[] = [
    {
      id: 'troll-plate', steps: 'Copy the Troll, choose Plate Armor beside AC, then set DEX from 13 to 23.', expected: 'AC reads 18, or the page says the armor gives 18.',
      run: async (page) => {
        await bench.open(page, openedOf('creature/troll'));
        const start = await read(page);
        await pick(page, 'ac.note', 'plate armor');
        const armored = await read(page);
        await type(page, at(page, 'abilities.dex'), '23');
        const after = await read(page);
        return { saw: { start: start.text['fact AC'], armored: armored.text['fact AC'], dex: after.text['ability DEX'], after: after.text['fact AC'], problems: messages(after), chips: after.chips }, holds: /18/.test(after.text['fact AC']!) || messages(after).some((m) => /AC|Armor/.test(m)) };
      },
    },
    {
      id: 'attack-ability', steps: 'Copy the Troll, open Rend, and change its attack ability from STR to DEX.', expected: 'The damage adds DEX too.',
      run: async (page) => {
        await bench.open(page, openedOf('creature/troll'));
        const before = (await read(page)).text['line actions.1'];
        await openCard(page, 'actions.1');
        await pick(page, 'actions.1.ability', 'dex');
        await page.keyboard.press('Escape');
        const after = (await read(page)).text['line actions.1'];
        return { saw: { before, after }, holds: /\+ 1\)/.test(after ?? '') };
      },
    },
    {
      id: 'blank-attack', steps: 'On a blank creature, add an action, and change it to a ranged attack.', expected: 'It starts as a melee attack with STR and reach 5, then uses DEX.',
      run: async (page) => {
        await blank(page, 'creature');
        await press(page, chip(page, 'Actions', false));
        const melee = await at(page, 'actions.0.ability').inputValue();
        await pick(page, 'actions.0.kind', 'ranged-attack');
        const ranged = await at(page, 'actions.0.ability').inputValue();
        return { saw: { melee, ranged, line: (await read(page)).text['line actions.0']?.slice(0, 160) }, holds: melee === 'str' && ranged === 'dex' };
      },
    },
    {
      id: 'casting-amount', steps: 'On a blank spell, set 10 minutes, then change the unit to Action.', expected: 'The casting time is one action.',
      run: async (page) => {
        await blank(page, 'spell');
        await pick(page, 'castingTime.unit', 'minute');
        await type(page, at(page, 'castingTime.amount'), '10');
        const minutes = (await read(page)).text['fact Casting Time'];
        await pick(page, 'castingTime.unit', 'action');
        const action = (await read(page)).text['fact Casting Time'];
        return { saw: { minutes, action }, holds: !/10/.test(action ?? '10') };
      },
    },
    {
      id: 'feet-to-miles', steps: 'Copy Fire Bolt (120 feet) and change feet to miles.', expected: 'The distance is asked for again, or starts at 1.',
      run: async (page) => {
        await bench.open(page, openedOf('spell/fire-bolt'));
        const before = (await read(page)).text['fact Range'];
        await pick(page, 'range', 'miles');
        const after = (await read(page)).text['fact Range'];
        return { saw: { before, after }, holds: !/120/.test(after ?? '') };
      },
    },
    {
      id: 'level-to-cantrip', steps: 'Copy Burning Hands and set its level to Cantrip, then follow the problem it brings.', expected: 'The higher-level text can be read, moved, or removed.',
      run: async (page) => {
        await bench.open(page, openedOf('spell/burning-hands'));
        const start = await read(page);
        await bench.edit(page, { ...openedOf('spell/burning-hands'), entry: { ...openedOf('spell/burning-hands').entry, stats: { ...(openedOf('spell/burning-hands').entry.stats as object), level: 0 } } });
        const after = await read(page);
        const link = page.locator('.page-margin__problem', { hasText: /higher/i }).first();
        const said = (await link.count()) > 0 ? await link.textContent() : null;
        if (said) await press(page, link);
        const focused = await page.evaluate(`(() => { const e = document.activeElement; return e.getAttribute('data-control-path') ?? e.className; })()`);
        const box = await at(page, 'higherLevels').count();
        return { saw: { textBefore: Object.keys(start.text).filter((k) => k.startsWith('section')), textAfter: Object.keys(after.text).filter((k) => k.startsWith('section')), problems: messages(after), said, focused, higherLevelsControls: box }, holds: box > 0 };
      },
    },
    {
      id: 'attunement-off', steps: 'Copy the Wand of Fireballs (“by a Spellcaster”) and turn off Requires attunement.', expected: 'The requirement goes with it.',
      run: async (page) => {
        await bench.open(page, openedOf('item/wand-of-fireballs'));
        await press(page, at(page, 'attunement'));
        const after = await read(page);
        return { saw: { header: after.text.header, problems: messages(after) }, holds: !messages(after).some((m) => /requirement/i.test(m)) && (await at(page, 'attunement.requirement').count()) === 0 };
      },
    },
    {
      id: 'item-save-dc', steps: 'On a copy of the Wand of Fireballs, take Fireball’s save DC out and add it again.', expected: 'It starts at 15, a level 3 spell’s.',
      run: async (page) => {
        const opened = openedOf('item/wand-of-fireballs');
        await bench.open(page, opened);
        await bench.edit(page, { ...opened, entry: { ...opened.entry, stats: { ...(opened.entry.stats as object), spells: [{ spell: { ref: 'spell/fireball' }, chargeCost: 1 }] } } });
        await openCard(page, 'spells');
        await press(page, page.locator('[data-control-path="spells.0"]').getByRole('button', { name: /Save DC/ }).first());
        const dc = await at(page, 'spells.0.saveDc').evaluate((el) => (el as HTMLInputElement).value ?? el.textContent);
        const text = await at(page, 'spells.0.saveDc').textContent();
        return { saw: { dc: text || dc }, holds: (text || dc) === '15' };
      },
    },
    {
      id: 'ammunition-on', steps: 'On blank equipment, choose Martial Ranged Weapons, then turn on Ammunition.', expected: 'A range and an ammunition appear. Without it, the page says a ranged weapon needs one.',
      run: async (page) => {
        await blank(page, 'equipment');
        await at(page, 'name').fill('Zebra Launcher');
        await at(page, 'summary').fill('A launcher for testing the rules.');
        await pick(page, 'group', 'martial-ranged-weapons');
        const bare = await read(page);
        await openCard(page, 'weapon.properties');
        await press(page, chip(page, 'Ammunition'));
        const after = await read(page);
        return { saw: { withoutAmmunition: messages(bare), properties: after.text['line weapon.properties'], problems: messages(after) }, holds: messages(bare).length > 0 };
      },
    },
    {
      id: 'versatile-on', steps: 'On a blank Martial Melee weapon that deals 1d10, turn on Versatile.', expected: 'Two hands deal 1d12.',
      run: async (page) => {
        const opened = openedOf('equipment/hooked-glaive');
        await bench.open(page, opened);
        const weapon = (opened.entry.stats as { weapon: object }).weapon;
        await bench.edit(page, { ...opened, entry: { ...opened.entry, stats: { ...(opened.entry.stats as object), weapon: { ...weapon, damage: { dice: '1d10', type: 'slashing' }, properties: undefined } } } });
        await openCard(page, 'weapon.properties');
        await press(page, chip(page, 'Versatile'));
        const after = await read(page);
        return { saw: { damage: after.text['fact Damage'], properties: after.text['line weapon.properties'], problems: messages(after) }, holds: /1d12/.test(after.text['line weapon.properties'] ?? '') };
      },
    },
    {
      id: 'new-armor', steps: 'On blank equipment, choose Medium Armor.', expected: 'It adds DEX, max 2.',
      run: async (page) => {
        await blank(page, 'equipment');
        await pick(page, 'group', 'medium-armor');
        const ac = (await read(page)).text['fact Armor Class'];
        return { saw: { ac }, holds: /\[on\].*Dex.*\[on\].*max.*2/i.test(ac ?? '') };
      },
    },
    {
      id: 'armor-regroup', steps: 'Then change the group to Heavy Armor.', expected: 'It adds no DEX, or the page says heavy armor doesn’t.',
      run: async (page) => {
        await blank(page, 'equipment');
        await at(page, 'name').fill('Zebra Plate');
        await at(page, 'summary').fill('A suit for testing the rules.');
        await pick(page, 'group', 'medium-armor');
        await pick(page, 'group', 'heavy-armor');
        const after = await read(page);
        return { saw: { ac: after.text['fact Armor Class'], problems: messages(after) }, holds: /\[off\].*Dex/i.test(after.text['fact Armor Class'] ?? '') || messages(after).length > 0 };
      },
    },
    {
      id: 'training-follows', steps: 'Copy the Barbarian, open Armor, and turn off Shields.', expected: 'The printed armor follows.',
      run: async (page) => {
        await bench.open(page, openedOf('class/barbarian'));
        const before = (await read(page)).text['line armor'];
        await openCard(page, 'armor');
        await press(page, chip(page, 'Shields'));
        const after = (await read(page)).text['line armor'];
        return { saw: { before, after }, holds: /Shield/.test(before ?? '') && !/Shield/.test((after ?? '').split('Printed')[0]!.split('[')[0]!) };
      },
    },
    {
      id: 'prepared-run', steps: 'On a blank class, add Spellcasting and Cantrips, and set the cantrips at level 1 to 5.', expected: 'The levels that had the same count follow, and the page says the count falls at level 4.',
      run: async (page) => {
        await blank(page, 'class');
        await at(page, 'name').fill('Zebra Keeper');
        await at(page, 'summary').fill('A class for testing the rules of the form.');
        await press(page, chip(page, 'Spellcasting', false));
        await press(page, at(page, 'spellcasting.cantrips'));
        const counts = () => page.locator('[data-control-path^="spellcasting.cantrips."]').allTextContents();
        const before = await counts();
        await type(page, at(page, 'spellcasting.cantrips.0'), '5');
        const after = await counts();
        const problems = messages(await read(page));
        return { saw: { before: before.join(' '), after: after.join(' '), problems }, holds: after[1] === '5' && problems.some((m) => /cantrip|fall/i.test(m)) };
      },
    },
    {
      id: 'feat-category', steps: 'Copy Grappler (General, level 4) and choose Epic Boon.', expected: 'The level it needs becomes 19, or the page says so.',
      run: async (page) => {
        await bench.open(page, openedOf('feat/grappler'));
        await pick(page, 'category', 'epic-boon');
        const after = await read(page);
        return { saw: { header: after.text.header, prerequisites: after.text['line prerequisites'], problems: messages(after) }, holds: /19/.test(JSON.stringify([after.text['line prerequisites'], messages(after)])) };
      },
    },
    {
      id: 'species-size', steps: 'On a blank species, add a height, then change Medium to Large.', expected: 'The height becomes a Large creature’s.',
      run: async (page) => {
        await blank(page, 'species');
        await press(page, at(page, 'sizes.0.height'));
        const medium = (await read(page)).text['fact Size'];
        await pick(page, 'sizes.0.size', 'large');
        const large = (await read(page)).text['fact Size'];
        return { saw: { medium, large }, holds: !/4\D+7/.test(large ?? '') };
      },
    },
    {
      id: 'rescale-armor', steps: 'Copy the Goblin Warren King (chain shirt, shield) and rescale it to CR 13.', expected: 'The armor and AC still agree, or the preview says they don’t.',
      run: async (page) => {
        await bench.open(page, openedOf('creature/goblin-warren-king'));
        const before = (await read(page)).text['fact AC'];
        await page.getByRole('button', { name: 'More', exact: true }).first().click();
        await page.getByText('Rescale', { exact: true }).first().click();
        await page.waitForTimeout(200);
        const dialog = page.locator('#create-rescale');
        await dialog.getByRole('button', { name: '13', exact: true }).click();
        await page.waitForTimeout(150);
        const preview = ((await dialog.textContent()) ?? '').replace(/\s+/g, ' ').slice(-420);
        await dialog.getByRole('button', { name: 'Apply' }).click();
        await settle(page);
        const after = await read(page);
        return { saw: { before, preview, after: after.text['fact AC'], problems: messages(after) }, holds: /armor (?:no|doesn)/i.test(preview) };
      },
    },
  ];
  const results = await bench.over(passes, async (page, { run, ...pass }): Promise<ControlPass> => {
    try {
      return { ...pass, ...(await run(page)) };
    } catch (error) {
      return { ...pass, saw: { notRun: String(error).split('\n')[0]!.slice(0, 200) }, holds: false };
    }
  });

  // Every rule check waits for the envelope: on a page whose guest gave no author, a broken rule brings no problem.
  const gate = async (author: string) => {
    const page = await bench.newPage(undefined, author);
    const out: Record<string, string[]> = {};
    for (const [key, change] of [['spell/fire-bolt', { duration: { kind: 'instantaneous', concentration: true } }], ['equipment/hooked-glaive', { cost: undefined }], ['item/wand-of-fireballs', { charges: undefined }], ['creature/troll', { speed: { walk: 33 } }], ['background/soldier', { equipment: [{ gp: 75 }] }], ['feat/grappler', { category: 'epic-boon' }]] as const) {
      const opened = openedOf(key);
      await bench.open(page, opened);
      await bench.edit(page, { ...opened, entry: { ...opened.entry, stats: { ...(opened.entry.stats as object), ...change } } });
      out[key] = (await read(page)).problems.map((p) => p.message);
    }
    await page.close();
    return out;
  };
  const [without, withOne] = [await gate(''), await gate('Rule Tester')];
  // The ruleset's checks also wait for the stats' schema: one empty field hides them all.
  const half = await bench.newPage();
  const bolt = openedOf('spell/fire-bolt');
  await bench.open(half, bolt);
  const broken = { ...(bolt.entry.stats as object), duration: { kind: 'instantaneous', concentration: true } };
  await bench.edit(half, { ...bolt, entry: { ...bolt.entry, stats: { ...broken, effect: '' } } });
  const empty = messages(await read(half));
  await bench.edit(half, { ...bolt, entry: { ...bolt.entry, stats: broken } });
  const filled = messages(await read(half));
  await half.close();
  results.push({
    id: 'schema-gate', steps: 'Copy Fire Bolt, turn on Concentration, and empty the Effect. Then write the Effect again.', expected: 'The Concentration problem shows both times.',
    saw: { effectEmpty: empty, effectWritten: filled }, holds: empty.some((m) => /concentration/i.test(m)),
  });
  results.push({
    id: 'author-gate', steps: 'As a guest with no author set, break one rule on a copy in each of six forms. Then do the same with an author.', expected: 'The broken rule is named either way.',
    saw: { withoutAuthor: without, withAuthor: withOne }, holds: Object.keys(without).every((k) => without[k]!.some((m) => !/^Author/.test(m))),
  });
  return results;
}
