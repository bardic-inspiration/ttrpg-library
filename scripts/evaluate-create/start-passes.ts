// A test aid for the create forms' /evaluate rounds, lens B: the rules a form keeps when a control is used, by starting with a value or
// offering one. Changing a stored value doesn't show these, so each works the real control. `rule-coverage.ts` runs them with
// `control-passes.ts`; `npx tsx scripts/evaluate-create/start-passes.ts` runs them alone and prints what each saw.
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from 'playwright';
import { caseUrl } from './cases.ts';
import type { ControlPass } from './control-passes.ts';
import { loadLibraryFiles } from './library-breaks.ts';
import type { Opened } from './perturb.ts';
import { SETTLE_MS, readPage, startBench, type Bench, type Reading } from './read-sheet.ts';

const at = (page: Page, path: string): Locator => page.locator(`[data-control-path="${path}"]`).first();
const settle = (page: Page) => page.waitForTimeout(SETTLE_MS + 300);
const read = async (page: Page): Promise<Reading> => (await page.evaluate(readPage(undefined))) as Reading;
const press = async (page: Page, target: Locator) => { await target.click(); await settle(page); };
const button = (page: Page, name: string | RegExp): Locator => page.getByRole('button', { name, exact: typeof name === 'string' }).locator('visible=true').first();
const pick = async (page: Page, path: string, value: string) => { await at(page, path).selectOption(value); await settle(page); };
const openCard = async (page: Page, path: string) => press(page, page.locator(`[data-card-path="${path}"] > .page-line__trigger`).first());
const fill = async (page: Page, path: string, value: string) => { await at(page, path).fill(value); await at(page, path).press('Tab'); await settle(page); };
const value = async (page: Page, path: string) => ((await at(page, path).count()) ? at(page, path).evaluate((el) => (el as HTMLSelectElement).value ?? el.getAttribute('aria-pressed') ?? el.textContent) : null);
const pressed = async (target: Locator) => ((await target.count()) ? target.getAttribute('aria-pressed') : null);

type Outcome = { saw: Record<string, unknown>; holds: boolean };
interface Pass { id: string; steps: string; expected: string; run: (page: Page) => Promise<Outcome> }

