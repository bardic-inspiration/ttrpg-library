// Lens A's rebuilds (issue #925): makes two set-1 fixtures per form from a blank page, through the page's controls alone
// (`driver.ts`), saves, reloads the draft, and compares what was stored with the library's entry.
//   npx tsx scripts/evaluate-create/rebuild.ts            (`npm run build` first)
//   ONLY=creature/jackal,spell npx tsx scripts/evaluate-create/rebuild.ts
// OUT writes the results as JSON (default `snapshots/evaluate/rebuild.json`), one row per fixture: its differences by path, what the
// driver had to work around, the problems the page lists, and any page error.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Locator } from 'playwright';
import { entryFile, openLab, refNames, type EntryFile, type Form } from './driver.ts';

/** One simple and one complex entry per form, all from set 1. */
export const REBUILDS: Record<string, [string, string]> = {
  condition: ['frostbitten', 'fading'],
  feat: ['archery', 'grappler'],
  background: ['criminal', 'feychild'],
  equipment: ['garlic-braid', 'hooked-glaive'],
  species: ['dwarf', 'human'],
  subclass: ['champion', 'fiend-patron'],
  class: ['barbarian', 'warlock'],
  spell: ['shield', 'summon-dragon'],
  item: ['ring-of-swimming', 'wand-of-fireballs'],
  creature: ['jackal', 'adult-bronze-dragon'],
};

type Json = Record<string, unknown>;
type Ref = { ref: string; note?: string; count?: number };
const names = refNames();
const nameOf = (ref: string): string => names.get(ref) ?? ref;
const title = (id: string): string => id.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Everything one rebuild needs to say about itself. */
class Rebuild {
  readonly notes: string[] = [];
  private carried: Locator | undefined;
  constructor(readonly form: Form, readonly entry: EntryFile, readonly parts: EntryFile[], readonly url: string) {}
  get stats(): Json { return this.entry.stats; }
  get sheet(): Locator { return this.form.sheet(); }
  get margin(): Locator { return this.form.page.getByRole('complementary', { name: 'Entry margin' }).or(this.form.page.locator('[aria-label="Entry margin"]')).first(); }
  async prose(label: string, text: unknown, within?: Locator): Promise<void> {
    if (typeof text !== 'string' || text === '') return;
    this.notes.push(...(await this.form.write(label, text, names, within)).map((note) => `${label}: ${note}`));
  }
  async search(label: string, item: Ref | string, within: Locator): Promise<void> {
    const name = typeof item === 'string' ? item : nameOf(item.ref);
    const box = this.form.control(label, within);
    await box.click();
    await box.fill(name);
    const options = this.form.page.locator('[role=option]:visible');
    await options.first().waitFor();
    if (typeof item === 'string') return options.last().click();
    for (const option of await options.all()) {
      const words = (await option.innerText()).split('\n').map((w) => w.trim());
      const type = item.ref.split('/')[0]!;
      if (words[0] === name && (words.length === 1 || words.join(' ').toLowerCase().includes(type))) return option.click();
    }
    this.notes.push(`${label}: no option for ${item.ref}`);
    await options.first().click();
  }
  async reopen(): Promise<void> {
    await this.form.press('Save');
    await this.form.page.waitForTimeout(200);
    const { id } = await this.form.entry();
    await this.form.page.goto(`${this.url}dnd-5e-2024/create/${this.form.type}/?draft=${encodeURIComponent(`dnd-5e-2024/${this.form.type}/${id}`)}`);
    await this.form.ready();
  }
  /** Sets the toggles of a named group to exactly `on`. */
  async chips(group: string, on: readonly string[], within: Locator): Promise<void> {
    const chips = within.getByRole('group', { name: group, exact: true }).locator('visible=true').first().locator('button[aria-pressed]');
    const labels = (await chips.allInnerTexts()).map((label) => label.trim().toLowerCase());
    const pressed = await chips.evaluateAll((all) => all.map((chip) => chip.getAttribute('aria-pressed') === 'true'));
    const want = on.map((label) => label.toLowerCase());
    // The ones to turn on first and in the entry's order, so a list that must hold one never empties.
    for (const label of want) {
      const i = labels.indexOf(label);
      if (i === -1) this.notes.push(`${group}: no chip for ${label}`);
      else if (!pressed[i]) await chips.nth(i).click();
    }
    for (const [i, label] of labels.entries()) if (pressed[i] && !want.includes(label)) await chips.nth(i).click();
  }

