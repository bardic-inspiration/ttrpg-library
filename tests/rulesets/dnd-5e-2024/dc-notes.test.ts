// The two notes about a DC (docs/rulesets/dnd-5e-2024.md#consistency-checks): a creature's save DC written as
// a fixed number, and an item's text that repeats its spell's save DC. Both are for a slip, so
// neither speaks where the SRD's own text is the reason for the number.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkCreature, checkItem } from '#rulesets/dnd-5e-2024/checks.ts';
import { deriveCreature, saveDc } from '#rulesets/dnd-5e-2024/derive.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { CreatureStats, ItemStats } from '#rulesets/dnd-5e-2024/types.ts';
import { cinderHound, wandOfFrostLances } from '#tests/support/helpers.ts';

const CONTENT = join(import.meta.dirname, '../../../content/dnd-5e-2024');
const srd = async (type: string) =>
  (await Promise.all((await readdir(join(CONTENT, type))).sort().map(async (f) => JSON.parse(await readFile(join(CONTENT, type, f), 'utf8')))))
    .filter((e) => e.author === 'publisher') as { id: string; stats: any }[];

const fixedDc = (stats: CreatureStats) => checkCreature(stats, tables).filter((i) => /is an authored DC/.test(i.message));
const repeatedDc = (stats: ItemStats) => checkItem(stats).filter((i) => /restates .*saveDc/.test(i.message));

describe("the note about a creature's fixed save DC", () => {
  /** The Cinder Hound with one trait's text, and the save DC its Constitution gives. */
  const hound = async (text: (dc: number) => string) => {
    const stats = (await cinderHound()).stats as CreatureStats;
    const derived = deriveCreature(stats, tables);
    stats.traits![0]!.text = text(saveDc(derived.pb, derived.abilityMods.con, 0));
    return stats;
  };

  it('stays off every creature of the SRD, whose fixed DCs are escapes, ability checks and saves no ability sets', async () => {
    const creatures = await srd('creature');
    expect(creatures.length).toBeGreaterThanOrEqual(329);
    for (const one of creatures) expect(fixedDc(one.stats), one.id).toEqual([]);
  });

  it('speaks of a fixed save DC that one of the creature\'s abilities gives', async () => {
    const stats = await hound((dc) => `The target must succeed on a {dc=${dc}} Dexterity saving throw or catch fire.`);
    expect(fixedDc(stats)).toEqual([
      { level: 'warning', path: 'stats.traits[0].text', message: expect.stringMatching(/^token \{dc=\d+\} is an authored DC; confirm it isn't derived/) },
    ]);
  });

  it('stays off a save DC no ability gives, an escape DC and an ability check', async () => {
    expect(fixedDc(await hound((dc) => `The hound must succeed on a {dc=${dc + 7}} Constitution saving throw or spit the target out.`))).toEqual([]);
    expect(fixedDc(await hound((dc) => `The target has the Grappled condition (escape {dc=${dc}}).`))).toEqual([]);
    expect(fixedDc(await hound((dc) => `A creature can pull free with a {dc=${dc}} Strength (Athletics) check.`))).toEqual([]);
    expect(fixedDc(await hound(() => 'It makes a Constitution saving throw ({dc=5} plus the damage taken).'))).toEqual([]);
  });
});

describe("the note about an item's text that repeats its spell's save DC", () => {
  const wand = async (effect: string) => {
    const stats = (await wandOfFrostLances()).stats as ItemStats;
    stats.spells = [{ spell: 'Ice Storm', chargeCost: 3, saveDc: 15 }];
    stats.effect = effect;
    return stats;
  };

  it("stays off a save the item's own effect calls for, as on two items of the SRD", async () => {
    const items = new Map((await srd('item')).map((e) => [e.id, e.stats as ItemStats]));
    for (const id of ['ring-of-elemental-command', 'wand-of-wonder']) expect(repeatedDc(items.get(id)!), id).toEqual([]);
    expect(repeatedDc(await wand('Cast *Ice Storm*. Each creature in the area then makes a DC 15 Constitution saving throw or falls.'))).toEqual([]);
  });

  it("speaks where the text gives the spell's save DC", async () => {
    expect(repeatedDc(await wand('Cast *Ice Storm* (save DC 15) from it.'))).toEqual([
      { level: 'warning', path: 'stats.effect', message: '"DC 15" restates stats.spells[0].saveDc; the template renders it' },
    ]);
    expect(repeatedDc(await wand('A creature makes a DC 15 Strength saving throw or falls. Cast *Ice Storm* (save DC 15) from it.'))).toHaveLength(1);
  });
});
