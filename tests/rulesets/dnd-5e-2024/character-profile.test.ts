// The dnd-5e-2024 character profile (docs/rulesets/dnd-5e-2024.md#characters, docs/site/templates.md#templates): the fixtures'
// identity, combat, abilities, skills and proficiencies, attacks, spellcasting, features, and equipment,
// each value from the derived values and each entry it names linked: on its page, built on the class
// page's parts, and in print as the framed stat block.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createContainer } from '#tests/support/container.ts';
import { describe, expect, it } from 'vitest';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { abilityRows, attackText, featCards, progressionProps, type Character } from '#site/rulesets/dnd-5e-2024/lib/character.ts';
import type { CharacterStats } from '#rulesets/dnd-5e-2024/types.ts';
import { entryNames, loadLibrary, refPaths, type Entry, type LoadedEntry } from '#site/lib/data/library.ts';
import { rulesData } from '#site/lib/rules/data.ts';
import definition from '#rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };
import { textOf } from '#tests/support/library-fixtures.ts';
import { FIXTURES } from '#tests/support/helpers.ts';

const ROOT = join(import.meta.dirname, '../../..');
const CONTENT = join(ROOT, 'content/dnd-5e-2024');
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const dir = async (path: string) => Promise.all((await readdir(path)).sort().map((f) => readJson(join(path, f)) as Promise<Entry>));

const files: Record<string, unknown> = {};
const rulesDir = join(ROOT, 'rulesets/dnd-5e-2024/rules');
for (const file of (await readdir(rulesDir, { recursive: true })).filter((f) => f.endsWith('.json'))) files[file] = await readJson(join(rulesDir, file));
const rules = rulesData(definition, files);
/** The fixtures and the whole library, which they name, with one of the library's characters, a full caster with cantrips. */
const entries = [
  ...(await dir(join(FIXTURES, 'character'))),
  (await readJson(join(CONTENT, 'character/aldric-marrowquill.json'))) as Entry,
  ...(await Promise.all((await readdir(CONTENT)).filter((type) => type !== 'character').map((type) => dir(join(CONTENT, type))))).flat(),
];
const all = loadLibrary(entries, [rules]);
const names = entryNames(all, [rules]);
const paths = refPaths([rules], all);