  /** Modifier or grant rows inside `within`; each new row is added, given its kind, and filled. */
  async rules(noun: 'Modifier' | 'Grant', rows: Json[] | undefined, within: Locator, lines?: string): Promise<void> {
    for (const [i, row] of (rows ?? []).entries()) {
      const label = `${noun} ${i + 1}`;
      await this.form.press(`+ ${noun}`, within);
      if (!lines && (await within.getByLabel(`${label} kind`, { exact: true }).count()) === 0) {
        this.notes.push(`the first press of + ${noun} did nothing`);
        await this.form.press(`+ ${noun}`, within);
      }
      const at = lines ? this.form.card(`${lines}.${i}`) : within;
      if (lines) await at.waitFor();
      const kinds: Record<string, string> = {
        feat: 'Feat', skills: 'Skill picks', spells: 'Spells', options: 'Class options', 'hp-per-level': 'Hit Points per level', 'attack-bonus': 'Attack roll bonus',
        'speed-bonus': 'Speed bonus', 'ac-formula': 'Armor Class formula', 'ability-bonus': 'Ability score increase', 'tool-proficiency': 'Tool proficiency',
      };
      const kind = String(row.kind);
      if (!kinds[kind]) { this.notes.push(`the rebuild script has no words for a ${kind} ${noun.toLowerCase()}`); continue; }
      await this.form.select(`${label} kind`, kinds[kind]!, at);
      const abilities = (ids: unknown) => (ids as string[]).map((id) => id.toUpperCase());
      if (row.categories) await this.chips(`${label} categories`, (row.categories as string[]).map((c) => ({ origin: 'Origin', general: 'General', 'epic-boon': 'Epic Boon', 'fighting-style': 'Fighting Style' })[c]!), at);
      if (kind === 'skills') await this.form.number(`${label} picks`, row.count as number, at);
      if (kind === 'skills' && row.from) await this.chips(`${label} from`, (row.from as string[]).map(title), at);
      if (kind === 'ability-bonus' && row.abilities) await this.form.select(`${label} form`, 'Named abilities', at);
      if (row.weapon) await this.form.select(`${label} weapons`, { ranged: 'Ranged weapons', melee: 'Melee weapons' }[String(row.weapon)] ?? String(row.weapon), at);
      if (kind === 'ac-formula') await this.form.number(`${label} base`, row.base as number, at);
      if (row.abilities) await this.chips(kind === 'ac-formula' ? `${label} add the modifiers of` : `${label} abilities`, abilities(row.abilities), at);
      if (typeof row.value === 'number') await this.form.number(kind === 'ability-bonus' ? `${label} each rises by` : `${label} value`, row.value, at);
      if (row.max) await this.form.number(`${label} maximum score`, row.max as number, at);
      if (row.while) await this.chips(`${label} while`, (row.while as string[]).map((w) => ({ unarmored: 'Unarmored', armored: 'Wearing armor', 'no-heavy-armor': 'No Heavy armor', 'no-shield': 'No shield' })[w]!), at);
      if (kind === 'options') {
        await this.form.select(`${label} form`, row.column ? 'From a table column' : 'By level', at);
        await this.form.fill(`${label} option list`, String(row.list), at);
        if (row.column) await this.form.fill(`${label} count from column`, String(row.column), at);
      }
      // Going from Skill picks to Spells carries its "1" along, as a spell pick nobody asked for.
      if (kind === 'spells' && row.count === undefined) {
        const carried = at.getByRole('button', { name: `Remove ${label} cantrip or slot-level picks`, exact: true });
        if (await carried.count()) {
          this.notes.push(`${label}: changing the kind brought a "Cantrip or slot-level picks 1" along`);
          if (row.byLevel === undefined) this.carried = carried;
        }
      }
      if (kind === 'spells' && row.byLevel) {
        await this.form.select(`${label} form`, 'Always prepared', at);
        const group = `${label} spells by level`;
        for (const [n, [level, spells]] of Object.entries(row.byLevel as Record<string, Ref[]>).entries()) {
          if (n > 0) await this.form.press('+ Level', at.getByRole('group', { name: group, exact: true }));
          const rowName = `${group} row ${n + 1}`;
          await this.form.number(`${rowName} level`, level, at);
          for (const spell of spells) await this.search(`Add to ${rowName} spells from the library`, spell, at);
          // The row starts with a spell of its own.
          if (n === 0) await this.form.press(`Remove ${rowName} spells 1`, at);
        }
      }
      if (row.pickByLevel) {
        await this.form.press('+ One pick per class level', at);
        const group = `${label} one pick per class level`;
        for (const [n, [level, pick]] of Object.entries(row.pickByLevel as Record<string, number>).entries()) {
          if (n > 0) await this.form.press('+ Level', at.getByRole('group', { name: group, exact: true }));
          await this.form.number(`${group} row ${n + 1} level`, level, at);
          await this.form.number(`${group} row ${n + 1} spell level`, pick, at);
        }
        if (this.carried) await this.carried.click();
        this.carried = undefined;
        const cantrips = at.getByRole('button', { name: `Remove ${label} cantrip picks`, exact: true });
        if (await cantrips.count()) await cantrips.click();
      }
      if (lines) await this.form.done();
    }
  }

  async equipmentOptions(options: Json[]): Promise<void> {
    for (const [i, option] of options.entries()) {
      const letter = String.fromCharCode(65 + i);
      if ((await this.form.page.locator(`[data-card-path="equipment.${i}"]`).count()) === 0) {
        await this.form.done();
        await this.form.press(/^\+ Equipment option$/, this.sheet);
      }
      const card = await this.form.openCard(`equipment.${i}`);
      for (const [j, item] of ((option.items ?? []) as (Ref | string)[]).entries()) {
        await this.search(`Add to option ${letter} from the library`, item, card);
        const name = `Option ${letter} item ${j + 1}`;
        if (typeof item === 'string') continue;
        if (item.count) await this.form.number(`${name} count`, item.count, card);
        if (item.note) await this.form.fill(`${name} note`, item.note, card);
      }
      if (option.gp !== undefined) {
        const add = card.getByRole('button', { name: '+ Gold' });
        if (await add.count()) await add.click();
        await this.form.number(`Option ${letter} gold (GP)`, option.gp as number, card);
      }
      await this.form.done();
    }
  }

