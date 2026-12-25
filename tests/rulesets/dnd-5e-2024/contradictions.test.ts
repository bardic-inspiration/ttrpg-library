// The warnings for an entry that contradicts itself (docs/rulesets/dnd-5e-2024.md#consistency-checks): each one
// fails on a broken entry, passes on a sound one, and stays rare on the SRD.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { areasIn, plainText } from '#rulesets/dnd-5e-2024/checks.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import definition from '#rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };
import { problemText } from '#site/components/create/problem-text.ts';
import { rulesData } from '#site/lib/rules/data.ts';

const ROOT = join(import.meta.dirname, '../../..');
const RULES = join(ROOT, 'rulesets/dnd-5e-2024/rules');
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const data = rulesData(definition, Object.fromEntries((readdirSync(RULES, { recursive: true }) as string[]).filter((f) => f.endsWith('.json')).map((f) => [f.replaceAll('\\', '/'), readJson(join(RULES, f))])));

const warnings = (type: string, stats: unknown): string[] =>
  ruleset.check(type, stats, data, { official: false }).filter((i) => i.level === 'warning').map((i) => `${i.path}: ${i.message}`);

const abilities = { str: 10, dex: 16, con: 10, int: 10, wis: 10, cha: 10 };
const creature = (more: object) => ({ size: ['medium'], abilities, ac: { value: 13 }, speed: { walk: 30 }, cr: 1, ...more });
const attack = (name: string, more: object = {}) => ({ name, kind: 'melee-attack', ability: 'str', ...more });
const multiattack = { name: 'Multiattack', kind: 'other', text: 'The troll makes three Bite attacks.' };
const spell = (more: object) => ({ level: 1, duration: { kind: 'instantaneous' }, range: { kind: 'distance', feet: 60 }, components: { v: true }, castingTime: { unit: 'action' }, effect: 'A creature takes damage.', ...more });
const item = (more: object) => ({ category: 'wondrous', rarity: 'rare', attunement: { required: false }, effect: 'You gain a thing.', ...more });
const weapon = (properties: string[], mastery = 'sap', group = 'martial-melee-weapons') => ({
  group,
  cost: { amount: 1, unit: 'gp' },
  weapon: {
    damage: { dice: '1d8', type: 'slashing' },
    mastery: { ref: `mastery-property/${mastery}` },
    properties: properties.map((p) => ({ ref: `weapon-property/${p}` })),
    ...((properties.includes('ammunition') || properties.includes('thrown')) && { range: { normal: 20, long: 60 } }),
    ...(properties.includes('ammunition') && { ammunition: 'Arrows' }),
    ...(properties.includes('versatile') && { versatile: '1d10' }),
  },
});
const cls = (more: object) => ({ savingThrows: ['str', 'con'], skills: { choose: 2, from: ['athletics', 'arcana'] }, subclassLevels: [3], ...more });
const counts = (from: number) => Array.from({ length: 20 }, (_, i) => from + i);
const casting = (prepared: number[], cantrips?: number[]) => cls({ spellcasting: { ability: 'int', progression: 'full', prepared, ...(cantrips && { cantrips }) } });