export async function runStarts(bench: Bench, openedOf: (key: string) => Opened): Promise<ControlPass[]> {
  const blank = async (page: Page, form: string) => {
    await page.goto(caseUrl(bench.url, { type: form }));
    await page.waitForSelector('.page-form', { timeout: 20000 });
    await settle(page);
  };
  const stats = (opened: Opened, change: object): Opened => ({ ...opened, entry: { ...opened.entry, stats: { ...(opened.entry.stats as object), ...change } } });
  const passes: Pass[] = [
    {
      id: 'weapon-offer', steps: 'On a blank creature, add an action and name it Longsword. Press Use Longsword.', expected: 'Its die, type, and reach follow, and Longsword is in Gear.',
      run: async (page) => {
        await blank(page, 'creature');
        await press(page, button(page, '+ Action'));
        await fill(page, 'actions.0.name', 'Longsword');
        const offer = button(page, 'Use Longsword');
        const offered = await offer.count();
        if (offered) await press(page, offer);
        const after = await read(page);
        const line = after.text['line actions.0'] ?? '';
        const gear = after.text['fact Gear'] ?? after.text['line gear'] ?? '';
        return { saw: { offered, line: line.slice(0, 140), gear }, holds: /1d8/.test(line) && /Slashing/.test(line) && /Longsword/.test(gear) };
      },
    },
    {
      id: 'weapon-gear-alone', steps: 'On a copy of the Troll, put a Longbow in Gear, with no attack for it.', expected: 'An attack is offered, or a note says there is none.',
      run: async (page) => {
        const opened = openedOf('creature/troll');
        await bench.open(page, opened);
        await bench.edit(page, opened);
        const before = await read(page);
        await bench.edit(page, stats(opened, { gear: [{ ref: 'equipment/longbow' }] }));
        const after = await read(page);
        const said = [...after.chips.filter((c) => !before.chips.includes(c)), ...after.problems.map((p) => p.message).filter((m) => !before.problems.some((p) => p.message === m))];
        const offers = await page.getByRole('button', { name: /Longbow/ }).count();
        return { saw: { gear: after.text['fact Gear'] ?? after.text['line gear'], said, offers }, holds: said.some((m) => /Longbow/.test(m)) };
      },
    },
    {
      id: 'hover-off', steps: 'On a copy of the Troll with Fly 30 and Hover, clear the Fly speed.', expected: 'Hover goes with it.',
      run: async (page) => {
        const opened = stats(openedOf('creature/troll'), { speed: { walk: 30, fly: 30, hover: true } });
        await bench.open(page, openedOf('creature/troll'));
        await bench.edit(page, opened);
        const before = (await read(page)).text['line speed'] ?? '';
        await openCard(page, 'speed');
        const fly = page.getByRole('spinbutton', { name: 'Fly (ft)' });
        await fly.click();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type('0');
        await page.keyboard.press('Enter');
        await settle(page);
        const after = (await read(page)).text['line speed'] ?? '';
        return { saw: { before, after }, holds: /\(hover\)/i.test(before) && !/\(hover\)|\[on\] Hover/i.test(after) };
      },
    },
    {
      id: 'hover-on', steps: 'On a copy of the Troll, which has no Fly speed, turn on Hover.', expected: 'A Fly speed comes with it, or a note says there is none.',
      run: async (page) => {
        const opened = openedOf('creature/troll');
        await bench.open(page, opened);
        await bench.edit(page, opened);
        const before = (await read(page)).problems.map((p) => p.message);
        await openCard(page, 'speed');
        await press(page, button(page, 'Hover'));
        const after = await read(page);
        const said = after.problems.map((p) => p.message).filter((m) => !before.includes(m));
        return { saw: { speed: after.text['line speed']?.slice(0, 160), said }, holds: said.length > 0 || /Fly \d/.test(after.text['line speed'] ?? '') };
      },
    },
    {
      id: 'rarity-one-step', steps: 'On a copy of the Ring of Swimming, set Uncommon and a +2 attack bonus in the Rules data (task 7’s end).', expected: 'A chip says it reads as Rare.',
      run: async (page) => {
        const opened = openedOf('item/ring-of-swimming');
        await bench.open(page, opened);
        await bench.edit(page, stats(opened, { rarity: 'uncommon', modifiers: [{ kind: 'attack-bonus', value: 2 }] }));
        const chips = (await read(page)).chips;
        return { saw: { chips }, holds: chips.some((c) => /rare/i.test(c)) };
      },
    },
    {
      id: 'attunement-silent', steps: 'On a copy of the Wand of Fireballs, turn attunement off: a level 3 spell without it (task 6’s end).', expected: 'Something says the guideline asks for it.',
      run: async (page) => {
        const opened = openedOf('item/wand-of-fireballs');
        await bench.open(page, opened);
        await bench.edit(page, opened);
        const before = await read(page);
        await bench.edit(page, stats(opened, { attunement: { required: false } }));
        const after = await read(page);
        const said = [...after.chips.filter((c) => !before.chips.includes(c)), ...after.problems.map((p) => p.message).filter((m) => /attun/i.test(m))];
        return { saw: { said, chips: after.chips }, holds: said.length > 0 };
      },
    },
    {
      id: 'casting-shows', steps: 'On a blank creature, add Spellcasting and give it Fire Bolt at will.', expected: 'The spell attack bonus shows.',
      run: async (page) => {
        await blank(page, 'creature');
        await press(page, button(page, /Spellcasting/));
        const box = page.getByRole('combobox', { name: 'Add a spell from the library' }).first();
        await box.fill('Fire Bolt');
        await page.getByRole('option', { name: /^Fire Bolt/ }).first().click();
        await settle(page);
        await page.waitForTimeout(800);
        const line = (await read(page)).text['line spellcasting'] ?? '';
        return { saw: { line: line.slice(0, 220) }, holds: /to hit|attack/i.test(line.split('At Will')[0] ?? '') };
      },
    },
    {
      id: 'save-half', steps: 'On a blank creature, add an action and make it a saving throw.', expected: 'A success starts as “Half damage.”',
      run: async (page) => {
        await blank(page, 'creature');
        await press(page, button(page, '+ Action'));
        await pick(page, 'actions.0.kind', 'save');
        const line = (await read(page)).text['line actions.0'] ?? '';
        return { saw: { line: line.slice(0, 160) }, holds: /Success: Half damage/.test(line) };
      },
    },
    {
      id: 'phrase-values', steps: 'Copy Fire Bolt with a d6 and no Cantrip Upgrade, and Burning Hands at level 3 with no higher-level text. In each empty box, take the / phrase.', expected: 'The die starts at d6, and “above” at 3.',
      run: async (page) => {
        const take = async (key: string, change: object, path: string, blank: string) => {
          const opened = openedOf(key);
          await bench.open(page, opened);
          await bench.edit(page, stats(opened, change));
          const box = page.getByRole('textbox', { name: path });
          await box.click();
          await page.keyboard.type('/');
          await page.waitForTimeout(400);
          await page.keyboard.press('Enter');
          await settle(page);
          // The phrase's blanks start at their values when one is opened.
          await box.getByText(blank, { exact: true }).first().click();
          await page.waitForTimeout(400);
          const form = page.locator('.rte-menu:visible').first();
          const fields = await form.locator('input, select, [role=spinbutton]').evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value || el.textContent));
          if (blank === 'Die') fields.push((await form.innerText()).replace(/\s+/g, ' '));
          await page.keyboard.press('Escape');
          return fields.join(' ');
        };
        const cantrip = await take('spell/fire-bolt', { effect: 'Make a ranged spell attack. On a hit, the target takes 1d6 Fire damage.', cantripUpgrade: undefined }, 'Cantrip Upgrade', 'Die');
        const slot = await take('spell/burning-hands', { level: 3, higherLevels: undefined }, 'Using a Higher-Level Spell Slot', 'Level');
        return { saw: { cantrip, slot }, holds: /d6/.test(cantrip) && /\b3\b/.test(slot) };
      },
    },
    {
      id: 'dc-attack-start', steps: 'On a copy of the Wand of Fireballs, add the spell’s attack bonus.', expected: 'It starts at 7, its save DC less 8.',
      run: async (page) => {
        await bench.open(page, openedOf('item/wand-of-fireballs'));
        await openCard(page, 'spells');
        await press(page, page.locator('[data-control-path="spells.0"]').getByRole('button', { name: /Attack bonus/ }).first());
        const bonus = ((await at(page, 'spells.0.attackBonus').textContent()) || (await value(page, 'spells.0.attackBonus'))) ?? '';
        return { saw: { bonus }, holds: /^\+?7$/.test(String(bonus)) };
      },
    },
    {
      id: 'asi-offer', steps: 'Copy the Barbarian and take out its Ability Score Improvement and Epic Boon.', expected: 'Each is offered again.',
      run: async (page) => {
        const opened = openedOf('class/barbarian');
        await bench.open(page, opened);
        await bench.edit(page, opened);
        const features = (opened.entry.stats as { features: { ref: string }[] }).features;
        const gone = (ref: string) => /ability-score-improvement|epic-boon/.test(ref);
        await bench.edit(page, { entry: stats(opened, { features: features.filter((f) => !gone(f.ref)) }).entry, components: opened.components.filter((c) => !gone(`${c.type}/${c.id}`)) });
        const offers = await page.getByRole('button', { name: /\+ (Ability Score Improvement|Epic Boon)/ }).allTextContents();
        return { saw: { offers }, holds: offers.length === 2 };
      },
    },
    {
      id: 'casting-ability', steps: 'On a blank class, choose Intelligence as the primary ability, then add Spellcasting.', expected: 'It casts with Intelligence.',
      run: async (page) => {
        await blank(page, 'class');
        await press(page, page.getByRole('group', { name: 'Primary ability' }).getByRole('button', { name: 'INT' }));
        await press(page, button(page, /Spellcasting/));
        const line = Object.entries((await read(page)).text).filter(([k]) => /spellcasting/i.test(k)).map(([, v]) => v).join(' ');
        const ability = await value(page, 'spellcasting.ability');
        return { saw: { ability, line: line.slice(0, 160) }, holds: ability === 'int' || /Intelligence/.test(line) };
      },
    },
    {
      id: 'second-size', steps: 'On a blank species, add a second size.', expected: 'It isn’t the first size again.',
      run: async (page) => {
        await blank(page, 'species');
        await press(page, button(page, '+ Second size'));
        const sizes = [await value(page, 'sizes.0.size'), await value(page, 'sizes.1.size')];
        const offered = await at(page, 'sizes.1.size').locator('option').allTextContents();
        return { saw: { sizes, offered }, holds: sizes[0] !== sizes[1] && !offered.includes('Medium') };
      },
    },
    {
      id: 'tool-kinds', steps: 'On a blank background, choose Artisan’s Tools.', expected: '“Choose one kind” turns on.',
      run: async (page) => {
        await blank(page, 'background');
        await openCard(page, 'tool');
        const box = page.getByRole('combobox', { name: /Tool/i }).first();
        await box.fill('Gaming Set');
        await page.getByRole('option', { name: /Gaming Set/ }).first().click();
        await settle(page);
        const line = (await read(page)).text['line tool'] ?? '';
        return { saw: { line: line.slice(0, 160), pressed: await pressed(button(page, 'Choose one kind')) }, holds: /Choose one kind of/.test(line) };
      },
    },
    {
      id: 'package-worth', steps: 'Copy the Soldier and set its coins-only option to 900 GP.', expected: 'The page shows what the package is worth.',
      run: async (page) => {
        const opened = openedOf('background/soldier');
        await bench.open(page, opened);
        await bench.edit(page, opened);
        const equipment = (opened.entry.stats as { equipment: { gp?: number; items?: unknown[] }[] }).equipment;
        await bench.edit(page, stats(opened, { equipment: [{ ...equipment[0], gp: 900 }, equipment[1]] }));
        const after = await read(page);
        const lines = Object.entries(after.text).filter(([k]) => /equipment/i.test(k)).map(([, v]) => v).join(' | ');
        return { saw: { lines: lines.slice(0, 300), problems: after.problems.map((p) => p.message) }, holds: /\b9\d\d(\.\d+)? GP/.test(lines) };
      },
    },
    {
      id: 'fighting-style', steps: 'On a blank feat, choose Fighting Style.', expected: 'The prerequisite is the Fighting Style Feature.',
      run: async (page) => {
        await blank(page, 'feat');
        await pick(page, 'category', 'fighting-style');
        const line = (await read(page)).text['line prerequisites'] ?? '';
        return { saw: { line }, holds: /Fighting Style Feature/.test(line) };
      },
    },
    {
      id: 'increase-offer', steps: 'On a blank feat, choose General, then press + Ability Score Increase.', expected: 'The text and the Rules data are both written.',
      run: async (page) => {
        await blank(page, 'feat');
        await pick(page, 'category', 'epic-boon');
        await pick(page, 'category', 'general');
        const offer = button(page, /Ability Score Increase/);
        const offered = await offer.count();
        if (offered) await press(page, offer);
        const after = await read(page);
        const sheet = Object.entries(after.text).filter(([k]) => !k.startsWith('margin Nearest')).map(([k, v]) => `${k}: ${v}`);
        return { saw: { offered, benefits: sheet.filter((l) => /benefit|Ability Score/.test(l)).map((l) => l.slice(0, 160)), rules: after.text['margin Rules data']?.slice(0, 200) }, holds: /Ability Score/.test(sheet.join(' ')) && /ability|score/i.test(after.text['margin Rules data'] ?? '') };
      },
    },
    {
      id: 'rename-list', steps: 'Copy the Warlock, rename its Eldritch Invocation Options list, then open the feature that offers them.', expected: 'Its grant names the list by its new name.',
      run: async (page) => {
        const opened = openedOf('class/warlock');
        await bench.open(page, opened);
        await bench.edit(page, opened);
        await at(page, 'optionLists.0.name').fill('Zebra Boons');
        await settle(page);
        const features = (opened.entry.stats as { features: { ref: string }[] }).features;
        const row = features.findIndex((f) => /eldritch-invocations/.test(f.ref));
        await openCard(page, `features.${row}`);
        const list = await page.getByRole('combobox', { name: 'Grant 1 option list' }).first().inputValue();
        return { saw: { list }, holds: list === 'Zebra Boons' };
      },
    },
    {
      id: 'rules-note', steps: 'Copy a class and a species.', expected: 'The Rules data says a character sheet reads it, not the text.',
      run: async (page) => {
        const saw: Record<string, number> = {};
        for (const key of ['class/barbarian', 'species/goliath', 'feat/grappler']) {
          if (!loadLibraryFiles().get(key)) continue;
          await bench.open(page, openedOf(key));
          if (key.startsWith('species')) await openCard(page, 'traits.0');
          saw[key] = await page.getByText('A character sheet reads these, not the text.').count();
        }
        return { saw, holds: Object.values(saw).length > 0 && Object.values(saw).every((n) => n > 0) };
      },
    },
  ];
  return bench.over(passes, async (page, { run, ...pass }): Promise<ControlPass> => {
    page.setDefaultTimeout(8000);
    try {
      return { ...pass, ...(await run(page)) };
    } catch (error) {
      return { ...pass, saw: { notRun: String(error).split('\n').slice(0, 3).join(' ').slice(0, 300) }, holds: false };
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const library = loadLibraryFiles();
  const openedOf = (key: string): Opened => {
    const entry = library.get(key)!;
    const components: Opened['components'] = [];
    JSON.stringify(entry.stats, (k, v: unknown) => {
      const part = k === 'ref' && typeof v === 'string' && /^(class-feature|class-option|species-trait)\//.test(v) ? library.get(v) : undefined;
      if (part) components.push(part);
      return v;
    });
    return { entry, components };
  };
  const bench = await startBench();
  for (const p of await runStarts(bench, openedOf)) console.log(p.holds ? 'ok ' : 'NO ', p.id, JSON.stringify(p.saw).slice(0, 600));
  await bench.close();
}