  async features(prefix = 'features'): Promise<void> {
    const parts = this.parts.filter((p) => p.type === 'class-feature');
    for (const [i, part] of parts.entries()) {
      await this.form.press('+ Feature', this.sheet);
      const card = await this.form.openCard(`${prefix}.${i}`);
      await this.form.fill('Feature name', part.name, card);
      const levels = part.stats.levels as (number | { level: number; note?: string })[];
      for (const [n, item] of levels.entries()) {
        const level = typeof item === 'number' ? item : item.level;
        if (n > 0) await this.form.press('+ Level', card.getByRole('group', { name: 'Levels', exact: true }));
        const label = n === 0 ? 'Level' : `Repeat level ${n}`;
        await this.form.number(label, level, card);
        if (typeof item !== 'number' && item.note) await this.form.fill(`${label} note`, item.note, card);
      }
      await this.prose('Text', part.stats.text, card);
      await this.rules('Modifier', part.stats.modifiers as Json[], card.getByRole('group', { name: 'Modifiers', exact: true }));
      await this.rules('Grant', part.stats.grants as Json[], card.getByRole('group', { name: 'Grants', exact: true }));
      await this.form.done();
    }
  }

  async common(): Promise<void> {
    await this.form.name(this.entry.name);
    await this.form.fill('Summary', this.entry.summary);
    await this.prose('Description', this.entry.description);
  }
}

type Builder = (r: Rebuild) => Promise<void>;
const s = <T>(value: unknown): T => value as T;

