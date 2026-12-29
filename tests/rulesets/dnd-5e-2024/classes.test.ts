// dnd-5e-2024 classes and subclasses (docs/rulesets/dnd-5e-2024.md#classes, docs/rulesets/dnd-5e-2024.md#subclasses): page
// types whose features and options are class-feature and class-option components, their schemas,
// checks, derived Features table and spell list, and their pages.
import { readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateLibrary } from '#scripts/validate/index.ts';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { classLines, featuresTable, spellListTables, subclassTrackData } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { entryNames, loadLibrary, refPaths, refTargets, type Entry } from '#site/lib/data/library.ts';
import { groupPageRefs } from '#site/lib/entries/ref-groups.ts';
import { rulesData } from '#site/lib/rules/data.ts';
import { deriveClass, deriveClassLinked, deriveSubclassLinked, levelFeatures } from '#rulesets/dnd-5e-2024/classes.ts';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { ClassStats, DerivedClass, LinkedClass, SpellStats, SubclassStats } from '#rulesets/dnd-5e-2024/types.ts';
import definition from '#rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };
import { linkedLibrary } from '#rulesets/module.ts';
import { FIXTURES, fixtureDependencies, libraryWithout, tempLibrary } from '#tests/support/helpers.ts';
import { createContainer } from '#tests/support/container.ts';
import { withoutContents } from '#tests/support/library-fixtures.ts';

const ROOT = join(import.meta.dirname, '../../..');
const CONTENT = join(ROOT, 'content/dnd-5e-2024');
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const dir = async (path: string) =>
  Promise.all((await readdir(path)).sort().map((f) => readJson(join(path, f)) as Promise<Entry & Record<string, any>>));
const fixtures = async () => [
  ...(await dir(join(FIXTURES, 'class'))),
  ...(await dir(join(FIXTURES, 'subclass'))),
  ...(await dir(join(FIXTURES, 'class-feature'))),
  ...(await dir(join(FIXTURES, 'class-option'))),
];
/**
 * The fixtures and the rest of the library: its SRD spells, which the features name and the spell
 * list derives from, and every other entry they or their links reach. The library's own classes and
 * their components stay out, and so do the entries that link to them (characters name classes), since the fixtures stand in for the Sorcerer and Draconic Sorcery.
 */
const FIXTURE_TYPES = new Set(['class', 'class-feature', 'class-option', 'subclass']);
const loadWithSpells = async () => {
  const own = await fixtures();
  return [...own, ...(await libraryWithout<Entry & Record<string, any>>([...FIXTURE_TYPES], own))];
};
/** Read once per file; each caller gets its own copy, so a test's changes stay its own. */
let library: ReturnType<typeof loadWithSpells> | undefined;
const withSpells = async () => structuredClone(await (library ??= loadWithSpells()));

const loadMinimal = async () => {
  const own = await fixtures();
  return [...own, ...(await fixtureDependencies<Entry & Record<string, any>>(own, [...FIXTURE_TYPES], 'dnd-5e-2024', ['spell/fireball']))];
};
let minimalLibrary: ReturnType<typeof loadMinimal> | undefined;
const minimalWithSpells = async () => structuredClone(await (minimalLibrary ??= loadMinimal()));
/**
 * Each validation test writes and validates the whole library, once or twice, which takes a few
 * seconds alone and more when other test files share the machine; Vitest's 5 s default is too tight.
 */
const VALIDATION_TIMEOUT = 30_000;

