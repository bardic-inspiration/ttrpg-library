// Lens E's ten tasks (issue #925): makes each entry from a blank page at 1440 and 390px, on a first visit with no author, and counts what
// it took (`walk.ts`). Each result then goes through the validator and lens B's rules (`rule-breaks.ts`).
//   npx tsx scripts/evaluate-create/tasks.ts            (`npm run build` first)
//   ONLY=1,4 SHOTS=snapshots/evaluate/ux OUT=snapshots/evaluate/tasks.json npx tsx scripts/evaluate-create/tasks.ts
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validateLibrary } from '../validate/index.ts';
import { openLab, type EntryFile } from './driver.ts';
import { loadLibraryFiles } from './library-breaks.ts';
import { LIBRARY_BREAKS, type LibraryEntry } from './rule-breaks.ts';
import { Walk } from './walk.ts';

interface Task { n: number; type: string; goal: string; route: string; run(w: Walk): Promise<void> }
const name = async (w: Walk, text: string) => w.fill(w.labeled('Name', w.sheet()), text, 'Name');
const link = (w: Walk, text: string | RegExp) => w.sheet().getByRole('button', { name: text }).locator('visible=true').first();
const kind = (w: Walk) => w.labeled('Kind', w.card());

export const TASKS: readonly Task[] = [
  { n: 1, type: 'creature', goal: 'A trait that deals 1d6 Fire damage to a melee attacker, once a day', route: 'the / menu', run: async (w) => {
    await name(w, 'Cinder Hound');
    await w.add(w.button('+ Traits'), '+ Traits');
    await w.fill(w.labeled('Name', w.card()), 'Burning Hide', 'trait name');
    await w.number(w.labeled('Uses per day', w.card()), 1, 'Uses');
    await w.tap(w.editor('Text'), 'Text');
    await w.type('A creature that hits it with a melee attack takes ');
    await w.detour('/damage puts in 2d6 Slashing with no choice; its box takes only code, and Enter there splits the paragraph', 'E-1, C-1, C-6, E-6', async () => {
      await w.insert('/damage', 'Damage roll');
      await w.tap(w.page.locator('.rte-chip__words').last(), 'the damage value');
      const box = w.page.locator('.rte-menu--chip input');
      await w.fill(box, '', 'its box');
      await box.fill('1d6 fire');
      await w.look();
      await box.fill('dmg:1d6:fire');
      await w.key('Enter');
      await w.key('Control+z');
      await w.key('Control+a');
      await w.key('Backspace');
    });
    await w.type('A creature that hits it with a melee attack takes 1d6 Fire damage.');
    await w.done();
    await w.finish('A hound with a burning hide.');
  } },
  { n: 1.5, type: 'creature', goal: 'The same trait, with its damage typed as the books print it, “3 (1d6)”', route: 'typing', run: async (w) => {
    await name(w, 'Cinder Hound');
    await w.add(w.button('+ Traits'), '+ Traits');
    await w.fill(w.labeled('Name', w.card()), 'Burning Hide', 'trait name');
    await w.number(w.labeled('Uses per day', w.card()), 1, 'Uses');
    await w.tap(w.editor('Text'), 'Text');
    await w.type('A creature that hits it with a melee attack takes 3 (1d6) Fire damage.');
    await w.page.waitForTimeout(400);
    await w.tap(w.button('Convert to token'), 'Convert to token');
    await w.done();
    await w.finish('A hound with a burning hide.');
  } },
  { n: 2, type: 'creature', goal: 'An armored knight with a shield, and the right AC', route: 'AC, then Gear', run: async (w) => {
    await name(w, 'Iron Warden');
    await w.choose(w.labeled('Type', w.sheet()), 'Humanoid', 'Type');
    await w.choose(w.labeled('Armor', w.sheet()), 'plate armor', 'Armor');
    await w.tap(w.button('Shield', w.sheet()), 'Shield');
    // Nothing moves AC, so a newcomer stops here with 12. One who knows the rule types 20.
    await w.add(w.button('+ Gear'), '+ Gear');
    const search = w.card().getByRole('combobox').first();
    await w.find(search, 'plate', 'Plate Armor', 'gear search');
    await w.find(search, 'shield', 'Shield', 'gear search');
    await w.done();
    await w.finish('A knight in plate armor.');
  } },
  { n: 3, type: 'creature', goal: 'A breath weapon that recharges, and a Multiattack that uses it', route: 'three actions', run: async (w) => {
    await name(w, 'Ash Drake');
    await w.add(w.button('+ Actions'), '+ Actions');
    await w.fill(w.labeled('Name', w.card()), 'Claw', 'action name');
    await w.done();
    await w.add(w.button('Add action'), '+ Add');
    await w.fill(w.labeled('Name', w.card()), 'Ember Breath', 'action name');
    await w.choose(kind(w), 'Saving throw', 'Kind');
    await w.choose(w.labeled('Recharge', w.card()), 'on a d6 roll of', 'Recharge');
    await w.add(w.button('+ On a success'), '+ On a success');
    await w.tap(w.editor('On a success'), 'On a success');
    await w.type('Half damage.');
    await w.done();
    await w.add(w.button('Add action'), '+ Add');
    await w.fill(w.labeled('Name', w.card()), 'Multiattack', 'action name');
    await w.choose(kind(w), 'Description', 'Kind');
    await w.tap(w.editor('Text'), 'Text');
    await w.type('The drake makes two Claw attacks. It can replace one attack with ');
    await w.detour('@ looks for the creature’s own action and offers only the library', 'E-12', async () => {
      await w.type('@ember');
      await w.key('Escape');
      for (let i = 0; i < 6; i++) await w.keys.press('Backspace');
    });
    await w.type('Ember Breath.');
    await w.tap(w.button(/^Earlier/), 'Earlier');
    await w.tap(w.button(/^Earlier/), 'Earlier');
    await w.done();
    await w.finish('A small drake that breathes embers.');
  } },
  { n: 4, type: 'spell', goal: 'A leveled area spell that scales, with a save for half damage', route: 'the Area spell phrase', run: async (w) => {
    await name(w, 'Cinder Burst');
    await w.number(w.labeled('Level', w.sheet()), 3, 'Level');
    await w.tap(w.button('Area', w.sheet()), 'Area');
    await w.tap(w.editor('Effect'), 'Effect');
    await w.detour('/sav, then Enter, takes Ability instead of the saving throw phrase', 'E-9', async () => {
      await w.type('/sav');
      await w.key('Enter');
      await w.key('Escape');
      await w.key('Control+a');
      await w.key('Backspace');
    });
    await w.insert('/area', 'Area spell');
    await w.key('Enter');
    await w.type('dex');
    await w.key('Enter');
    await w.type('8');
    await w.key('Enter');
    // The next box, and its phrase, with the dice and level it starts at.
    const higher = w.page.locator('.rte__content:visible').nth(1);
    await w.tap(higher, 'Using a Higher-Level Spell Slot');
    await w.insert('/high', 'Higher-level slot');
    await w.key('Enter');
    await w.key('Enter');
    await w.finish('A burst of cinders around a point.');
  } },
  { n: 5, type: 'spell', goal: 'A cantrip with an attack roll', route: 'two phrases', run: async (w) => {
    await name(w, 'Spark Dart');
    await w.number(w.labeled('Level', w.sheet()), 0, 'Level');
    await w.tap(w.editor('Effect'), 'Effect');
    await w.insert('/attack', 'Spell attack');
    await w.key('Enter');
    await w.type('1d8');
    await w.choose(w.labeled('Type'), 'Lightning', 'Type');
    await w.tap(w.button('Insert'), 'Insert');
    await w.tap(w.page.locator('.rte__content:visible').nth(1), 'Cantrip Upgrade');
    await w.insert('/cantrip', 'Cantrip upgrade');
    await w.tap(w.button('Insert'), 'Insert');
    await w.finish('A dart of crackling sparks.');
  } },
  { n: 6, type: 'item', goal: 'A wand with charges that casts two library spells', route: 'Charges, Spells, Effect', run: async (w) => {
    await name(w, 'Wand of Two Winds');
    await w.choose(w.labeled('Category', w.sheet()), 'Wand', 'Category');
    await w.add(w.button('+ Charges'), '+ Charges');
    await w.done();
    await w.add(w.button('+ Spells'), '+ Spells');
    const search = w.labeled('Add a spell from the library');
    await w.detour('From Library adds a second row and leaves the first as “Unnamed spell”, with no problem', 'E-8', async () => {
      await w.find(search, 'gust', 'Gust of Wind', 'From Library');
      await w.find(search, 'wind wall', 'Wind Wall', 'From Library');
      await w.tap(w.button('Remove spell 1'), 'Remove spell 1');
    });
    for (const nth of [1, 2]) {
      const row = w.card().getByRole('group', { name: `Spell ${nth}`, exact: true });
      await w.add(row.getByRole('button', { name: '+ Charges' }), `+ Charges, spell ${nth}`);
      await w.add(row.getByRole('button', { name: '+ Save DC' }), `+ Save DC, spell ${nth}`);
    }
    await w.done();
    await w.tap(w.editor('Effect'), 'Effect');
    await w.type('While holding this wand, you can expend charges to cast one of its spells.');
    await w.finish('A wand that commands the wind.');
  } },
  { n: 7, type: 'item', goal: 'A +2 weapon that needs attunement', route: 'the type line, Effect, then Rules data', run: async (w) => {
    await name(w, 'Frostbrand Edge');
    await w.choose(w.labeled('Category', w.sheet()), 'Weapon', 'Category');
    await w.add(link(w, '(base item)'), 'base item');
    await w.find(w.labeled('Item', w.card()), 'longsw', 'Longsword', 'base item search');
    await w.done();
    await w.tap(w.button('Requires attunement', w.sheet()), 'Requires attunement');
    await w.tap(w.editor('Effect'), 'Effect');
    await w.type('You gain a +2 bonus to attack rolls and damage rolls made with this magic weapon.');
    for (const effect of ['Attack roll bonus', 'Damage roll bonus']) {
      await w.add(w.button('+ Modifier'), '+ Modifier');
      if (effect !== 'Attack roll bonus') await w.choose(w.labeled('Effect', w.card()), effect, 'Effect');
      await w.number(w.labeled('Value', w.card()), 2, 'Value');
      await w.done();
    }
    await w.finish('A longsword rimed with frost.');
  } },
  { n: 8, type: 'species', goal: 'A species with two traits, one of them a choice', route: 'two traits, the second with a grant', run: async (w) => {
    await name(w, 'Mossling');
    await w.add(w.button('+ Trait'), '+ Trait');
    await w.fill(w.labeled('Trait name'), 'Damp Skin', 'Trait name');
    await w.tap(w.editor('Text'), 'Text');
    await w.type('You have ');
    await w.insert('@resis', 'Resistance');
    await w.type(' to Cold damage.');
    await w.done();
    await w.add(w.button('+ Trait'), '+ Trait');
    await w.fill(w.labeled('Trait name'), 'Forest Knack', 'Trait name');
    await w.tap(w.editor('Text'), 'Text');
    await w.type('You gain proficiency in one of the following skills of your choice: Nature, Stealth, or Survival.');
    await w.tap(w.button('+ Grant'), '+ Grant');
    for (const skill of ['Nature', 'Stealth', 'Survival']) await w.tap(w.button(skill, w.card()), skill);
    await w.done();
    await w.finish('Small folk of the wet woods.');
    // Height is a faint add like any optional value, and shows as required only once the summary and author are written.
    await w.detour('Height looks optional; the problem that asks for it appears last', 'E-10', async () => {
      await w.add(w.button('+ Height'), '+ Height');
    });
  } },
  { n: 9, type: 'background', goal: 'A background with starting equipment', route: 'top to bottom', run: async (w) => {
    await name(w, 'Lamplighter');
    for (const ability of ['DEX', 'CON', 'WIS']) await w.tap(w.button(ability, w.sheet()), ability);
    await w.add(link(w, 'Choose an origin feat'), 'Feat');
    await w.tap(w.card().getByRole('combobox').first(), 'feat search');
    await w.tap(w.page.locator('[role=option]:visible').filter({ hasText: 'Alert' }).first(), 'Alert');
    await w.done();
    await w.tap(link(w, 'Choose two skills'), 'Skills');
    for (const skill of ['Perception', 'Stealth']) await w.tap(w.button(skill, w.card()), skill);
    await w.done();
    await w.add(link(w, 'Choose a tool'), 'Tool');
    await w.find(w.card().getByRole('combobox').first(), 'tinker', 'Tinker', 'tool search');
    await w.done();
    await w.add(link(w, /Empty option/), 'Equipment (A)');
    const search = w.labeled('Add to option A from the library');
    await w.find(search, 'dagger', 'Dagger', 'From Library');
    await w.find(search, 'tinker', 'Tinker', 'From Library');
    await w.find(search, 'lamp', 'Lamp', 'From Library');
    await w.add(w.button('+ Gold'), '+ Gold');
    await w.done();
    await w.finish('You kept the lamps of a city lit.');
  } },
  { n: 10, type: 'class', goal: 'A class through level 5, with one subclass', route: 'the class, then a subclass of it', run: async (w) => {
    await name(w, 'Warden');
    const group = (label: string) => w.page.getByRole('group', { name: label, exact: true }).first();
    await w.tap(group('Primary ability').getByRole('button', { name: 'WIS' }), 'Primary ability');
    for (const ability of ['CON', 'WIS']) await w.tap(group('Saving throws').getByRole('button', { name: ability }), 'Saving throws');
    await w.tap(link(w, 'Choose weapons'), 'Weapons');
    await w.tap(w.card().getByRole('button', { name: /^Simple/ }).first(), 'Simple weapons');
    await w.done();
    await w.tap(link(w, /^any skill/), 'Skills');
    for (const skill of ['Athletics', 'Nature', 'Perception', 'Survival']) await w.tap(w.button(skill, w.card()), skill);
    await w.done();
    const feature = async (title: string) => {
      await w.add(w.button('+ Feature'), '+ Feature');
      await w.fill(w.labeled('Feature name'), title, 'Feature name');
      await w.tap(w.editor('Text'), 'Text');
      await w.type(`You gain the benefit of ${title}.`);
      await w.done();
    };
    await feature('Stone Oath');
    await w.tap(link(w, /^\+ Warden Subclass/), '+ Warden Subclass feature');
    await feature('Shieldwall');
    await feature('Ability Score Improvement');
    await feature('Extra Attack');
    await w.add(link(w, /Empty option/), 'Equipment (A)');
    await w.find(w.labeled('Add to option A from the library'), 'mace', 'Mace', 'From Library');
    await w.done();
    await w.tap(w.editor('Multiclassing'), 'Multiclassing');
    await w.type('You gain Simple weapon training and the level 1 features.');
    await w.finish('A stone-sworn guardian.');
    await w.detour('The subclass feature went in before level 2’s, and the list keeps that order', 'E-11', async () => {
      await w.tap(w.page.locator('[data-card-path="features.2"] > .page-line__trigger'), 'Shieldwall');
      await w.tap(w.button(/^Earlier/), 'Earlier');
      await w.done();
    });
  } },
];