const builders: Record<string, Builder> = {
  condition: async (r) => {
    for (const [i, effect] of s<{ name: string; text: string }[]>(r.stats.effects).entries()) {
      if (i > 0) await r.form.press('+ Effect', r.sheet);
      const card = await r.form.openCard(`effects.${i}`);
      await r.form.fill(`Effect ${i + 1} name`, effect.name, card);
      await r.prose('Text', effect.text, card);
      await r.form.done();
    }
  },
  feat: async (r) => {
    await r.form.select('Category', { 'fighting-style': 'Fighting Style Feat', general: 'General Feat' }[String(r.stats.category)]!, r.sheet);
    const card = await r.form.openCard('prerequisites');
    if (r.stats.level) {
      await r.form.press('+ Level', card);
      await r.form.number('Minimum level', r.stats.level as number, card);
    }
    const requires = s<{ abilities: string[]; min: number } | undefined>(r.stats.requires);
    if (requires) {
      await r.form.press('+ Ability score', card);
      await r.chips('Required abilities', requires.abilities.map((a) => a.toUpperCase()), card);
      await r.form.number('Minimum ability score', requires.min, card);
    }
    if (r.stats.prerequisite) await r.form.fill('Prerequisite text', String(r.stats.prerequisite), card);
    await r.form.done();
    await r.prose('Benefit', r.stats.text);
    for (const [i, benefit] of s<{ name: string; text: string }[]>(r.stats.benefits ?? []).entries()) {
      await r.form.press(i === 0 ? '+ Named benefits' : '+ Benefit', r.sheet);
      const at = await r.form.openCard(`benefits.${i}`);
      await r.form.fill(`Benefit ${i + 1} name`, benefit.name, at);
      await r.prose('Text', benefit.text, at);
      await r.form.done();
    }
    await r.rules('Modifier', s<Json[]>(r.stats.modifiers), r.margin.getByRole('group', { name: 'Modifiers', exact: true }), 'modifiers');
    await r.rules('Grant', s<Json[]>(r.stats.grants), r.margin.getByRole('group', { name: 'Grants', exact: true }), 'grants');
  },
  background: async (r) => {
    await r.chips('Ability Scores', s<string[]>(r.stats.abilities).map((a) => a.toUpperCase()), r.sheet);
    const feat = s<Ref>(r.stats.feat);
    let card = await r.form.openCard('feat');
    await r.form.pick('Feat', nameOf(feat.ref), card);
    if (feat.note) await r.form.fill('Feat note', feat.note, card);
    card = await r.form.openCard('skills');
    await r.chips('Skill Proficiencies', s<string[]>(r.stats.skills).map((k) => title(k).replace(' Of ', ' of ')), card);
    const tool = s<Ref & { choose?: boolean }>(r.stats.tool);
    card = await r.form.openCard('tool');
    await r.form.pick('Tool', nameOf(tool.ref), card);
    if (tool.note) await r.form.fill('Tool note', tool.note, card);
    if (tool.choose) await r.form.chip('Choose one kind', true, card);
    await r.form.done();
    await r.equipmentOptions(s<Json[]>(r.stats.equipment));
  },
  equipment: async (r) => {
    const groups: Record<string, string> = { 'martial-melee-weapons': 'Martial Melee Weapons', 'adventuring-gear': 'Adventuring Gear' };
    const list = r.form.control('Group', r.sheet);
    await list.selectOption(String(r.stats.group)).catch(() => list.selectOption({ label: groups[String(r.stats.group)]! }));
    await r.prose('Rules text', r.stats.text);
    const cost = s<{ amount: number; unit: string }>(r.stats.cost);
    await r.form.number('Cost', cost.amount, r.sheet);
    await r.form.control('Cost unit', r.sheet).selectOption(cost.unit);
    if (r.stats.weight !== undefined) {
      const add = r.sheet.getByRole('button', { name: '+ Weight' });
      if (await add.count()) await add.click();
      await r.form.number('Weight', r.stats.weight as number, r.sheet);
    }
    const weapon = s<{ damage: { dice: string; type: string }; properties: Ref[]; mastery: Ref } | undefined>(r.stats.weapon);
    if (weapon) {
      const [count, die] = weapon.damage.dice.split('d');
      await r.form.fill('Damage: number of dice', `${count}d${die}`, r.sheet);
      await r.form.control('Damage type', r.sheet).selectOption(weapon.damage.type);
      const card = await r.form.openCard('weapon.properties');
      await r.chips('Weapon properties', weapon.properties.map((p) => title(p.ref.split('/')[1]!).replace('Two Handed', 'Two-Handed')), card);
      await r.form.done();
      await r.form.control('Mastery', r.sheet).selectOption(weapon.mastery.ref);
    }
  },
  species: async (r) => {
    await r.form.control('Creature type', r.sheet).selectOption(String(r.stats.creatureType));
    const sizes = s<{ size: string; height: string }[]>(r.stats.sizes);
    for (const [i, size] of sizes.entries()) {
      if (i > 0) await r.form.press('+ Second size', r.sheet);
      const suffix = sizes.length > 1 && i > 0 ? ` ${i + 1}` : '';
      const label = (word: string) => (i === 0 ? word : `${word}${suffix}`);
      await r.form.control(label('Size'), r.sheet).selectOption(size.size);
      const add = r.sheet.getByRole('button', { name: `+ ${label('Height')}` });
      if (await add.count()) await add.click();
      const read = /^about (\d+)–(\d+) feet tall$/.exec(size.height);
      if (read) {
        await r.form.number(`${label('Height')}: most`, read[2]!, r.sheet);
        await r.form.number(`${label('Height')}: least`, read[1]!, r.sheet);
      }
    }
    await r.form.number('Speed', r.stats.speed as number, r.sheet);
    for (const [i, part] of r.parts.entries()) {
      await r.form.press('+ Trait', r.sheet);
      const card = await r.form.openCard(`traits.${i}`);
      await r.form.fill('Trait name', part.name, card);
      await r.prose('Text', part.stats.text, card);
      await r.rules('Modifier', s<Json[]>(part.stats.modifiers), card.getByRole('group', { name: 'Modifiers', exact: true }));
      await r.rules('Grant', s<Json[]>(part.stats.grants), card.getByRole('group', { name: 'Grants', exact: true }));
      await r.form.done();
    }
  },
  subclass: async (r) => {
    await r.form.control('Class', r.sheet).selectOption(s<Ref>(r.stats.class).ref);
    await r.form.fill('Tagline', String(r.stats.tagline), r.sheet);
    await r.prose('Intro', r.stats.text);
    await r.form.page.waitForTimeout(300);
    await r.features();
  },
  class: async (r) => {
    await r.chips('Primary ability', s<{ abilities: string[] }>(r.stats.primaryAbility).abilities.map((a) => a.toUpperCase()), r.sheet);
    await r.chips('Saving throws', s<string[]>(r.stats.savingThrows).map((a) => a.toUpperCase()), r.sheet);
    await r.form.press(/^Hit die/, r.sheet);
    await r.form.page.getByRole('menuitem', { name: String(r.stats.hitDie), exact: true }).or(r.form.page.locator(`.menu__item[aria-label="${r.stats.hitDie}"]:visible`)).first().click();
    const training = s<{ start: { armor?: string[]; weapons?: { group: string }[] }; multiclass?: { armor?: string[]; weapons?: { group: string }[] } }>(r.stats.training);
    const armor = (ids: string[] = []) => ids.map((id) => title(id).replace(' Armor', ' armor'));
    let card = await r.form.openCard('armor');
    await r.chips('Armor training', armor(training.start.armor), card);
    card = await r.form.openCard('weapons');
    await r.chips('Weapon proficiencies', (training.start.weapons ?? []).map((w) => title(w.group).replace(' Weapons', ' weapons')), card);
    const skills = s<{ choose: number; from: string[] }>(r.stats.skills);
    card = await r.form.openCard('skills.from');
    await r.chips('Skills to choose from', skills.from.map(title), card);
    await r.form.done();
    await r.form.number('Skills to choose', skills.choose, r.sheet);
    const casting = s<{ ability: string; progression: string; cantrips?: number[]; prepared: number[] } | undefined>(r.stats.spellcasting);
    if (casting) {
      await r.form.press('+ Spellcasting', r.sheet);
      await r.form.control('Spellcasting ability', r.sheet).selectOption(casting.ability);
      await r.form.control('Progression', r.sheet).selectOption(casting.progression);
      if (casting.cantrips) await r.form.chip('Cantrips', true, r.sheet);
      for (const [key, label] of [['cantrips', 'Cantrips'], ['prepared', 'Prepared spells']] as const) {
        for (const [k, value] of (casting[key] ?? []).entries()) {
          if ((await r.form.control(`${label} at level ${k + 1}`, r.sheet).innerText()).trim() !== String(value)) await r.form.number(`${label} at level ${k + 1}`, value, r.sheet);
        }
      }
    }
    for (const [i, column] of s<{ name: string; values: string[] }[]>(r.stats.columns ?? []).entries()) {
      await r.form.press('+ Column', r.sheet);
      card = await r.form.openCard(`columns.${i}.heading`);
      await r.form.fill('Column name', column.name, card);
      await r.form.done();
      for (const [k, value] of column.values.entries()) {
        const cell = r.form.control(`${column.name} at level ${k + 1}`, r.sheet);
        if ((await cell.inputValue()) !== value) await r.form.fill(`${column.name} at level ${k + 1}`, value, r.sheet);
      }
    }
    const track = r.form.page.locator('[data-control-path="subclassLevels"]');
    const levels = s<number[]>(r.stats.subclassLevels);
    for (let level = 1; level <= 20; level++) {
      const cell = track.getByRole('button', { name: new RegExp(`^Level ${level}(?!\\d)`) });
      if ((await cell.getAttribute('aria-pressed')) !== String(levels.includes(level))) await cell.click();
    }
    await r.features();
    await r.equipmentOptions(s<Json[]>(r.stats.equipment));
    const heading = await r.sheet.locator('[data-control-path="multiclass"] .rte__content').getAttribute('aria-label');
    await r.prose(heading!, r.stats.multiclass);
    const options = r.parts.filter((p) => p.type === 'class-option');
    let at = 0;
    for (const [i, list] of s<{ name: string; text: string; options: Ref[] }[]>(r.stats.optionLists ?? []).entries()) {
      await r.form.press('+ Option list', r.sheet);
      await r.form.done();
      await r.form.fill(`Option list ${i + 1} name`, list.name, r.sheet);
      await r.prose('Intro', list.text, r.sheet.locator(`[data-control-path="optionLists.${i}.text"]`));
      for (let j = 0; j < list.options.length; j++, at++) {
        const part = options[at]!;
        if (j > 0) await r.form.press('+ Option', r.sheet);
        await r.form.fill('Option name', part.name, await r.form.openCard(`optionLists.${i}.options.${j}`));
        await r.form.done();
      }
      at -= list.options.length;
      if (list.options.length > 1) {
        // A new option is offered by `@` only once the draft has been saved and opened again.
        await r.reopen();
        r.notes.push('saved and opened the draft again so its options could link each other');
      }
      // Named first, so one option can link another further down the list.
      for (let j = 0; j < list.options.length; j++, at++) {
        const part = options[at]!;
        const c = await r.form.openCard(`optionLists.${i}.options.${j}`);
        const pre = part.stats.prerequisite;
        await r.prose('Prerequisite', pre, c);
        await r.prose('Text', part.stats.text, c);
        if (part.stats.repeatable !== undefined) {
          await c.locator(`[data-control-path="optionLists.${i}.options.${j}.repeatable-toggle"]`).click();
          await r.prose('Repeatable', part.stats.repeatable, c);
        }
        await r.form.done();
      }
    }
    // The margin's rules data: the multiclass training, and any grants.
    if (training.multiclass) {
      card = await r.form.openCard('training.multiclass');
      if (training.multiclass.armor) await r.chips('Armor', armor(training.multiclass.armor), card);
      for (const [i, weapon] of (training.multiclass.weapons ?? []).entries()) {
        await r.form.press('+ Weapon group', card);
        await r.form.control(`Weapon group ${i + 1}`, card).selectOption(weapon.group);
      }
      await r.form.done();
    }
  },
  spell: async (r) => {
    const { castingTime, range, components, duration } = s<Record<string, Json>>(r.stats);
    await r.form.number('Level', r.stats.level === 0 ? 'Cantrip' : (r.stats.level as number), r.sheet);
    await r.form.control('School', r.sheet).selectOption(String(r.stats.school));
    const card = await r.form.openCard('classes');
    await r.chips('Classes', s<Ref[]>(r.stats.classes).map((c) => nameOf(c.ref)), card);
    await r.form.done();
    await r.form.control('Casting time unit', r.sheet).selectOption(String(castingTime!.unit));
    if (castingTime!.trigger) await r.form.fill('Trigger', String(castingTime!.trigger), r.sheet);
    await r.form.chip('or Ritual', r.stats.ritual === true, r.sheet);
    await r.form.control('Range', r.sheet).selectOption(range!.kind === 'distance' ? 'feet' : String(range!.kind));
    if (range!.feet) await r.form.number('Range distance', range!.feet as number, r.sheet);
    await r.form.chip('V', components!.v === true, r.sheet);
    await r.form.chip('S', components!.s === true, r.sheet);
    const m = s<{ text: string; costGp?: number; consumed?: boolean } | undefined>(components!.m);
    await r.form.chip('M', m !== undefined, r.sheet);
    if (m) {
      await r.form.fill('Material component', m.text, r.sheet);
      if (m.costGp) {
        await r.form.chip('Costs GP', true, r.sheet);
        await r.form.number('Cost in GP', m.costGp, r.sheet);
      }
    }
    await r.form.control('Duration', r.sheet).selectOption(duration!.kind === 'timed' ? String(duration!.unit) : String(duration!.kind));
    if (duration!.amount) await r.form.number('Duration amount', duration!.amount as number, r.sheet);
    await r.form.chip('Concentration', duration!.concentration === true, r.sheet);
    await r.prose('Effect', r.stats.effect);
    const higher = r.sheet.locator('[data-control-path="higherLevels"] .rte__content');
    if (r.stats.higherLevels) await r.prose((await higher.getAttribute('aria-label'))!, r.stats.higherLevels);
    for (const [i, block] of s<Json[]>(r.stats.statBlocks ?? []).entries()) {
      await r.form.press('+ Stat block', r.margin);
      const at = r.form.card(`statBlocks.${i}`);
      await at.waitFor();
      const lines: Record<string, string> = { typeLine: 'Type line', ac: 'AC', hp: 'HP', speed: 'Speed', resistances: 'Resistances', immunities: 'Immunities', senses: 'Senses', languages: 'Languages', cr: 'CR' };
      // These fields' labels hold a hint too, so they're found by how the label starts.
      const field = async (label: string, value: unknown) => {
        const box = at.locator('label.create-field').filter({ has: r.form.page.locator('.create-field__label', { hasText: new RegExp(`^${label}$`) }) }).first().locator('input');
        await box.fill(String(value));
        await box.blur();
      };
      await field('Name', block.name);
      for (const [key, label] of Object.entries(lines)) if (block[key] !== undefined) await field(label, block[key]);
      for (const [ability, score] of Object.entries(s<Record<string, number>>(block.abilities))) await r.form.fill(ability.toUpperCase(), String(score), at);
      for (const [key, noun] of [['traits', 'trait'], ['actions', 'action']] as const) {
        for (const [j, item] of s<{ name: string; text: string }[]>(block[key] ?? []).entries()) {
          await r.form.press(`Add ${noun}`, at);
          const li = at.getByRole('group', { name: key === 'traits' ? 'Traits' : 'Actions', exact: true }).locator('.repeat-list__item').nth(j);
          await r.form.fill('Name', item.name, li);
          await r.prose('Text', item.text, li);
        }
      }
      await r.form.done();
    }
  },
  item: async (r) => {
    await r.form.control('Category', r.sheet).selectOption(String(r.stats.category));
    await r.form.control('Rarity', r.sheet).selectOption(String(r.stats.rarity));
    const attunement = s<{ required: boolean; requirement?: string }>(r.stats.attunement);
    await r.form.chip('Requires attunement', attunement.required, r.sheet);
    if (attunement.requirement) await r.form.fill('Who may attune', attunement.requirement, r.sheet);
    const charges = s<{ max: number; recharge?: string; depletion?: string } | undefined>(r.stats.charges);
    if (charges) {
      await r.form.press('+ Charges', r.sheet);
      const card = await r.form.openCard('charges');
      const box = card.locator('[data-control-path="charges.max"]').first();
      await box.fill(String(charges.max));
      await box.blur();
      await card.locator('[data-control-path="charges.recharge"]').first().fill(/^\S+(?: \+ \d+)?/.exec(charges.recharge!)![0]);
      await r.prose('When the last charge is spent', charges.depletion, card);
      await r.form.done();
    }
    const spells = s<{ spell: Ref; chargeCost?: number; maxChargeCost?: number; saveDc?: number }[]>(r.stats.spells ?? []);
    for (const [i, spell] of spells.entries()) {
      if (i === 0) await r.form.press('+ Spells', r.sheet);
      const card = await r.form.openCard('spells');
      if (i > 0) await r.search('Add a spell from the library', spell.spell, card);
      else await r.form.pick('Spell 1', nameOf(spell.spell.ref), card.locator('.page-row').first());
      const row = card.getByRole('group', { name: `Spell ${i + 1}`, exact: true });
      if (spell.chargeCost) {
        await r.form.press('+ Charges', row);
        if (spell.maxChargeCost) await r.form.number('Charges per casting: most', spell.maxChargeCost, row);
        await r.form.number('Charges per casting: least', spell.chargeCost, row);
      }
      if (spell.saveDc) {
        await r.form.press('+ Save DC', row);
        await r.form.number('Save DC', spell.saveDc, row);
      }
      await r.form.done();
    }
    await r.prose('Effect', r.stats.effect);
  },
  creature: async (r) => {
    const { form, sheet } = r;
    const c = s<Record<string, Json>>(r.stats);
    await form.control('Size', sheet).selectOption(s<string[]>(r.stats.size)[0]!);
    await form.control('Type', sheet).selectOption(String(r.stats.creatureType));
    if (r.stats.descriptors) await form.fill('Descriptors', s<string[]>(r.stats.descriptors).join(', '), sheet);
    await form.control('Alignment', sheet).selectOption(String(r.stats.alignment));
    for (const [ability, score] of Object.entries(c.abilities!)) await form.number({ str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' }[ability]!, score as number, sheet);
    await form.number('Challenge rating', { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' }[r.stats.cr as number] ?? String(r.stats.cr), sheet);
    await form.number('Armor Class', c.ac!.value as number, sheet);
    if (c.initiative?.proficiency) {
      const chip = sheet.locator('[data-control-path="initiative"]').locator('button').or(sheet.locator('button[data-control-path="initiative"]')).first();
      for (let i = 0; i < (c.initiative.proficiency === 'expertise' ? 2 : 1); i++) await chip.click();
    }
    await form.number('Hit dice', r.stats.hitDice as number, sheet);
    await form.number('Walk (ft)', c.speed!.walk as number, sheet);
    const other = Object.entries(c.speed!).filter(([mode]) => mode !== 'walk');
    if (other.length) {
      const card = await form.openCard('speed');
      for (const [mode, feet] of other) await form.number(`${title(mode)} (ft)`, feet as number, card);
    }
    await form.done();
    for (const ability of s<string[]>(r.stats.saveProficiencies ?? [])) await sheet.getByTitle(`Proficient in ${ability.toUpperCase()} saves`).click();
    if (r.stats.skills) {
      await form.press('+ Skills', sheet);
      const card = await form.openCard('skills');
      for (const [skill, level] of Object.entries(c.skills!)) {
        const cell = card.locator('.creature-sheet__skill').filter({ hasText: title(skill) });
        for (let i = 0; i < (level === 'expertise' ? 2 : 1); i++) await cell.locator('button').first().click();
      }
      await form.done();
    }
    if (c.immunities?.damage) {
      await form.press('+ Immunities', sheet);
      const card = await form.openCard('immunities');
      await r.chips('Damage immunities', s<string[]>(c.immunities.damage).map(title), card);
      await form.done();
    }
    let card = await form.openCard('senses');
    for (const [sense, feet] of Object.entries(c.senses ?? {})) await form.number(`${title(sense)} (ft)`, feet as number, card);
    card = await form.openCard('languages');
    await form.fill('Languages spoken', s<string[]>(c.languages!.spoken).join(', '), card);
    await form.done();
    if (r.stats.lair) await form.chip('Lair', true, sheet);

    const action = async (path: string, a: Json) => {
      const at = await form.openCard(path);
      await form.fill('Name', String(a.name), at);
      await form.control('Kind', at).selectOption(String(a.kind));
      if (a.save) {
        const save = s<{ ability: string; targets: string }>(a.save);
        await form.control('Save', at).selectOption(save.ability);
        await form.control('DC ability', at).selectOption(String(a.ability));
        await form.fill('Targets', save.targets, at);
        if (a.adjust) {
          const now = Number(/\d+/.exec(await form.control('Save DC', at).innerText())![0]);
          await form.number('Save DC', now + Number(a.adjust), at);
        }
      } else if (a.ability) {
        await form.control('Attack ability', at).selectOption(String(a.ability));
        if (a.reach) await form.number('Reach (ft)', a.reach as number, at);
      }
      const damage = s<{ dice: string; ability?: string; type: string; condition?: string }[]>(a.damage ?? []);
      if (damage.length === 0) {
        const extra = at.getByRole('button', { name: 'Remove Damage 1', exact: true });
        if (await extra.count()) await extra.click();
      }
      for (const [i, d] of damage.entries()) {
        const name = `Damage ${i + 1}`;
        if ((await at.getByRole('group', { name, exact: true }).count()) === 0) await form.press(i === 0 ? '+ Damage' : '+ More damage', at);
        const row = at.getByRole('group', { name, exact: true });
        const [count, die] = d.dice.split('d');
        await form.number(`${name} dice`, count!, row);
        await row.locator('.page-die-pick__trigger').click();
        await form.page.locator(`.menu__item[aria-label="d${die}"]:visible`).click();
        await form.control(`${name} ability`, row).selectOption(d.ability ?? '');
        await form.control(`${name} type`, row).selectOption(d.type);
        if (d.condition) await form.fill(`${name} condition`, d.condition, row);
      }
      if (a.uses) {
        const [, day, lair] = /^(\d+)\/day(?:, or (\d+)\/day in lair)?$/i.exec(String(a.uses))!;
        await form.number('Uses per day', day!, at);
        if (lair) await form.number('Uses per day in lair', lair, at);
      }
      if (a.recharge) {
        await form.control('Recharge', at).selectOption('roll');
        await form.number('Recharges on this roll or higher', String(a.recharge)[0]!, at);
      }
      for (const [field, label] of [['onHit', 'On a hit'], ['onFailure', 'On a failure'], ['onSuccess', 'On a success']] as const) {
        if (!a[field]) continue;
        const add = at.getByRole('button', { name: `+ ${label}`, exact: true });
        if (await add.count()) await add.click();
        await r.prose(label, a[field], at);
      }
      await r.prose('Text', a.text, at);
      await form.done();
    };
    for (const [list, section, noun] of [['traits', 'Traits', 'trait'], ['actions', 'Actions', 'action']] as const) {
      for (const [i, a] of s<Json[]>(r.stats[list] ?? []).entries()) {
        if ((await sheet.locator(`[data-card-path="${list}.${i}"]`).count()) === 0) await form.press(i === 0 ? `+ ${section}` : `Add ${noun}`, sheet);
        await action(`${list}.${i}`, a);
      }
    }
    const casting = c.spellcasting;
    if (casting) {
      await form.press('+ Spellcasting', sheet);
      const at = await form.openCard('spellcasting');
      await form.control('Spellcasting ability', at).selectOption(String(casting.ability));
      if (casting.includeAttack) await form.chip('Attack bonus', true, at);
      if (casting.noComponents) await form.control('Components', at).selectOption(String(casting.noComponents));
      const all = [...s<Ref[]>(casting.atWill ?? []).map((ref) => ({ ref, uses: 0 })), ...Object.entries(s<Record<string, Ref[]>>(casting.perDay ?? {})).sort(([a], [b]) => Number(b) - Number(a)).flatMap(([uses, refs]) => refs.map((ref) => ({ ref, uses: Number(uses) })))];
      for (const [i, { ref, uses }] of all.entries()) {
        await r.search('Add a spell from the library', ref, at);
        if (ref.note) await form.fill(`Spell ${i + 1} note`, ref.note, at);
        await form.number(`Spell ${i + 1} uses per day, 0 for at will`, uses, at);
      }
      await form.done();
    }
    const legendary = c.legendaryActions;
    if (legendary) {
      await form.press('+ Legendary actions', sheet);
      for (const [i, a] of s<Json[]>(legendary.items).entries()) {
        if (i > 0) await form.press('Add legendary action', sheet);
        await action(`legendary.${i}`, a);
      }
      const at = await form.openCard('legendary-intro');
      await form.number('Uses', legendary.uses as number, at);
      if (legendary.usesInLair) await form.number('Uses in lair', legendary.usesInLair as number, at);
      await r.prose('Intro', legendary.intro, at);
      await form.done();
    }
  },
};

/** Where two values differ, by path. Key order means nothing; list order does. */
export function differences(want: unknown, got: unknown, path = ''): string[] {
  if (want === null || want === undefined) return got === null || got === undefined ? [] : [`${path}: added ${JSON.stringify(got)}`];
  if (Array.isArray(want) || typeof want === 'object') {
    if (typeof got !== 'object' || got === null || Array.isArray(got) !== Array.isArray(want)) return [`${path}: ${JSON.stringify(want).slice(0, 160)} → ${JSON.stringify(got)?.slice(0, 160)}`];
    const keys = [...new Set([...Object.keys(want), ...Object.keys(got)])];
    return keys.flatMap((key) => differences((want as Json)[key], (got as Json)[key], path ? `${path}.${key}` : key));
  }
  return want === got ? [] : [`${path}: ${JSON.stringify(want)} → ${JSON.stringify(got)}`];
}

const COMPONENTS = new Set(['class-feature', 'class-option', 'species-trait']);
/** The component entries a parent lists, in order. */
export function partsOf(entry: EntryFile): EntryFile[] {
  const refs: string[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') {
      const ref = (value as Json).ref;
      if (typeof ref === 'string' && COMPONENTS.has(ref.split('/')[0]!)) refs.push(ref);
      Object.values(value).forEach(visit);
    }
  };
  visit(entry.stats);
  return refs.map((ref) => entryFile(...(ref.split('/') as [string, string])));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const only = (process.env.ONLY ?? '').split(',').filter(Boolean);
  const jobs = Object.entries(REBUILDS).flatMap(([type, ids]) => ids.map((id) => ({ type, id }))).filter(({ type, id }) => only.length === 0 || only.some((o) => o === type || o === `${type}/${id}`));
  // The longest first, so four at once finish together.
  const order = ['class', 'creature', 'subclass', 'spell'];
  jobs.sort((a, b) => (order.indexOf(a.type) + 99 * Number(!order.includes(a.type))) - (order.indexOf(b.type) + 99 * Number(!order.includes(b.type))));
  const lab = await openLab();
  const results: Json[] = [];
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { type, id } = job;
      const entry = entryFile(type, id);
      const parts = partsOf(entry);
      const form = await lab.form(type);
      const r = new Rebuild(form, entry, parts, lab.url);
      const start = Date.now();
      let failed: string | undefined;
      try {
        await r.common();
        await builders[type]!(r);
        await form.press('Save');
        await form.page.waitForTimeout(200);
      } catch (error) {
        failed = String(error).split('\n').slice(0, 4).join(' ').slice(0, 500);
        if (process.env.SHOTS) await form.page.screenshot({ path: `${process.env.SHOTS}/${type}-${id}.png` });
      }
      const made = failed ? await form.entry() : (await form.stored())[0]?.entry ?? (await form.entry());
      const madeParts = (await form.stored())[0]?.components ?? [];
      const diff = [...(['name', 'summary', 'description', 'stats'] as const).flatMap((key) => differences(entry[key], made[key], key)), ...parts.flatMap((part, i) => (['name', 'stats'] as const).flatMap((key) => differences(part[key], madeParts[i]?.[key], `${part.name}.${key}`)))];
      // Closing and opening it again must change nothing.
      const before = JSON.stringify([(await form.entry()).stats]);
      let reloaded: string[] = [];
      if (!failed) {
        const key = `dnd-5e-2024/${type}/${made.id}`;
        await form.page.goto(`${lab.url}dnd-5e-2024/create/${type}/?draft=${encodeURIComponent(key)}`);
        await form.ready();
        reloaded = differences(JSON.parse(before)[0], (await form.entry()).stats, 'stats');
      }
      results.push({ type, id, seconds: Math.round((Date.now() - start) / 1000), ...(failed && { failed }), diff, reloaded, notes: [...new Set(r.notes)], problems: await form.problems(), errors: form.errors });
      await form.close();
    }
  };
  await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 4) }, work));
  await lab.close();
  results.sort((a, b) => Object.keys(REBUILDS).indexOf(String(a.type)) - Object.keys(REBUILDS).indexOf(String(b.type)));
  const out = process.env.OUT ?? 'snapshots/evaluate/rebuild.json';
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(results, null, 2) + '\n');
  for (const r of results) console.log(`${r.type}/${r.id} ${r.seconds}s ${r.failed ? `FAILED ${r.failed}` : `${(r.diff as string[]).length} differences`}`);
}