interface Case {
  type: string;
  /** What the warning says, which no other warning does. */
  says: RegExp;
  broken: object;
  sound: object;
}
const CASES: Record<string, Case> = {
  'AC under 10 + DEX': { type: 'creature', says: /10 \+ DEX/, broken: creature({ ac: { value: 12 } }), sound: creature({}) },
  'Multiattack names a missing attack': { type: 'creature', says: /creature has no /, broken: creature({ actions: [multiattack, attack('Claw')] }), sound: creature({ actions: [multiattack, attack('Bite')] }) },
  'a damage type in two defense lists': { type: 'creature', says: /is in /, broken: creature({ resistances: ['cold'], immunities: { damage: ['cold'] } }), sound: creature({ resistances: ['fire'], immunities: { damage: ['cold'] } }) },
  'lair uses without a lair': { type: 'creature', says: /no lair/, broken: creature({ actions: [attack('Bite', { uses: '2/Day, or 3/Day in Lair' })] }), sound: creature({ lair: true, actions: [attack('Bite', { uses: '2/Day, or 3/Day in Lair' })] }) },
  'a long range not over the normal one': { type: 'creature', says: /long range/, broken: creature({ actions: [attack('Bow', { range: { normal: 80, long: 80 } })] }), sound: creature({ actions: [attack('Bow', { range: { normal: 80, long: 320 } })] }) },
  '“above N” isn’t the spell’s level': { type: 'spell', says: /slots above/, broken: spell({ level: 3, higherLevels: 'The damage increases for each spell slot level above 1.' }), sound: spell({ level: 3, higherLevels: 'The damage increases for each spell slot level above 3.' }) },
  'the text’s area isn’t the Range line’s': { type: 'spell', says: /Range line/, broken: spell({ range: { kind: 'self', area: { shape: 'cone', size: 30 } }, effect: 'Each creature in a 15-foot Cone burns.' }), sound: spell({ range: { kind: 'self', area: { shape: 'cone', size: 15 } }, effect: 'Each creature in a 15-foot Cone burns.' }) },
  'Instantaneous, but for the duration': { type: 'spell', says: /Instantaneous/, broken: spell({ effect: 'The fog lasts for the duration.' }), sound: spell({ duration: { kind: 'timed', amount: 1, unit: 'minute' }, effect: 'The fog lasts for the duration.' }) },
  'within range of Self or Touch': { type: 'spell', says: /within range/, broken: spell({ range: { kind: 'touch' }, effect: 'Choose a creature within range.' }), sound: spell({ effect: 'Choose a creature within range.' }) },
  'a casting costs more charges than the item holds': { type: 'item', says: /casting spends/, broken: item({ charges: { max: 3 }, spells: [{ spell: 'Fireball', chargeCost: 4 }] }), sound: item({ charges: { max: 4 }, spells: [{ spell: 'Fireball', chargeCost: 4 }] }) },
  'the text counts other charges': { type: 'item', says: /the text says \d+ charges/, broken: item({ charges: { max: 7 }, effect: 'This wand has 3 charges.' }), sound: item({ charges: { max: 3 }, effect: 'This wand has 3 charges.' }) },
  'armor made from no armor': { type: 'item', says: /isn't armor/, broken: item({ category: 'armor', baseItem: { oneOf: [{ ref: 'equipment/longsword' }] } }), sound: item({ category: 'armor', baseItem: { any: [{ ref: 'equipment/medium-armor' }] } }) },
  'a weapon made from no weapon': { type: 'item', says: /isn't a weapon/, broken: item({ category: 'weapon', baseItem: { oneOf: [{ ref: 'equipment/chain-mail' }] } }), sound: item({ category: 'weapon', baseItem: { oneOf: [{ ref: 'equipment/longsword' }, { ref: 'equipment/ammunition' }] } }) },
  'Cursed, with no curse in the text': { type: 'item', says: /curse/, broken: item({ cursed: true, effect: 'A Remove Curse spell does nothing here.' }), sound: item({ cursed: true, effect: 'This sword is cursed.' }) },
  'Versatile and Two-Handed': { type: 'equipment', says: /Two-Handed/, broken: weapon(['versatile', 'two-handed']), sound: weapon(['versatile']) },
  'Light and Heavy': { type: 'equipment', says: /both Light and Heavy/, broken: weapon(['light', 'heavy']), sound: weapon(['light']) },
  'Loading without Ammunition': { type: 'equipment', says: /Loading/, broken: weapon(['loading']), sound: weapon(['loading', 'ammunition'], 'sap', 'martial-ranged-weapons') },
  'Nick without Light': { type: 'equipment', says: /Nick/, broken: weapon([], 'nick'), sound: weapon(['light'], 'nick') },
  'a Ranged weapon with no Ammunition or Thrown': { type: 'equipment', says: /Ranged weapon/, broken: weapon([], 'sap', 'martial-ranged-weapons'), sound: weapon(['thrown'], 'sap', 'martial-ranged-weapons') },
  'two saves of one kind': { type: 'class', says: /saves with/, broken: cls({ savingThrows: ['dex', 'con'] }), sound: cls({ savingThrows: ['dex', 'int'] }) },
  'prepared spells fall': { type: 'class', says: /fewer prepared spells/, broken: casting([...counts(4).slice(0, 10), 2, ...counts(14).slice(0, 9)]), sound: casting(counts(4)) },
  'cantrips fall': { type: 'class', says: /fewer cantrips/, broken: casting(counts(4), [3, 2, ...Array(18).fill(4)]), sound: casting(counts(4), [2, 3, ...Array(18).fill(4)]) },
  'more skills chosen than listed': { type: 'class', says: /are listed/, broken: cls({ skills: { choose: 3, from: ['athletics', 'arcana'] } }), sound: cls({}) },
};

describe('a contradicting entry', () => {
  it.each(Object.entries(CASES))('warns of %s, and not on a sound entry', (_, { type, says, broken, sound }) => {
    expect(warnings(type, broken).filter((w) => says.test(w))).toHaveLength(1);
    expect(warnings(type, sound).filter((w) => says.test(w))).toEqual([]);
  });
});

describe('a warning on the create page', () => {
  it.each(Object.entries(CASES))('leads with a field’s name, not a path, for %s', (_, { type, says, broken }) => {
    const [warning] = warnings(type, broken).filter((w) => says.test(w));
    const [lead] = problemText(warning!, { stats: broken }).split(': ');
    expect(lead).not.toMatch(/ (value|damage|kind|max|one of|any|choose|size|long|charge cost)\b|stats\./);
  });
});

/** The SRD's entries of a type: its content, or for equipment its rules primitives. */
function srd(type: string): unknown[] {
  if (type === 'equipment') return data.primitives.filter((p) => p.type === type).map((p) => p.stats);
  const dir = join(ROOT, 'content/dnd-5e-2024', type);
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(join(dir, f))).filter((e) => e.author === 'publisher').map((e) => e.stats);
}

describe('the SRD', () => {
  it('is warned by each on at most 1% of its type', () => {
    const over = Object.entries(CASES).flatMap(([name, { type, says }]) => {
      const entries = srd(type);
      expect(entries.length).toBeGreaterThan(0);
      const warned = entries.filter((stats) => warnings(type, stats).some((w) => says.test(w))).length;
      return warned > entries.length / 100 ? [`${name}: ${warned} of ${entries.length}`] : [];
    });
    expect(over).toEqual([]);
  });
});

describe('a link with its own words', () => {
  it('is read as those words', () => {
    expect(areasIn('a 20-foot-radius {ref:glossary/sphere Sphere}')).toEqual([{ size: 20, shape: 'sphere' }]);
    expect(areasIn('a 15-foot {ref:glossary/cone-area-of-effect Cone}')).toEqual([{ size: 15, shape: 'cone' }]);
    expect(plainText('a {ref:item/armor-of-vulnerability curse of weakness}')).toBe('a curse of weakness');
  });
});