/** The second half of task 10: a subclass of the class just saved, in the same browser. */
async function subclass(w: Walk): Promise<void> {
  await name(w, 'Path of Granite');
  await w.choose(w.labeled('Class', w.sheet()), 'Warden', 'Class');
  await w.page.waitForTimeout(400);
  await w.fill(w.labeled('Tagline', w.sheet()), 'Stand Like the Mountain', 'Tagline');
  await w.tap(w.editor('Intro'), 'Intro');
  await w.type('Wardens of granite do not yield.');
  await w.add(w.button('+ Feature'), '+ Feature');
  await w.fill(w.labeled('Feature name'), 'Unmoved', 'Feature name');
  await w.tap(w.editor('Text'), 'Text');
  await w.type('You have Advantage on saving throws against being moved.');
  await w.done();
  await w.finish('A warden who will not move.');
}

const library = loadLibraryFiles();
/** What lens B's rules say of an entry. */
export const ruleBreaks = (entry: EntryFile): string[] =>
  Object.entries(LIBRARY_BREAKS).flatMap(([id, rule]) => {
    if (rule.type !== entry.type) return [];
    const verdict = rule.breaks(entry as unknown as LibraryEntry, library);
    return typeof verdict === 'string' ? [`${id}: ${verdict}`] : [];
  });