const temps: string[] = [];
afterEach(async () => {
  await Promise.all(temps.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

async function validateEntries(entries: Record<string, any>[], change: (entries: Record<string, any>[]) => Record<string, any>[] | void = () => {}) {
  entries = change(entries) ?? entries;
  const lib = await tempLibrary(entries);
  temps.push(lib.repo);
  const result = await validateLibrary(lib.content, { assetsRoot: lib.repo });
  return { ...result, messages: result.errors.map((e) => `${e.file}: ${e.message}`), warns: result.warnings.map((e) => `${e.file}: ${e.message}`) };
}
const validate = async (change: (entries: Record<string, any>[]) => Record<string, any>[] | void = () => {}) =>
  validateEntries(await withSpells(), change);
const validateMinimal = async (change: (entries: Record<string, any>[]) => Record<string, any>[] | void = () => {}) =>
  validateEntries(await minimalWithSpells(), change);
const byId = (entries: Record<string, any>[], type: string, id: string) => entries.find((e) => e.type === type && e.id === id)!;

describe('validation', { timeout: VALIDATION_TIMEOUT }, () => {
  it('passes the fixtures, with each feature and option on its parent', async () => {
    const result = await validate();
    expect(result.messages).toEqual([]);
    // Only the fixtures' own warnings: the rest of the library is here so links resolve, and its
    // warnings, such as an authored DC on a creature, are notes for its reviewer (#350).
    expect(result.warnings.filter((w) => FIXTURE_TYPES.has(w.file.split('/')[2]!)).map((w) => `${w.file}: ${w.message}`)).toEqual([]);
    const on = (parent: string, type: string) => result.components.filter((c) => c.parent === parent && c.entry.type === type).map((c) => c.entry.id);
    expect(on('class/sorcerer', 'class-feature')).toHaveLength(10);
    expect(on('class/sorcerer', 'class-option')).toHaveLength(10);
    expect(on('subclass/draconic-sorcery', 'class-feature')).toEqual([
      'draconic-sorcery-draconic-resilience',
      'draconic-sorcery-draconic-spells',
      'draconic-sorcery-dragon-companion',
      'draconic-sorcery-dragon-wings',
      'draconic-sorcery-elemental-affinity',
    ]);
  });

  it('rejects a primary ability join with one ability, a third saving throw, a short column, and a ref of another type', async () => {
    const { messages } = await validateMinimal((entries) => {
      const s = byId(entries, 'class', 'sorcerer').stats;
      s.primaryAbility.join = 'or';
      s.savingThrows.push('wis');
      s.columns[0].values.pop();
      s.features.push({ ref: 'class-option/sorcerer-careful-spell' });
    });
    const file = 'content/dnd-5e-2024/class/sorcerer.json';
    expect(messages).toContain(`${file}: stats.primaryAbility: must NOT be valid`);
    expect(messages).toContain(`${file}: stats.savingThrows: must NOT have more than 2 items`);
    expect(messages).toContain(`${file}: stats.columns[0].values: must NOT have fewer than 20 items`);
    expect(messages).toContain(`${file}: stats.features[10].ref: must match pattern "^class-feature/[a-z0-9]+(-[a-z0-9]+)*$"`);
  });

  it('requires a join with two primary abilities, and 20 prepared-spell values', async () => {
    const { messages } = await validateMinimal((entries) => {
      const s = byId(entries, 'class', 'sorcerer').stats;
      s.primaryAbility.abilities.push('con');
      s.spellcasting.prepared.push(23);
    });
    expect(messages).toContain('content/dnd-5e-2024/class/sorcerer.json: stats.primaryAbility: missing required key "join"');
    expect(messages).toContain('content/dnd-5e-2024/class/sorcerer.json: stats.spellcasting.prepared: must NOT have more than 20 items');
  });

  it('rejects features out of level order, a first subclass level with no feature, and levels that descend', async () => {
    const { messages } = await validateMinimal((entries) => {
      const s = byId(entries, 'class', 'sorcerer').stats;
      [s.features[0], s.features[2]] = [s.features[2], s.features[0]];
      s.subclassLevels = [4, 3, 14, 18];
      byId(entries, 'class-feature', 'sorcerer-metamagic').stats.levels = [10, 2];
    });
    const file = 'content/dnd-5e-2024/class/sorcerer.json';
    expect(messages).toContain(`${file}: stats.features[1]: class-feature/sorcerer-innate-sorcery at level 1 is listed after class-feature/sorcerer-font-of-magic at level 2; features are in level order`);
    expect(messages).toContain(`${file}: stats.subclassLevels: subclass levels 4, 3, 14, 18 must ascend`);
    expect(messages).toContain('content/dnd-5e-2024/class-feature/sorcerer-metamagic.json: stats.levels: levels 10, 2 must ascend');
  });

  it('rejects an official class that lists spells, and allows a homebrew one', async () => {
    const srd = await validateMinimal((entries) => {
      byId(entries, 'class', 'sorcerer').stats.spells = [{ ref: 'spell/fireball' }];
    });
    expect(srd.messages).toContain(
      "content/dnd-5e-2024/class/sorcerer.json: stats.spells: an official class's spell list is derived from its spells' classes; only a homebrew class lists spells",
    );
    const custom = await validateMinimal((entries) => {
      const sorcerer = byId(entries, 'class', 'sorcerer');
      sorcerer.stats.spells = [{ ref: 'spell/fireball' }];
      sorcerer.author = 'bardic-inspiration';
      // A custom class can't take the SRD class's name.
      sorcerer.name = 'Spellweaver';
    });
    expect(custom.messages.filter((m) => m.includes('class/sorcerer.json'))).toEqual([]);
  });

  it('warns a custom class about a missing level 1 feature and an empty level', async () => {
    const custom = (entries: Record<string, any>[]) => {
      for (const e of entries.filter((e) => ['class', 'class-feature', 'class-option', 'subclass'].includes(e.type))) e.author = 'bardic-inspiration';
    };
    // Levels 9, 11, 13, and 15 give a Sorcerer only what its table shows: a higher spell slot and a Sorcery Point.
    const { warns: asPrinted } = await validateMinimal(custom);
    expect(asPrinted.filter((w) => w.includes('no feature or subclass level'))).toEqual([]);
    const { warns } = await validateMinimal((entries) => {
      custom(entries);
      const sorcerer = byId(entries, 'class', 'sorcerer').stats;
      delete sorcerer.columns;
      byId(entries, 'class-feature', 'sorcerer-ability-score-improvement').stats.levels = [4, 8, 16];
    });
    // Level 12 has no new slot either; the others still do.
    expect(warns).toContain('content/dnd-5e-2024/class/sorcerer.json: stats.features: no feature or subclass level at level 12');
    const { warns: noFirst } = await validateMinimal((entries) => {
      const sorcerer = byId(entries, 'class', 'sorcerer');
      sorcerer.author = 'bardic-inspiration';
      byId(entries, 'class-feature', 'sorcerer-spellcasting').stats.levels = [2];
      byId(entries, 'class-feature', 'sorcerer-innate-sorcery').stats.levels = [2];
    });
    expect(noFirst).toContain('content/dnd-5e-2024/class/sorcerer.json: stats.features: no feature at level 1');
  });

  it("rejects a subclass feature off its class's subclass levels, and a subclass level with no feature", async () => {
    const { messages } = await validateMinimal((entries) => {
      byId(entries, 'class-feature', 'draconic-sorcery-dragon-wings').stats.levels = [13];
    });
    const file = 'content/dnd-5e-2024/subclass/draconic-sorcery.json';
    expect(messages).toContain(`${file}: stats.features[3]: class-feature/draconic-sorcery-dragon-wings is at level 13, not one of class/sorcerer's subclass levels (3, 6, 14, 18)`);
    expect(messages).toContain(`${file}: stats.features: no feature at subclass level 14 of class/sorcerer`);
  });

  it('rejects subclass features out of level order', async () => {
    const { messages } = await validateMinimal((entries) => {
      const s = byId(entries, 'subclass', 'draconic-sorcery').stats;
      [s.features[2], s.features[3]] = [s.features[3], s.features[2]];
    });
    expect(messages).toEqual([
      'content/dnd-5e-2024/subclass/draconic-sorcery.json: stats.features[3]: class-feature/draconic-sorcery-elemental-affinity at level 6 is listed after class-feature/draconic-sorcery-dragon-wings at level 14; features are in level order',
    ]);
  });

  it('rejects a subclass whose class is missing or another type', async () => {
    const { messages } = await validateMinimal((entries) => {
      byId(entries, 'subclass', 'draconic-sorcery').stats.class = { ref: 'class/artificer' };
    });
    expect(messages).toContain('content/dnd-5e-2024/subclass/draconic-sorcery.json: stats.class: ref "class/artificer" does not resolve: no class has id "artificer"');
  });
});

describe('the note about a level that gains nothing', () => {
  it('stays off every class of the SRD, whose casters gain only spell slots at some levels', async () => {
    const features = new Map((await dir(join(CONTENT, 'class-feature'))).map((e) => [`class-feature/${e.id}`, e]));
    const classes = (await dir(join(CONTENT, 'class'))).filter((e) => e.author === 'publisher');
    expect(classes.length).toBeGreaterThanOrEqual(12);
    for (const one of classes) {
      const issues = ruleset.checkLinks!('class', one.stats, (key) => features.get(key), () => undefined, `class/${one.id}`);
      expect(issues.filter((i) => i.level === 'warning'), one.id).toEqual([]);
    }
  });
});

describe('derivation', () => {
  const sorcerer = async () => (await dir(join(FIXTURES, 'class')))[0]!.stats as ClassStats;
  const caster = (progression: 'full' | 'half' | 'pact'): ClassStats => ({
    ...({} as ClassStats),
    hitDie: 'd8',
    features: [],
    subclassLevels: [3],
    spellcasting: { ability: 'cha', progression, prepared: Array(20).fill(1) },
  });

  it('derives the proficiency bonus, casterType, and full-caster slots from the tables', async () => {
    const d = deriveClass(await sorcerer(), tables);
    expect(d.proficiencyBonus).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6]);
    expect(d.casterType).toBe('full');
    expect(d.spellSlots![0]).toEqual([2]);
    expect(d.spellSlots![19]).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
    expect(d.pactSlots).toBeUndefined();
    const martial = deriveClass({ ...(await sorcerer()), spellcasting: undefined }, tables);
    expect(martial.casterType).toBe('none');
  });

  it('reads a half caster at half its level rounded up, as the Paladin’s slots are', () => {
    const d = deriveClass(caster('half'), tables);
    expect(d.casterType).toBe('half');
    const slots = d.spellSlots!;
    expect(slots.slice(0, 5)).toEqual([[2], [2], [3], [3], [4, 2]]);
    expect(slots[19]).toEqual([4, 3, 3, 3, 2]);
  });

  it('reads a pact caster’s slots and slot level from the Pact Magic table, as the Warlock’s are', () => {
    const d = deriveClass(caster('pact'), tables);
    expect(d.casterType).toBe('pact');
    expect(d.spellSlots).toBeUndefined();
    expect(d.pactSlots!.map((r) => `${r.slots}/${r.slotLevel}`)).toEqual([
      '1/1', '2/1', '2/2', '2/2', '2/3', '2/3', '2/4', '2/4', '2/5', '2/5', '3/5', '3/5', '3/5', '3/5', '3/5', '3/5', '4/5', '4/5', '4/5', '4/5',
    ]);
  });

  it('names a feature at each of its levels, with a row’s note, and "Subclass feature" at the subclass levels', () => {
    const stats: ClassStats = {
      ...caster('pact'),
      features: [{ ref: 'class-feature/warlock-pact-magic' }, { ref: 'class-feature/warlock-mystic-arcanum' }, { ref: 'class-feature/warlock-improved-x' }, { ref: 'class-feature/warlock-improved-x-17' }],
      subclassLevels: [3, 6, 10, 14],
    };
    const feature = (id: string, levels: unknown[]) => ({ type: 'class-feature', id, name: id, stats: { levels, text: 'x' } });
    const { featureRows } = deriveClassLinked('warlock', stats, linkedLibrary([
      feature('warlock-pact-magic', [1]),
      feature('warlock-mystic-arcanum', [{ level: 11, note: 'level 6 spell' }, { level: 13, note: 'level 7 spell' }]),
      feature('warlock-improved-x', [13]),
      feature('warlock-improved-x-17', [17]),
    ]));
    expect(featureRows[0]).toEqual({ features: [{ ref: 'class-feature/warlock-pact-magic' }], subclass: false });
    expect(featureRows[2]).toEqual({ features: [], subclass: true });
    expect(featureRows[5]).toEqual({ features: [], subclass: true });
    expect(featureRows[12]).toEqual({
      features: [{ ref: 'class-feature/warlock-mystic-arcanum', note: 'level 7 spell' }, { ref: 'class-feature/warlock-improved-x' }],
      subclass: false,
    });
    expect(featureRows[16]!.features).toEqual([{ ref: 'class-feature/warlock-improved-x-17' }]);
  });

  it('reads "Subclass feature" at the first subclass level until the class’s own subclass feature is there', () => {
    const at3 = (names: string[]) => {
      const stats: ClassStats = { ...caster('pact'), features: names.map((_, i) => ({ ref: `class-feature/f${i}` })), subclassLevels: [3, 6] };
      const { featureRows } = deriveClassLinked('weaver', stats, linkedLibrary(names.map((name, i) => ({ type: 'class-feature', id: `f${i}`, name, stats: { levels: [3], text: 'x' } }))));
      return featureRows[2]!.subclass;
    };
    expect(at3([])).toBe(true);
    expect(at3(['Evasion'])).toBe(true);
    expect(at3(['Evasion', 'Weaver Subclass'])).toBe(false);
  });

  it('derives the spell list from the spells whose classes name it, and a custom class’s own spells', async () => {
    const entries = (await withSpells()).map((e) => ({ type: e.type, id: e.id, name: e.name, stats: e.stats, author: e.author }));
    const { spellList, subclasses, subclassCount } = deriveClassLinked('sorcerer', await sorcerer(), linkedLibrary(entries));
    expect(subclasses).toEqual(['subclass/draconic-sorcery']);
    expect(subclassCount).toBe(1);
    // The SRD's Sorcerer cantrips, in its order.
    expect(spellList[0]!.spells.map((s) => s.ref.slice('spell/'.length))).toEqual([
      'acid-splash', 'chill-touch', 'dancing-lights', 'elementalism', 'fire-bolt', 'light', 'mage-hand', 'mending', 'message',
      'minor-illusion', 'poison-spray', 'prestidigitation', 'ray-of-frost', 'shocking-grasp', 'sorcerous-burst', 'true-strike',
    ]);
    expect(spellList.map((l) => l.level)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const level1 = spellList[1]!.spells;
    expect(level1.find((s) => s.ref === 'spell/detect-magic')).toMatchObject({
      concentration: true,
      ritual: true,
      material: false,
      castingTime: { amount: 1, unit: 'action' },
      range: { kind: 'self' },
    });
    expect(level1.find((s) => s.ref === 'spell/chromatic-orb')).toMatchObject({
      concentration: false,
      ritual: false,
      material: true,
      castingTime: { amount: 1, unit: 'action' },
      range: { kind: 'distance', feet: 90 },
    });
    const custom = deriveClassLinked('wayfinder', { ...(await sorcerer()), spells: [{ ref: 'spell/cure-wounds' }] }, linkedLibrary(entries));
    expect(custom.spellList.flatMap((l) => l.spells.map((s) => s.ref))).toEqual(['spell/cure-wounds']);
    expect(custom.subclassCount).toBe(0);
  });

  it('lists only official spells and subclasses for an official class, and homebrew too for a homebrew one (docs/rulesets/dnd-5e-2024.md#classes)', async () => {
    const entries = (await withSpells()).map((e) => ({ type: e.type, id: e.id, name: e.name, stats: e.stats, author: e.author, source: e.source }));
    const rattle = entries.find((e) => e.type === 'spell' && e.id === 'rattle')!;
    expect(rattle.author).not.toBe('publisher');
    expect((rattle.stats as SpellStats).classes).toContainEqual({ ref: 'class/sorcerer' });
    const draconic = entries.find((e) => e.type === 'subclass' && e.id === 'draconic-sorcery')!;
    const homebrewSubclass = { ...draconic, id: 'ember-soul', name: 'Ember Soul', author: 'bardic-inspiration', source: 'Homebrew Compendium' };
    const earlierHomebrew = { ...draconic, id: 'aether-soul', name: 'Aether Soul', author: 'bardic-inspiration', source: 'Homebrew Compendium' };
    const all = [...entries, homebrewSubclass, earlierHomebrew];
    const srd = deriveClassLinked('sorcerer', await sorcerer(), linkedLibrary(all));
    expect(srd.spellList.flatMap((l) => l.spells.map((s) => s.ref))).not.toContain('spell/rattle');
    expect(srd.subclasses).toEqual(['subclass/draconic-sorcery']);
    // subclassCards includes all subclasses referencing the class, ordered official first then alphabetical.
    expect(srd.subclassCards?.map((c) => ({ id: c.id, official: c.official, source: c.source }))).toEqual([
      { id: 'draconic-sorcery', official: true, source: 'SRD 5.2' },
      { id: 'aether-soul', official: false, source: 'Homebrew Compendium' },
      { id: 'ember-soul', official: false, source: 'Homebrew Compendium' },
    ]);
    expect(srd.subclassCards?.[0]).toMatchObject({
      ref: 'subclass/draconic-sorcery',
      id: 'draconic-sorcery',
      name: 'Draconic Sorcery',
      tagline: 'Breathe the Magic of Dragons',
      official: true,
      source: 'SRD 5.2',
    });
    expect(srd.subclassCards?.[0]?.featuresByLevel).toEqual([
      {
        level: 3,
        features: [
          { ref: 'class-feature/draconic-sorcery-draconic-resilience', name: 'Draconic Resilience' },
          { ref: 'class-feature/draconic-sorcery-draconic-spells', name: 'Draconic Spells' },
        ],
      },
      { level: 6, features: [{ ref: 'class-feature/draconic-sorcery-elemental-affinity', name: 'Elemental Affinity' }] },
      { level: 14, features: [{ ref: 'class-feature/draconic-sorcery-dragon-wings', name: 'Dragon Wings' }] },
      { level: 18, features: [{ ref: 'class-feature/draconic-sorcery-dragon-companion', name: 'Dragon Companion' }] },
    ]);
    expect(srd.subclassCount).toBe(1);
    // The same class as homebrew: its list takes every spell and subclass that names it.
    const self = all.find((e) => e.type === 'class' && e.id === 'sorcerer')!;
    const custom = all.map((e) => (e === self ? { ...e, author: 'bardic-inspiration' } : e));
    const homebrew = deriveClassLinked('sorcerer', await sorcerer(), linkedLibrary(custom));
    expect(homebrew.spellList.flatMap((l) => l.spells.map((s) => s.ref))).toContain('spell/rattle');
    expect(homebrew.subclasses).toEqual(['subclass/aether-soul', 'subclass/draconic-sorcery', 'subclass/ember-soul']);
    expect(homebrew.subclassCount).toBe(3);
  });

  it('derives hitPoints and per-level progression across full, half, pact, and non-casters', async () => {
    const full = deriveClass(await sorcerer(), tables);
    expect(full.hitPoints).toEqual({ die: 6, atLevel1: 6, fixedPerLevel: 4 });
    expect(full.levels).toHaveLength(20);
    expect(full.levels[0]).toEqual({
      level: 1,
      proficiencyBonus: 2,
      columns: [{ name: 'Sorcery Points', value: '—' }],
      cantrips: 4,
      prepared: 2,
      spellSlots: [2],
      subclass: false,
    });
    expect(full.levels[2]).toMatchObject({ level: 3, subclass: true, spellSlots: [4, 2] });
    expect(full.levels[19]).toMatchObject({ level: 20, proficiencyBonus: 6, cantrips: 6, prepared: 22, subclass: false });

    const half = deriveClass({ ...caster('half'), hitDie: 'd10' }, tables);
    expect(half.hitPoints).toEqual({ die: 10, atLevel1: 10, fixedPerLevel: 6 });
    expect(half.levels[0]).toEqual({
      level: 1,
      proficiencyBonus: 2,
      columns: [],
      prepared: 1,
      spellSlots: [2],
      subclass: false,
    });
    expect('cantrips' in half.levels[0]!).toBe(false);
    expect('pactSlots' in half.levels[0]!).toBe(false);
    expect(half.levels[2]!.subclass).toBe(true);

    const pact = deriveClass({ ...caster('pact'), hitDie: 'd8', spellcasting: { ability: 'cha', progression: 'pact', cantrips: Array(20).fill(2), prepared: Array(20).fill(2) } }, tables);
    expect(pact.hitPoints).toEqual({ die: 8, atLevel1: 8, fixedPerLevel: 5 });
    expect(pact.levels[2]).toMatchObject({ level: 3, cantrips: 2, prepared: 2, pactSlots: { slots: 2, slotLevel: 2 }, subclass: true });
    expect('spellSlots' in pact.levels[2]!).toBe(false);

    const martial: ClassStats = {
      ...(await sorcerer()),
      hitDie: 'd12',
      columns: [{ name: 'Rages', values: Array.from({ length: 20 }, (_, i) => String(i < 2 ? 2 : 3)) }],
      spellcasting: undefined,
      subclassLevels: [3, 6, 10, 14],
    };
    const nonCaster = deriveClass(martial, tables);
    expect(nonCaster.hitPoints).toEqual({ die: 12, atLevel1: 12, fixedPerLevel: 7 });
    expect(nonCaster.levels[0]).toEqual({
      level: 1,
      proficiencyBonus: 2,
      columns: [{ name: 'Rages', value: '2' }],
      subclass: false,
    });
    expect('cantrips' in nonCaster.levels[0]!).toBe(false);
    expect('prepared' in nonCaster.levels[0]!).toBe(false);
    expect('spellSlots' in nonCaster.levels[0]!).toBe(false);
    expect('pactSlots' in nonCaster.levels[0]!).toBe(false);
    expect(nonCaster.levels[2]!.subclass).toBe(true);
    expect(nonCaster.levels[5]!.subclass).toBe(true);
  });

  it('returns per-level features and deduplicated earlier features across repeated and noted features', () => {
    const featureRows: LinkedClass['featureRows'] = Array.from({ length: 20 }, (_, i) => {
      const level = i + 1;
      if (level === 1) return { features: [{ ref: 'class-feature/f-second-wind' }], subclass: false };
      if (level === 2) return { features: [{ ref: 'class-feature/f-action-surge', note: 'one use' }], subclass: false };
      if (level === 3) return { features: [{ ref: 'class-feature/f-subclass' }], subclass: false };
      if (level === 4 || level === 8) return { features: [{ ref: 'class-feature/f-asi' }], subclass: false };
      if (level === 17) return { features: [{ ref: 'class-feature/f-action-surge', note: 'two uses' }], subclass: false };
      return { features: [], subclass: level === 7 };
    });
    const rows = levelFeatures(featureRows);
    expect(rows[0]).toEqual({ level: 1, features: [{ ref: 'class-feature/f-second-wind' }], earlier: [], subclass: false });
    expect(rows[6]).toEqual({
      level: 7,
      features: [],
      earlier: [{ ref: 'class-feature/f-second-wind' }, { ref: 'class-feature/f-action-surge' }, { ref: 'class-feature/f-subclass' }, { ref: 'class-feature/f-asi' }],
      subclass: true,
    });
    // Level 9 keeps Ability Score Improvement once despite levels 4 and 8; level 18 keeps Action Surge once despite notes at 2 and 17.
    expect(rows[8]!.earlier).toEqual([
      { ref: 'class-feature/f-second-wind' },
      { ref: 'class-feature/f-action-surge' },
      { ref: 'class-feature/f-subclass' },
      { ref: 'class-feature/f-asi' },
    ]);
    expect(rows[17]!.earlier).toEqual([
      { ref: 'class-feature/f-second-wind' },
      { ref: 'class-feature/f-action-surge' },
      { ref: 'class-feature/f-subclass' },
      { ref: 'class-feature/f-asi' },
    ]);
  });
  it('derives a subclass’s parent metadata and siblings (excluding self, official first then alphabetical)', async () => {
    const entries = (await withSpells()).map((e) => ({ type: e.type, id: e.id, name: e.name, stats: e.stats, author: e.author, source: e.source }));
    const draconic = entries.find((e) => e.type === 'subclass' && e.id === 'draconic-sorcery')!;
    const hbB = { ...draconic, id: 'zephyr-soul', name: 'Zephyr Soul', author: 'bardic-inspiration', source: 'Wind Folio', stats: { ...(draconic.stats as SubclassStats), tagline: 'Ride the Gale' } };
    const hbA = { ...draconic, id: 'ash-soul', name: 'Ash Soul', author: 'bardic-inspiration', source: undefined, stats: { ...(draconic.stats as SubclassStats), tagline: 'Rise from Cinders' } };
    const offA = { ...draconic, id: 'aberrant-sorcery', name: 'Aberrant Sorcery', author: 'publisher', source: 'SRD 5.2', stats: { ...(draconic.stats as SubclassStats), tagline: 'Touch the Far Realm' } };
    const otherClass = { ...draconic, id: 'evoker', name: 'Evoker', stats: { ...(draconic.stats as SubclassStats), class: { ref: 'class/wizard' }, tagline: 'Explode' } };
    const linked = deriveSubclassLinked('draconic-sorcery', draconic.stats as SubclassStats, linkedLibrary([...entries, hbB, hbA, offA, otherClass]));
    expect(linked.parent).toEqual({
      ref: 'class/sorcerer',
      name: 'Sorcerer',
      primaryAbility: { abilities: ['cha'] },
      savingThrows: ['con', 'cha'],
      hitDie: 'd6',
      subclassLevels: [3, 6, 14, 18],
      classFeatureLevels: [1, 2, 4, 5, 7, 8, 10, 12, 16, 17, 19, 20],
    });
    expect(linked.siblings).toEqual([
      { ref: 'subclass/aberrant-sorcery', id: 'aberrant-sorcery', name: 'Aberrant Sorcery', tagline: 'Touch the Far Realm', official: true, source: 'SRD 5.2' },
      { ref: 'subclass/ash-soul', id: 'ash-soul', name: 'Ash Soul', tagline: 'Rise from Cinders', official: false },
      { ref: 'subclass/zephyr-soul', id: 'zephyr-soul', name: 'Zephyr Soul', tagline: 'Ride the Gale', official: false, source: 'Wind Folio' },
    ]);

    const missingParent = deriveSubclassLinked('draconic-sorcery', { ...(draconic.stats as SubclassStats), class: { ref: 'class/missing' } }, linkedLibrary([draconic]));
    expect(missingParent.parent).toBeUndefined();
    expect(missingParent.siblings).toEqual([]);
  });

  it('computes non-overlapping 20-cell track spans bounded to column 21 across Paladin 20 and Fighter/Sorcerer 18', () => {
    const paladinTrack = subclassTrackData(
      {
        ref: 'class/paladin',
        name: 'Paladin',
        primaryAbility: { abilities: ['str', 'cha'], join: 'and' },
        savingThrows: ['wis', 'cha'],
        hitDie: 'd10',
        subclassLevels: [3, 7, 15, 20],
        classFeatureLevels: [1, 2, 4, 5, 6, 8, 9, 10, 11, 12, 14, 16, 18, 19],
      },
      [
        { id: 'class-feature-a', name: 'Oath Spells', stats: { levels: [3], text: 'x' } },
        { id: 'class-feature-b', name: 'Sacred Weapon', stats: { levels: [3], text: 'x' } },
        { id: 'class-feature-c', name: 'Aura of Devotion', stats: { levels: [7], text: 'x' } },
        { id: 'class-feature-d', name: 'Smite of Protection', stats: { levels: [15], text: 'x' } },
        { id: 'class-feature-e', name: 'Holy Nimbus', stats: { levels: [20], text: 'x' } },
      ],
      'dnd-5e-2024',
    );
    expect(paladinTrack.cells).toHaveLength(20);
    expect(paladinTrack.cells[19]).toMatchObject({ level: 20, kind: 'subclass', href: '#class-feature-e' });
    expect(paladinTrack.labels.map((l) => [l.start, l.end])).toEqual([[3, 7], [7, 15], [15, 18], [18, 21]]);
    expect(paladinTrack.labels[3]?.alignEnd).toBe(true);
    for (let i = 0; i < paladinTrack.labels.length; i++) {
      const cur = paladinTrack.labels[i]!;
      expect(cur.start).toBeGreaterThanOrEqual(1);
      expect(cur.end).toBeLessThanOrEqual(21);
      expect(cur.start).toBeLessThan(cur.end);
      if (i > 0) expect(paladinTrack.labels[i - 1]!.end).toBeLessThanOrEqual(cur.start);
    }

    const fighterTrack = subclassTrackData(
      {
        ref: 'class/fighter',
        name: 'Fighter',
        primaryAbility: { abilities: ['str', 'dex'], join: 'or' },
        savingThrows: ['str', 'con'],
        hitDie: 'd10',
        subclassLevels: [3, 7, 10, 15, 18],
        classFeatureLevels: [1, 2, 4, 5, 6, 8, 9, 11, 12, 13, 14, 16, 17, 19, 20],
      },
      [
        { id: 'class-feature-1', name: 'Improved Critical', stats: { levels: [3], text: 'x' } },
        { id: 'class-feature-2', name: 'Additional Fighting Style', stats: { levels: [7], text: 'x' } },
        { id: 'class-feature-3', name: 'Heroic Warrior', stats: { levels: [10], text: 'x' } },
        { id: 'class-feature-4', name: 'Superior Critical', stats: { levels: [15], text: 'x' } },
        { id: 'class-feature-5', name: 'Survivor', stats: { levels: [18], text: 'x' } },
      ],
      'dnd-5e-2024',
    );
    expect(fighterTrack.labels.map((l) => [l.start, l.end])).toEqual([[3, 7], [7, 10], [10, 15], [15, 18], [18, 21]]);

    const multiTrack = subclassTrackData(
      {
        ref: 'class/fighter',
        name: 'Fighter',
        primaryAbility: { abilities: ['str', 'dex'], join: 'or' },
        savingThrows: ['str', 'con'],
        hitDie: 'd10',
        subclassLevels: [3, 7, 10, 15, 18],
        classFeatureLevels: [1, 2, 4, 5, 6, 8, 9, 11, 12, 13, 14, 16, 17, 19, 20],
      },
      [
        { id: 'class-feature-multi', name: 'Combat Superiority', stats: { levels: [3, { level: 10, note: 'd10' }], text: 'x' } },
        { id: 'class-feature-7', name: 'Know Your Enemy', stats: { levels: [7], text: 'x' } },
      ],
      'dnd-5e-2024',
    );
    expect(multiTrack.cells[2]).toMatchObject({ level: 3, kind: 'subclass', href: '#class-feature-multi' });
    expect(multiTrack.cells[9]).toMatchObject({ level: 10, kind: 'subclass', href: '#class-feature-multi' });
    expect(multiTrack.labels.map((l) => [l.level, l.text])).toEqual([
      [3, 'Combat Superiority'],
      [7, 'Know Your Enemy'],
      [10, 'Combat Superiority'],
    ]);
  });
});

describe('the pages', async () => {
  const files: Record<string, unknown> = {};
  const rulesDir = join(ROOT, 'rulesets/dnd-5e-2024/rules');
  for (const file of (await readdir(rulesDir, { recursive: true })).filter((f) => f.endsWith('.json'))) files[file] = await readJson(join(rulesDir, file));
  const data = rulesData(definition, files);
  const all = loadLibrary(await withSpells(), [data]);
  const names = entryNames(all, [data]);
  const paths = refPaths([data], all);
  const render = async (id: string, mode?: 'screen' | 'print' | 'capture') => {
    const loaded = all.find(({ entry }) => entry.id === id)!;
    const html = await (await createContainer()).renderToString(EntryTemplate, { props: { ...loaded, names, paths, components: loaded.components, ...(mode && { mode }) } });
    return { loaded, html: html.replace(/ data-astro-cid-\w+/g, '') };
  };
  const { loaded: sorcerer, html } = await render('sorcerer');
  const s = sorcerer.entry.stats as ClassStats;
  const d = sorcerer.derived as unknown as DerivedClass & LinkedClass;

  it('words the Core Traits lines', () => {
    expect(classLines('Sorcerer', s, names).map((l) => `${l.label}: ${l.value}`)).toEqual([
      'Primary Ability: Charisma',
      'Hit Point Die: D6 per Sorcerer level',
      'Saving Throw Proficiencies: Constitution and Charisma',
      'Skill Proficiencies: Choose 2: Arcana, Deception, Insight, Intimidation, Persuasion, or Religion',
      'Weapon Proficiencies: Simple weapons',
      'Armor Training: None',
      'Starting Equipment: Choose A or B: (A) {ref:equipment/spear}, 2 {ref:equipment/dagger Daggers}, {ref:equipment/arcane-focus} (crystal), {ref:equipment/dungeoneers-pack}, and 28 GP; or (B) 50 GP',
    ]);
    const barbarian: ClassStats = { ...s, primaryAbility: { abilities: ['str', 'dex'], join: 'or' }, skills: { choose: 3 } };
    expect(classLines('Bard', barbarian).map((l) => l.value).slice(0, 4)).toEqual([
      'Strength or Dexterity',
      'D6 per Bard level',
      'Constitution and Charisma',
      'Choose any 3 skills (see “Playing the Game”)',
    ]);
  });

  it('builds the Features table with derived bonus, features, columns, and slots', () => {
    const table = featuresTable('Sorcerer', s, d).split('\n');
    expect(table[0]).toBe('**Sorcerer Features**');
    expect(table[2]).toBe(
      '| Level | Proficiency Bonus | Class Features | Sorcery Points | Cantrips | Prepared Spells | Level 1 Slots | Level 2 Slots | Level 3 Slots | Level 4 Slots | Level 5 Slots | Level 6 Slots | Level 7 Slots | Level 8 Slots | Level 9 Slots |',
    );
    expect(table[4]).toBe('| 1 | +2 | {ref:class-feature/sorcerer-spellcasting}, {ref:class-feature/sorcerer-innate-sorcery} | — | 4 | 2 | 2 | — | — | — | — | — | — | — | — |');
    expect(table[6]).toBe('| 3 | +2 | {ref:class-feature/sorcerer-sorcerer-subclass} | 3 | 4 | 6 | 4 | 2 | — | — | — | — | — | — | — |');
    expect(table[9]).toBe('| 6 | +3 | Subclass feature | 6 | 5 | 10 | 4 | 3 | 3 | — | — | — | — | — | — |');
    expect(table[12]).toBe('| 9 | +4 | — | 9 | 5 | 14 | 4 | 3 | 3 | 3 | 1 | — | — | — | — |');
    expect(table[13]).toBe('| 10 | +4 | {ref:class-feature/sorcerer-metamagic} | 10 | 6 | 15 | 4 | 3 | 3 | 3 | 2 | — | — | — | — |');
    expect(table[23]).toBe('| 20 | +6 | {ref:class-feature/sorcerer-arcane-apotheosis} | 20 | 6 | 22 | 4 | 3 | 3 | 3 | 3 | 2 | 2 | 1 | 1 |');
  });

  it('prints a half caster’s slots to level 5 and a pact caster’s two columns', () => {
    const rows = (progression: 'half' | 'pact') => {
      const stats: ClassStats = { ...s, columns: undefined, spellcasting: { ability: 'cha', progression, prepared: Array(20).fill(2) } };
      return featuresTable('Test', stats, { ...d, ...deriveClass(stats, tables), spellSlots: deriveClass(stats, tables).spellSlots } as DerivedClass & LinkedClass).split('\n');
    };
    expect(rows('half')[2]).toMatch(/\| Prepared Spells \| Level 1 Slots \| Level 2 Slots \| Level 3 Slots \| Level 4 Slots \| Level 5 Slots \|$/);
    expect(rows('pact')[2]).toMatch(/\| Prepared Spells \| Spell Slots \| Slot Level \|$/);
    expect(rows('pact')[23]).toMatch(/\| 2 \| 4 \| 5 \|$/);
  });

  it('builds a table per spell level, with Special as C, R, and M', () => {
    const [cantrips, level1] = spellListTables('Sorcerer', d);
    expect(cantrips!.split('\n').slice(0, 5)).toEqual(['**Cantrips (Level 0 Sorcerer Spells)**', '', '| Spell | School | Special |', '|---|---|---|', '| {ref:spell/acid-splash} | Evocation | — |']);
    expect(level1).toContain('**Level 1 Sorcerer Spells**');
    expect(level1).toContain('| {ref:spell/detect-magic} | Divination | C, R |');
  });

  it('renders the class page on screen in the redesigned order with Subclasses, Starting equipment, tabbed Spell List, Multiclassing, collapsed All features, and Option lists', () => {
    const order = [
      '<caption>Sorcerer Features</caption>',
      'id="section-subclasses"',
      '<a class="card-link" href="/dnd-5e-2024/subclass/draconic-sorcery/">Draconic Sorcery</a>',
      'id="section-starting-equipment"',
      'id="section-spell-list"',
      'role="tablist"',
      'id="section-multiclassing"',
      'id="section-all-features"',
      'id="class-feature-sorcerer-spellcasting"',
      '<h4 id="class-feature-sorcerer-ability-score-improvement" class="feature-timeline__title">Ability Score Improvement</h4>',
      '<h3 class="statblock-heading">Metamagic Options</h3>',
      'id="class-option-sorcerer-careful-spell"',
    ].map((needle) => withoutContents(html).indexOf(needle));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).toContain('<p>As a Sorcerer, you gain the following class features when you reach the specified Sorcerer levels. These features are listed in the Sorcerer Features table.</p>');
    expect(html).toContain('<p class="class-option__line">Cost: 1 Sorcery Point</p>');
    expect(html).not.toContain('page-component');
  });

  it('shows the class page on screen as collapsed sections, with its features by level and its options in its summary', () => {
    const toc = html.match(/<nav class="page-contents page-contents--box"[\s\S]*?<\/nav>/)![0];
    expect(toc).toMatch(
      /href="#section-progression">Progression<[\s\S]*href="#section-subclasses">Subclasses<[\s\S]*href="#section-starting-equipment">Starting equipment<[\s\S]*href="#section-spell-list">Sorcerer Spell List<[\s\S]*href="#section-multiclassing">Multiclassing<[\s\S]*<p class="page-contents__group"><a href="#section-all-features">All Sorcerer features<\/a><\/p><ul class="page-contents__levels"><li class="page-contents__level"><span class="level-badge level-badge--inline" aria-hidden="true">1<\/span>[\s\S]*<a href="#class-feature-sorcerer-spellcasting">Spellcasting<\/a><\/li><li><a href="#class-feature-sorcerer-innate-sorcery">Innate Sorcery<\/a>[\s\S]*<p class="page-contents__group"><a href="#section-metamagic-options">Metamagic Options<\/a><\/p><ul class="page-contents__chips"><li><a class="chip chip--neutral page-contents__chip" href="#class-option-sorcerer-careful-spell">Careful Spell</,
    );
    // One numbered line per level, not one per feature; the number is the level's mark.
    expect(toc.match(/<span class="level-badge level-badge--inline" aria-hidden="true">1<\/span>/g)).toHaveLength(1);
    expect(toc).toContain('Level 1: ');
    // The collapsed "All Sorcerer features" accordion holds open feature cards on a compact level-medal timeline.
    expect(html).toContain('<details class="accordion class-section class-all-features" id="section-all-features"><summary class="disclosure accordion__summary"><span class="chevron" aria-hidden="true"></span><h3 class="statblock-heading">All Sorcerer features</h3></summary>');
    const allFeatures = html.slice(html.indexOf('id="section-all-features"'), html.indexOf('id="section-metamagic-options"'));
    expect(allFeatures).toContain('feature-timeline feature-timeline--compact');
    expect(allFeatures).not.toContain('class="accordion class-feature"');
    expect(allFeatures).toContain('<h4 id="class-feature-sorcerer-spellcasting" class="feature-timeline__title">Spellcasting</h4>');
    // Spellcasting and Innate Sorcery share level 1: the second medal is a repeat.
    expect(allFeatures).toMatch(/level-badge--repeat[\s\S]*?class-feature-sorcerer-innate-sorcery/);
    // Every toc link lands on an id on the page.
    for (const [, id] of toc.matchAll(/href="#([^"]+)"/g)) expect(html).toContain(`id="${id}"`);
  });

  it('prints the class page with every section open, no table of contents, and no tablist', async () => {
    const printed = (await (await createContainer()).renderToString(EntryTemplate, { props: { ...sorcerer, names, paths, components: sorcerer.components, mode: 'print' } })).replace(/ data-astro-cid-\w+/g, '');
    expect(printed).not.toContain('<details');
    expect(printed).not.toContain('class="page-contents page-contents--box"');
    expect(printed).not.toContain('role="tablist"');
    expect(printed).toContain('<h3 class="statblock-heading">Core Sorcerer Traits</h3>');
    expect(printed).toContain('<section class="accordion class-feature" id="class-feature-sorcerer-spellcasting" data-type="class-feature"><h4 class="statblock-heading statblock-heading--nested">Level 1: Spellcasting</h4>');
  });

  it('links a feature in the Features table to its anchor and gives each subclass card one named link', () => {
    expect(html).toContain('href="/dnd-5e-2024/class/sorcerer/#class-feature-sorcerer-metamagic"');
    const card = html.match(/<article [^>]*data-subclass-id="draconic-sorcery"[\s\S]*?<\/article>/)![0];
    const href = 'href="/dnd-5e-2024/subclass/draconic-sorcery/"';
    expect(card).toContain(href + '>Draconic Sorcery</a>');
    expect(card.split(href)).toHaveLength(2);
  });

  it('renders the subclass page on screen as open level-medal timeline cards, with solid and repeat medals, and links it to its class', async () => {
    const { loaded, html: page } = await render('draconic-sorcery');
    expect(page).toContain('Sorcerer Subclass: Draconic Sorcery</h2>');
    expect(page).toContain('Breathe the Magic of Dragons');
    expect(page).not.toContain('<details');
    expect(page).not.toContain('class="page-contents page-contents--box"');
    expect(page).toContain('feature-timeline');
    expect(page).not.toContain('data-type="class-feature"');
    expect(page).toContain('<h3 id="class-feature-draconic-sorcery-dragon-wings" class="feature-timeline__title">Dragon Wings</h3>');
    expect(page).toContain('aria-label="Table: Draconic Spells"');
    expect(page).toContain('<caption class="visually-hidden">Draconic Spells</caption>');
    // Two level-3 features: first is solid, second gets level-badge--repeat.
    expect(page.match(/level-badge--repeat/g)).toHaveLength(1);
    const { forward } = groupPageRefs(loaded, loaded.components!, refTargets(all, [data]), ruleset.refLabels);
    expect(forward[0]).toEqual({ label: 'Subclass of', targets: [{ type: 'class', name: 'Sorcerer', path: 'dnd-5e-2024/class/sorcerer/', official: true }] });
    const back = groupPageRefs(sorcerer, sorcerer.components!, refTargets(all, [data]), ruleset.refLabels).back;
    expect(back.find((g) => g.label === 'Subclasses')?.targets.map((t) => t.name)).toEqual(['Draconic Sorcery']);
  });

  it('prints the subclass page in compact form with Level N: Name headings, anchors, and spell tables', async () => {
    const { html: printed } = await render('draconic-sorcery', 'print');
    expect(printed).not.toContain('feature-timeline');
    expect(printed).not.toContain('subclass-parent-band');
    expect(printed).not.toContain('subclass-siblings');
    expect(printed).not.toContain('subclass-track');
    expect(printed).not.toContain('data-type="class-feature"');
    expect(printed).toContain('id="class-feature-draconic-sorcery-dragon-wings"');
    expect(printed).toContain('<h3 class="statblock-heading">Level 14: Dragon Wings</h3>');
    expect(printed).toContain('<caption>Draconic Spells</caption>');
  });

  it('names a feature from the other end as "Class › Feature"', () => {
    expect(refTargets(all, [data]).get('class-feature/sorcerer-metamagic')?.name).toBe('Sorcerer › Metamagic');
  });
});

describe('real classes screen templates', async () => {
  const rulesDir = join(ROOT, 'rulesets/dnd-5e-2024/rules');
  const ruleFiles: Record<string, unknown> = {};
  for (const file of (await readdir(rulesDir, { recursive: true })).filter((f) => f.endsWith('.json'))) {
    ruleFiles[file] = await readJson(join(rulesDir, file));
  }
  const data = rulesData(definition, ruleFiles);
  const realEntries = (await Promise.all(['class', 'class-feature', 'class-option', 'subclass', 'spell', 'feat'].map((t) => dir(join(CONTENT, t))))).flat();
  const realAll = loadLibrary(realEntries, [data]);
  const realNames = entryNames(realAll, [data]);
  const realPaths = refPaths([data], realAll);
  const renderReal = async (id: string) => {
    const loaded = realAll.find(({ entry }) => entry.type === 'class' && entry.id === id)!;
    const html = await (await createContainer()).renderToString(EntryTemplate, {
      props: { ...loaded, names: realNames, paths: realPaths, components: loaded.components },
    });
    return html.replace(/ data-astro-cid-\w+/g, '');
  };

  it('renders Fighter with 3 starting equipment options (including gold-only Option C) and omits spell list', async () => {
    const fighterHtml = await renderReal('fighter');
    const equip = fighterHtml.slice(fighterHtml.indexOf('id="section-starting-equipment"'), fighterHtml.indexOf('id="section-multiclassing"'));
    expect(equip).toContain('Option A');
    expect(equip).toContain('Option B');
    expect(equip).toContain('Option C');
    expect(equip.match(/class="class-equipment__or"/g)).toHaveLength(2);
    expect(equip).toContain('equip-option--gp-only');
    expect(equip).toContain('155 GP');
    expect(equip).toContain('20 Arrows');
    expect(fighterHtml).not.toContain('id="section-spell-list"');
  });

  it('renders Bard string equipment with {ref:} tokens via renderInlineMarkdown and Wizard plain string Spellbook', async () => {
    const bardHtml = await renderReal('bard');
    const equip = bardHtml.slice(bardHtml.indexOf('id="section-starting-equipment"'), bardHtml.indexOf('id="section-spell-list"'));
    expect(equip).toContain('<span class="chip chip--neutral chip--dashed"><span><a class="ref-link" href="/dnd-5e-2024/rules/tools/#equipment-musical-instrument">Musical Instrument</a> of your choice</span></span>');

    const wizardHtml = await renderReal('wizard');
    const wizardEquip = wizardHtml.slice(wizardHtml.indexOf('id="section-starting-equipment"'), wizardHtml.indexOf('id="section-spell-list"'));
    expect(wizardEquip).toContain('<span class="chip chip--neutral chip--dashed"><span>Spellbook</span></span>');
  });

  it('renders Paladin half-caster spell tabs 1..5 with no Cantrip tab and header link to filtered spells', async () => {
    const paladinHtml = await renderReal('paladin');
    const spellSection = paladinHtml.slice(paladinHtml.indexOf('id="section-spell-list"'), paladinHtml.indexOf('id="section-multiclassing"'));
    expect(spellSection).toContain('href="/dnd-5e-2024/spell/?f.stats.classes=class/paladin"');
    const tabLabels = [...spellSection.matchAll(/<button[^>]*role="tab"[^>]*>([\s\S]*?)<\/button>/g)].map((m) =>
      m[1]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    );
    expect(tabLabels.map((l) => l.split(' ').slice(0, 2).join(' '))).toEqual(['Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5']);
    expect(spellSection).not.toContain('Cantrip');
  });

  it('renders Warlock Eldritch Invocation Options below All Warlock features preserving #class-option-<id> anchors', async () => {
    const warlockHtml = await renderReal('warlock');
    const allIdx = warlockHtml.indexOf('id="section-all-features"');
    const optionsIdx = warlockHtml.indexOf('id="section-eldritch-invocation-options"');
    expect(allIdx).toBeGreaterThan(-1);
    expect(optionsIdx).toBeGreaterThan(allIdx);
    expect(warlockHtml).toContain('id="class-option-warlock-armor-of-shadows"');
  });
});