/** A spell section's tabs: each one's visible label and count, its dots, and its markup. */
const spellTabsOf = (section: string) =>
  [...section.matchAll(/<button[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => ({
    label: textOf(m[1]!.replace(/<span class="[^"]*visually-hidden[^"]*">[^<]*<\/span>/g, '')).trim(),
    dots: m[1]!.match(/class="tabs__dot"/g)?.length ?? 0,
    html: m[1]!,
  }));

const render = async (loaded: LoadedEntry, mode: 'screen' | 'print' = 'screen') =>
  (await (await createContainer()).renderToString(EntryTemplate, { props: { ...loaded, names, paths, mode } })).replace(/ data-astro-cid-\w+/g, '');
const character = (id: string) => all.find(({ entry }) => entry.type === 'character' && entry.id === id)!;

describe('the profile of a multiclass build', async () => {
  const brannoc = character('brannoc-ashguard');
  const html = await render(brannoc);
  const text = textOf(html);
  const printed = await render(brannoc, 'print');

  it('opens in print with its class levels and subclasses, its species and background', () => {
    expect(printed).toContain('<p class="statblock-header__subtitle">Fighter 3 (Champion) / Wizard 2</p>');
    expect(textOf(printed)).toContain('Species Dwarf Background Soldier');
  });

  it('shows its species, background, and subclasses on its page as the Library’s cards, each linking to its page', () => {
    const options = html.slice(html.indexOf('id="section-character-options"'));
    for (const href of ['/dnd-5e-2024/species/dwarf/', '/dnd-5e-2024/background/soldier/', '/dnd-5e-2024/subclass/champion/']) expect(options).toContain(href);
  });

  it('shows its feats on its page as a row of cards, each with its category and where it came from', () => {
    const cards = featCards(brannoc.entry.stats as CharacterStats, brannoc.shown ?? [], names);
    expect(cards.map((c) => [c.record.name, c.subtitle])).toEqual([
      ['Savage Attacker', 'Origin Feat · from Soldier'],
      ['Defense', 'Fighting Style Feat · Fighter 1'],
    ]);
    expect(html).toContain('aria-roledescription="carousel"');
  });

  it('shows its combat lines in print, and each score, modifier, and saving throw', () => {
    expect(textOf(printed)).toContain('Armor Class 18 Hit Points 45 Initiative +0 Speed 30 ft. Proficiency Bonus +3 Passive Perception 14');
    expect(text).not.toContain('Armor Class 18');
    expect(text).toContain('STR 17 +3 Save +6');
    expect(text).toContain('CHA 8 −1 Save −1');
    expect(html).toContain('ability-strip__save--proficient" role="cell" data-proficient>Save +6');
    expect(printed).toContain('<tr><th scope="row">STR</th><td>17</td><td>+3</td><td>+6</td></tr>');
    expect(printed).toContain('<tr><th scope="row">CHA</th><td>8</td><td>−1</td><td>−1</td></tr>');
  });

  it('does not mark an unproficient save as proficient when its bonus differs from the modifier', async () => {
    const d = structuredClone(brannoc.derived as unknown as Character);
    d.saves.cha = d.abilityMods.cha + 1;
    expect(abilityRows(d).find((row) => row.ability === 'CHA')?.proficient).toBe(false);
    const adjusted = await render({ ...brannoc, derived: d as unknown as Record<string, unknown> });
    const chaBox = [...adjusted.matchAll(/<div class="ability-strip__box"[^>]*>([\s\S]*?)<\/div>/g)].map((m) => m[1]!).find((b) => b.includes('CHA')) ?? '';
    expect(chaBox).toContain('Save +0');
    expect(chaBox).not.toContain('data-proficient');
    expect(chaBox).not.toContain('ability-strip__save--proficient');
  });

  it('lists every skill in print with its bonus, its proficiency and Expertise marked', () => {
    const printedText = textOf(printed);
    expect(printed.match(/<li>[^<]+<span class="character-skills__bonus">/g)).toHaveLength(18);
    expect(printedText).toContain('Athletics +6 (Proficient)');
    expect(printedText).toContain('History +7 (Expertise)');
    expect(printedText).toContain('Stealth +0');
    expect(printedText).not.toContain('Stealth +0 (');
  });

  it('lists every skill on its page in its ability’s box, its proficiency and Expertise marked, with a legend', () => {
    const boxes = [...html.matchAll(/<div class="ability-strip__box"[^>]*>([\s\S]*?)<\/ul><\/div>/g)].map((m) => textOf(m[1]!).trim());
    expect(boxes).toHaveLength(6);
    expect(html.match(/class="ability-strip__skill"/g)).toHaveLength(18);
    expect(boxes.find((b) => b.startsWith('STR'))).toContain('Athletics (Proficient) +6');
    expect(boxes.find((b) => b.startsWith('INT'))).toContain('History (Expertise) +7');
    expect(boxes.find((b) => b.startsWith('DEX'))).toContain('Stealth +0');
    expect(html).toContain('data-proficiency="expertise"');
    expect(html).toContain('class="ability-legend"');
    expect(html).not.toContain('character-skills');
  });

  it('lists its proficiencies, with a later class’s multiclass text, its saving throws only in print where no box marks them', () => {
    expect(textOf(printed)).toContain('Saving Throws Strength and Constitution Armor Light, Medium, and Heavy armor and Shields Weapons Simple and Martial weapons');
    expect(text).not.toContain('Saving Throws');
    expect(text).toContain('Armor Light, Medium, and Heavy armor and Shields Weapons Simple and Martial weapons');
    expect(html).toContain('<dt>Tools</dt><dd><a class="ref-link" href="/dnd-5e-2024/rules/tools/#equipment-gaming-set">Gaming Set</a> (dice)</dd>');
    expect(html).toContain('<dt>Languages</dt><dd>Common, Dwarvish, Giant</dd>');
    expect(html).toContain('<p><em><strong>As a Multiclass Wizard.</strong></em></p>');
  });

  it('shows an attack per equipped weapon, linked, with its Versatile damage, properties, and mastery', () => {
    expect(text).toContain('Longsword. +6 to hit, 1d8 + 3 Slashing damage, or 1d10 + 3 two-handed; Versatile; Mastery: Sap');
    expect(html).toContain('<em><strong><a class="ref-link" href="/dnd-5e-2024/rules/weapons/#equipment-longsword">Longsword</a>.</strong></em>');
  });

  it('prints a negative damage modifier with the minus sign, U+2212 (docs/rulesets/dnd-5e-2024.md#creature-display-forms)', () => {
    const text = attackText({
      ref: 'equipment/quarterstaff',
      weapon: 'equipment/quarterstaff',
      ability: 'str',
      attackBonus: 2,
      damage: { dice: '1d6', modifier: -1, type: 'bludgeoning', display: '1d6 - 1' },
      versatile: { dice: '1d8', display: '1d8 - 1' },
      properties: [{ ref: 'weapon-property/versatile' }],
      mastery: { ref: 'mastery-property/topple' },
    });
    expect(text).toContain('+2 to hit, 1d6 \u2212 1 Bludgeoning damage, or 1d8 \u2212 1 two-handed');
  });

  it('prints the Wizard’s spellcasting, its slots, and its spells by level', () => {
    expect(textOf(printed)).toContain('Wizard Intelligence, spell save DC 12, +4 to hit with spell attacks; 3 cantrips and 5 prepared Spell Slots 3 at level 1');
    expect(textOf(printed)).toContain('Level 1 Shield, Magic Missile');
  });

  it('shows its spells on its page as the class page’s spell tabs, each level’s tab with a dot per slot', () => {
    const section = html.slice(html.indexOf('id="section-spellcasting"'), html.indexOf('id="section-attacks"'));
    expect(textOf(section)).toContain('Wizard Intelligence, spell save DC 12, +4 to hit with spell attacks; 3 cantrips and 5 prepared');
    const tabs = spellTabsOf(section);
    expect(tabs.map((t) => t.label)).toEqual(['1 2']);
    expect(tabs[0]!.dots).toBe(3);
    expect(tabs[0]!.html).toContain('3 slots');
    expect(section).toContain('href="/dnd-5e-2024/spell/shield/"');
    expect(section).toContain('href="/dnd-5e-2024/spell/magic-missile/"');
  });

  it('shows each class’s Progression on its page, the slider at its class level with its first name marked, its subclass only on the timeline', () => {
    const [fighter, wizard] = progressionProps(brannoc.entry, brannoc.shown ?? [], { names, ruleset: 'dnd-5e-2024', paths });
    expect([fighter!.classId, fighter!.initialLevel, fighter!.markers, fighter!.subclasses?.map((s) => s.id), fighter!.initialSubclassId]).toEqual([
      'fighter',
      3,
      [{ level: 3, label: 'Brannoc' }],
      ['champion'],
      'champion',
    ]);
    expect([wizard!.classId, wizard!.initialLevel, wizard!.subclasses]).toEqual(['wizard', 2, undefined]);
    expect(fighter!.levels).toHaveLength(20);
    expect(fighter!.levels[0]!.features[0]!.href).toMatch(/^\/dnd-5e-2024\/class\/fighter\/#class-feature-/);
    expect(html.match(/<astro-island[^>]*component-url="[^"]*ClassProgression/g)).toHaveLength(2);
  });

  it('lists its features by source, each linked to its section, and its feats with where they came from', () => {
    expect(html).toContain('<dt>Champion</dt><dd><a class="ref-link" href="/dnd-5e-2024/subclass/champion/#class-feature-champion-improved-critical">Improved Critical</a>');
    expect(html).toContain('<a class="ref-link" href="/dnd-5e-2024/class/wizard/#class-feature-wizard-scholar">Scholar</a></dd>');
    expect(html).toContain('<dt>Dwarf</dt><dd><a class="ref-link" href="/dnd-5e-2024/species/dwarf/#species-trait-dwarf-darkvision">Darkvision</a>');
    expect(text).toContain('Feats Savage Attacker (Soldier), Defense (Fighter 1)');
  });

  it('prints what it has equipped, with the base item and variant', () => {
    expect(textOf(printed)).toContain('Armor, +1, +2, or +3 (Chain Mail, +1)');
  });

  it('shows what it has equipped on its page once, in a closed section’s rules table, each linked, a magic item with its base item’s statistics', () => {
    const equipment = html.slice(html.indexOf('id="section-equipment"'));
    expect(html).toMatch(/<details class="accordion character-section" id="section-equipment"(?![^>]*\sopen)/);
    expect(equipment).toContain('href="/dnd-5e-2024/item/armor-1-2-or-3/"');
    expect(equipment).toContain('href="/dnd-5e-2024/rules/weapons/#equipment-longsword"');
    const row = textOf(equipment.slice(equipment.indexOf('item/armor-1-2-or-3/'), equipment.indexOf('</tr>', equipment.indexOf('item/armor-1-2-or-3/'))));
    expect(row).toContain('Armor, +1, +2, or +3 (+1)');
    expect(row).toContain('55 lb.');
    expect(html).not.toContain('character-equipment');
  });

  it('marks an item it is attuned to', async () => {
    const attuned = structuredClone(entries.find((e) => e.type === 'character' && e.id === 'brannoc-ashguard')!);
    (attuned.stats as { equipped: unknown[] }).equipped.push({ ref: 'item/cloak-of-protection', attuned: true });
    const loaded = loadLibrary([attuned, ...entries.filter((e) => e !== entries.find((x) => x.id === 'brannoc-ashguard'))], [rules]);
    const withCloak = loaded.find(({ entry }) => entry.id === 'brannoc-ashguard')!;
    expect(textOf(await render(withCloak, 'print'))).toContain('Cloak of Protection (attuned)');
    expect(textOf(await render(withCloak))).toContain('Cloak of Protection (attuned)');
  });

  it('has no fill-in boxes, and shows its description in print, where the detail page’s lore isn’t', () => {
    expect(html).not.toMatch(/<input|<textarea/);
    expect(html).not.toContain('Description');
    expect(printed).toContain('Description');
    expect(textOf(printed)).toContain('Brannoc held a pass for three winters');
  });
});

describe('the profile of a single-class build', async () => {
  const maelis = character('sister-maelis');
  const html = await render(maelis);
  const text = textOf(html);

  it('shows the simplest profile: one class and its subclass, its shield in its Armor Class, and its slots', async () => {
    const printed = textOf(await render(maelis, 'print'));
    expect(printed).toContain('Cleric 3 (Life Domain)');
    expect(printed).toContain('Armor Class 16 Hit Points 24');
    expect(printed).toContain('Spell Slots 4 at level 1, 2 at level 2');
    expect(printed).toContain('Level 1 Cure Wounds');
    expect(html).toContain('href="/dnd-5e-2024/spell/cure-wounds/"');
    expect(text).not.toContain('Multiclass');
  });

  it('shows a weapon without properties as its hit, damage, and mastery', () => {
    expect(text).toContain('Mace. +3 to hit, 1d6 + 1 Bludgeoning damage; Mastery: Sap');
  });
});

describe('a full caster’s page', async () => {
  const html = await render(character('aldric-marrowquill'));

  it('has a Cantrip tab first, with no dots, then a tab per spell level with a dot per slot', () => {
    const tabs = spellTabsOf(html.slice(html.indexOf('id="section-spellcasting"'), html.indexOf('id="section-attacks"')));
    expect(tabs.map((t) => [t.label.split(' ')[0], t.dots])).toEqual([
      ['C', 0],
      ['1', 4],
      ['2', 3],
      ['3', 3],
    ]);
  });
});

describe('a martial build’s page', async () => {
  const martial = structuredClone(entries.find((e) => e.type === 'character' && e.id === 'brannoc-ashguard')!);
  const stats = martial.stats as CharacterStats;
  stats.classes = stats.classes.slice(0, 1);
  delete stats.spells;
  const loaded = loadLibrary([martial, ...entries.filter((e) => !(e.type === 'character' && e.id === 'brannoc-ashguard'))], [rules]).find(({ entry }) => entry.id === 'brannoc-ashguard')!;
  const html = await render(loaded);

  it('has no Spellcasting section and no spell tabs', () => {
    expect((loaded.derived as unknown as Character).spellcasting).toEqual([]);
    expect(html).not.toContain('id="section-spellcasting"');
    expect(html).not.toContain('role="tab"');
  });
});

describe('an embedded profile', async () => {
  it('keeps the stat block, as a preview shows it, with no islands', async () => {
    const html = (await (await createContainer()).renderToString(EntryTemplate, { props: { ...character('brannoc-ashguard'), names, paths, mode: 'screen', embedded: true } })).replace(/ data-astro-cid-\w+/g, '');
    expect(html).toContain('character-skills');
    expect(html).not.toContain('astro-island');
  });
});