/** `npm run validate` over the library with the entries added. */
async function validate(entries: EntryFile[]): Promise<{ errors: string[]; warnings: string[] }> {
  const root = mkdtempSync(join(tmpdir(), 'evaluate-ux-'));
  try {
    cpSync('content', join(root, 'content'), { recursive: true });
    cpSync('assets', join(root, 'assets'), { recursive: true });
    const files = entries.map((e) => `dnd-5e-2024/${e.type}/${e.id}.json`);
    for (const [i, e] of entries.entries()) writeFileSync(join(root, 'content', files[i]!), JSON.stringify(e, null, 2) + '\n');
    const { errors, warnings } = await validateLibrary(join(root, 'content'));
    const ours = (list: { file: string; message: string }[]) => list.filter((i) => files.some((f) => i.file.endsWith(f))).map((i) => `${i.file.split('/').slice(-2).join('/')}: ${i.message}`);
    return { errors: ours(errors), warnings: ours(warnings) };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const only = process.env.ONLY?.split(',').map(Number);
  const lab = await openLab();
  const jobs = [1440, 390].flatMap((width) => TASKS.filter((t) => !only || only.includes(t.n)).map((task) => ({ task, width })));
  const rows: Record<string, unknown>[] = [];
  const made: EntryFile[][] = [];
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { task, width } = job;
      const form = await lab.form(task.type, undefined, { width, phone: width < 500, author: '' });
      const walk = new Walk(form);
      let failed: string | undefined;
      const parts: Record<string, unknown> = {};
      let problems: string[] = [];
      const entries: EntryFile[] = [];
      const take = async () => {
        problems = [...problems, ...(await form.problems())];
        await walk.tap(walk.button('Save'), 'Save');
        await form.page.waitForTimeout(250);
        const record = (await form.stored()).find((r) => r.entry.type === form.page.url().match(/create\/([a-z-]+)/)![1]);
        if (record) entries.push(record.entry, ...record.components);
      };
      try {
        await task.run(walk);
        await take();
        if (task.n === 10) {
          parts.classInteractions = walk.result.interactions;
          await form.page.goto(`${lab.url}dnd-5e-2024/create/subclass/`);
          await form.ready();
          await subclass(walk);
          await take();
        }
      } catch (e) {
        failed = (e as Error).message.split('\n')[0];
      }
      if (process.env.SHOTS) {
        mkdirSync(process.env.SHOTS, { recursive: true });
        await form.page.screenshot({ path: join(process.env.SHOTS, `task-${task.n}-${width}.png`), fullPage: true });
      }
      rows.push({ task: task.n, goal: task.goal, type: task.type, route: task.route, width, finished: !failed, ...(failed && { failed }), ...walk.result, ...parts, problems, ruleBreaks: entries.flatMap(ruleBreaks), entries: entries.map((e) => ({ type: e.type, id: e.id, stats: e.stats })), pageErrors: form.errors });
      made[rows.length - 1] = entries;
      await form.close();
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 6) }, work));
  await lab.close();
  for (const width of [1440, 390]) {
    // Every task's entry has an id of its own but task 1's two routes, so one run of the validator covers a width.
    for (const second of [false, true]) {
      const mine = rows.map((row, i) => ({ row, entries: made[i]! })).filter(({ row }) => row.width === width && (row.task === 1.5) === second);
      if (mine.length === 0) continue;
      const { errors, warnings } = await validate(mine.flatMap(({ entries }) => entries));
      for (const { row, entries } of mine) {
        const of = (list: string[]) => list.filter((l) => entries.some((e) => l.startsWith(`${e.type}/${e.id}.json`)));
        row.validator = { errors: of(errors), warnings: of(warnings) };
      }
    }
  }
  rows.sort((a, b) => Number(a.task) - Number(b.task) || Number(b.width) - Number(a.width));
  const out = process.env.OUT ?? 'snapshots/evaluate/tasks.json';
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(rows, null, 2) + '\n');
  for (const r of rows) {
    const list = (key: string) => (r[key] as unknown[]).length;
    console.log(`${r.task} @${r.width} ${r.failed ? `FAILED ${r.failed}` : 'finished'} | ${r.interactions} interactions, ${list('detours')} detours, ${list('offScreen')} off screen, ${list('cursorLost')} cursor lost, ${list('rawSyntax')} raw | problems ${JSON.stringify(r.problems)} | validator ${JSON.stringify(r.validator)} | rules ${JSON.stringify(r.ruleBreaks)}`);
  }
}
