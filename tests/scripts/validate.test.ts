import { balanceProblems } from '../../scripts/validate/balance.ts';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateLibrary } from '#scripts/validate/index.ts';
import { loadRegistry } from '#scripts/validate/schema.ts';
import { editDistance, normalizeName } from '#lib/check/names.ts';
import { listEntryFiles } from '#scripts/validate/walk.ts';
import { FIXTURES, cinderHound, frostLance, tempLibrary, wandOfFrostLances } from '#tests/support/helpers.ts';
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { castingTimeLine } from '#site/rulesets/dnd-5e-2024/lib/spell.ts';
import { isOfficial } from '#rulesets/module.ts';
import dndDefinition from '#rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };

const library = join(FIXTURES, 'library');
const temps: string[] = [];
afterEach(async () => {
  await Promise.all(temps.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});
const temp = async (...args: Parameters<typeof tempLibrary>) => {
  const lib = await tempLibrary(...args);
  temps.push(lib.repo);
  return lib;
};

describe('listEntryFiles', () => {
  it('lists entry files relative to the root', async () => {
    expect(await listEntryFiles(join(library, 'valid'))).toEqual([
      'dnd-5e-2024/class-feature/sorcerer-spellcasting.json',
      'dnd-5e-2024/class-feature/wizard-spellcasting.json',
      'dnd-5e-2024/class/sorcerer.json',
      'dnd-5e-2024/class/wizard.json',
      'dnd-5e-2024/creature/cinder-hound.json',
      'dnd-5e-2024/item/wand-of-frost-lances.json',
      'dnd-5e-2024/spell/frost-lance.json',
    ]);
  });

  it('treats a missing root as an empty library', async () => {
    expect(await listEntryFiles(join(library, 'does-not-exist'))).toEqual([]);
  });
});

describe('validateLibrary', () => {
  it('passes on an empty library', async () => {
    const empty = await mkdtemp(join(tmpdir(), 'ttrpg-empty-'));
    temps.push(empty);
    const result = await validateLibrary(empty);
    expect({ ...result, rules: undefined }).toEqual({ files: [], errors: [], warnings: [], entries: [], components: [], rules: undefined });
    // The ruleset's rules data is validated whether or not any entry uses it (docs/rulesets.md#rules-data).
    expect(result.rules.map((r) => r.ruleset)).toEqual(['dnd-5e-2024']);
  });

  it('checks a type\'s textDirectives.lists against its schema\'s part types', async () => {
    const empty = await mkdtemp(join(tmpdir(), 'ttrpg-empty-'));
    temps.push(empty);
    const registry = structuredClone(await loadRegistry()) as Record<string, { types: Record<string, Record<string, unknown>> }>;
    registry['dnd-5e-2024']!.types.encounter!.textDirectives = { allow: ['timeline'], lists: ['dm-guid'] };
    registry['dnd-5e-2024']!.types.creature!.textDirectives = { allow: ['timeline'], lists: ['dm-guide'] };
    const { errors } = await validateLibrary(empty, { registry: registry as never });
    expect(errors.map((e) => e.message)).toEqual(
      expect.arrayContaining([
        'dnd-5e-2024.types.encounter.textDirectives.lists: "dm-guid" isn\'t a part type of encounter',
        'dnd-5e-2024.types.creature.textDirectives.lists: creature has no part types to take a list default',
      ]),
    );
  });

  it('passes the example entries with no warnings, and returns their derived values', async () => {
    const result = await validateLibrary(join(library, 'valid'));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    const derived = Object.fromEntries(result.entries.map((e) => [e.entry.id, e.derived]));
    expect(derived['cinder-hound']).toMatchObject({ xp: 450, hp: { average: 32 } });
    // Spells and magic items derive nothing without an embedded stat block (docs/rulesets.md#the-ruleset-module).
    expect(derived['frost-lance']).toEqual({});
    expect(derived['wand-of-frost-lances']).toEqual({});
  });

  it('reports a file that is not valid JSON', async () => {
    const result = await validateLibrary(join(library, 'broken'));
    expect(result.errors).toHaveLength(1);
    // From the content root's parent, as every issue names its file.
    expect(result.errors[0]?.file).toBe('broken/dnd-5e-2024/creature/sample.json');
    expect(result.errors[0]?.message).toMatch(/^invalid JSON/);
  });

  it('names each file by its path from the repo root, the content root\'s parent', async () => {
    const { content } = await temp([await cinderHound()]);
    await writeFile(join(content, 'dnd-5e-2024/creature/cinder-hound.json'), '{');
    const result = await validateLibrary(content);
    expect(result.errors.map((e) => e.file)).toEqual(['content/dnd-5e-2024/creature/cinder-hound.json']);
    // An entry's own file stays under the content root, where the build copies it from.
    expect(result.files).toEqual(['dnd-5e-2024/creature/cinder-hound.json']);
  });

  it('takes spells at any daily count, and rejects a count that isn’t a positive whole number', async () => {
    const errorsFor = async (count: string) => {
      const hound = await cinderHound();
      hound.stats.spellcasting = { ability: 'cha', perDay: { [count]: ['Light'] } };
      const { content } = await temp([hound]);
      return (await validateLibrary(content)).errors;
    };
    expect(await errorsFor('5')).toEqual([]);
    for (const count of ['0', '1.5', 'x']) expect(await errorsFor(count), count).not.toEqual([]);
  });

  it('rejects a creature spell written as text when the library has that spell, but not one it lacks', async () => {
    const hound = await cinderHound();
    hound.stats.spellcasting = { ability: 'cha', atWill: ['Frost Lance', 'Light'], perDay: { '1': ['Frost Lance'] } };
    const { content } = await temp([hound, await frostLance()]);
    expect((await validateLibrary(content)).errors.map((e) => `${e.file}: ${e.message}`)).toEqual([
      'content/dnd-5e-2024/creature/cinder-hound.json: stats.spellcasting.atWill[0]: "Frost Lance" is spell/frost-lance in the library; write it as a ref',
      'content/dnd-5e-2024/creature/cinder-hound.json: stats.spellcasting.perDay.1[0]: "Frost Lance" is spell/frost-lance in the library; write it as a ref',
    ]);
  });
});

/**
 * One fixture per error in tests/fixtures/invalid/: an example entry with one
 * thing broken (the cinder hound, or Frost Lance for `spell-*`, the wand
 * for `item-*`, the Mired condition (tests/fixtures/condition/) for `condition-*`, and the
 * Tidewater Net (tests/fixtures/equipment/) for `equipment-*`). It replaces that example in a copy of the valid
 * library, so refs to the other examples resolve. Each must fail with a
 * message matching its pattern.
 */
const INVALID: Record<string, RegExp> = {
  'equipment-no-cost': /^stats\.cost: missing: equipment without variants has a cost$/,
  'equipment-wrong-block': /^stats\.armor: an armor block is only for equipment in armor$/,
  'equipment-variants-with-cost': /^stats\.cost: equipment with variants has no cost of its own/,
  'equipment-group-not-leaf': /^stats\.group: "weapons" has groups in it; name a group with none$/,
  'equipment-weapon-range-without-property': /^stats\.weapon\.range: a range is only for a weapon with the Ammunition or Thrown property$/,
  'equipment-official': /^author: an extension is homebrew/,
  'condition-no-effects': /^stats\.effects: must NOT have fewer than 1 items/,
  'condition-effect-name-period': /^stats\.effects\[0\]\.name: must match pattern/,
  'condition-official': /^author: an extension is homebrew/,
  'condition-unknown-key': /^stats\.duration: unknown key$/,
  'condition-name-of-primitive': /^id "prone" is already used by rulesets\/dnd-5e-2024\/rules\/condition\/prone\.json$/,
  'unknown-top-level-key': /^hp: unknown key$/,
  'missing-meta': /missing required key "meta"/,
  'bad-id': /^id: must match pattern/,
  'short-summary': /^summary: must NOT have fewer than 10 characters/,
  'bad-date': /^meta\.createdAt: must match format "date"/,
  'bad-source-kind': /^meta\.source\.kind: must be one of "routine", "revise", "manual", "import", "user"/,
  'tags-key': /^tags: unknown key$/,
  'unknown-ruleset': /unknown ruleset "pathfinder-2e"/,
  'unknown-type': /unknown type "vehicle"/,
  'unknown-stats-key': /^stats\.xp: unknown key$/,
  'derived-value-stored': /^stats\.hp: unknown key$/,
  'empty-actions': /^stats\.actions: must NOT have fewer than 1 items/,
  'empty-size': /^stats\.size: must NOT have fewer than 1 items/,
  'unknown-creature-type': /^stats\.creatureType: must be one of/,
  'bad-cr': /^stats\.cr: must be one of/,
  'ability-out-of-range': /^stats\.abilities\.str: must be <= 30/,
  'unknown-skill': /^stats\.skills: property name must be valid/,
  'zero-adjust': /^stats\.actions\[0\]\.adjust: must NOT be valid/,
  'bad-dice': /^stats\.actions\[0\]\.damage\[0\]\.dice: must match pattern/,
  'dice-with-modifier': /^stats\.actions\[0\]\.damage\[0\]\.dice: must match pattern/,
  'unknown-damage-type': /^stats\.actions\[0\]\.damage\[1\]\.type: must be one of/,
  'melee-without-reach': /^stats\.actions\[0\]: missing required key "reach"/,
  'melee-with-text': /^stats\.actions\[0\]\.text: not allowed here/,
  'save-without-save': /^stats\.actions\[1\]: missing required key "save"/,
  'save-with-onhit': /^stats\.actions\[1\]\.onHit: not allowed here/,
  'other-with-damage': /^stats\.traits\[0\]\.damage: not allowed here/,
  'other-without-text': /^stats\.traits\[0\]: missing required key "text"/,
  'attack-note-on-save': /^stats\.actions\[1\]\.attackNote: not allowed here/,
  'attack-note-on-other': /^stats\.traits\[0\]\.attackNote: not allowed here/,
  'condition-on-primary-damage': /^stats\.actions\[0\]\.damage\[0\]\.condition: a condition is allowed only on a rider \(damage after the first\)/,
  'bad-authored-dc': /^stats\.traits\[0\]\.text: bad token \{dc=twelve\}: authored DC "twelve" is not a positive integer/,
  'bad-recharge': /^stats\.actions\[1\]\.recharge: must be one of/,
  'speed-not-multiple-of-5': /^stats\.speed\.walk: speed 42 ft\. is not a multiple of 5/,
  'unknown-token': /^stats\.traits\[0\]\.text: bad token \{fire\}: unknown token/,
  'token-unknown-ability': /^stats\.traits\[0\]\.text: bad token \{mod:luck\}: unknown ability "luck"/,
  'token-bad-dice': /^stats\.traits\[0\]\.text: bad token \{dmg:1d7:fire\}: dice "1d7"/,
  'token-unknown-damage-type': /^stats\.traits\[0\]\.text: bad token \{dmg:1d4:ice\}: unknown damage type "ice"/,
  'token-bad-adjust': /^stats\.traits\[0\]\.text: bad token \{dc:con:x\}: adjust "x"/,
  'unmatched-brace': /^stats\.traits\[0\]\.text: bad token \{: unmatched brace/,
  'literal-dc': /^stats\.traits\[0\]\.text: "DC 12" writes a derived number; use the token \{dc:<ability>\}/,
  'literal-to-hit': /^stats\.actions\[0\]\.onHit: "\+4 to hit" writes a derived number; use the token \{atk:<ability>\}/,
  'literal-damage': /^stats\.actions\[1\]\.onFailure: "2 \(1d4\)" writes a derived number; use the token \{dmg:<dice>\}/,
  'literal-damage-with-modifier': /^stats\.actions\[1\]\.onSuccess: "5 \(1d6 \+ 2\)" writes a derived number/,
  'literal-in-legendary-intro': /^stats\.legendaryActions\.intro: "DC 15" writes a derived number/,
  'literal-in-spellcasting-note': /^stats\.spellcasting\.note: "DC 11" writes a derived number/,
  'spell-bad-level': /^stats\.level: must be <= 9/,
  'spell-unknown-school': /^stats\.school: must be one of/,
  'spell-no-classes': /^stats\.classes: must NOT have fewer than 1 items/,
  'spell-unknown-class': /^stats\.classes\[0\]: ref "class\/artificer" does not resolve/,
  'spell-bad-area-shape': /^stats\.range\.area\.shape: must be one of/,
  'spell-missing-effect': /^stats: missing required key "effect"/,
  'spell-concentration-not-timed': /^stats\.duration\.concentration: concentration needs a timed duration, not "instantaneous"/,
  'spell-timed-without-amount': /^stats\.duration: a timed duration needs an amount/,
  'spell-timed-without-unit': /^stats\.duration: a timed duration needs a unit/,
  'spell-distance-without-feet': /^stats\.range: a distance range needs feet or miles, not both/,
  'spell-consumed-without-cost': /^stats\.components\.m: a consumed material component needs a costGp/,
  'spell-cantrip-higher-levels': /^stats\.higherLevels: higherLevels is for leveled spells/,
  'spell-leveled-cantrip-upgrade': /^stats\.cantripUpgrade: cantripUpgrade is for cantrips/,
  'spell-reaction-without-trigger': /^stats\.castingTime: a reaction casting time needs a trigger/,
  'spell-trigger-without-reaction': /^stats\.castingTime\.trigger: a trigger is allowed only on a reaction or bonus action/,
  'item-unknown-category': /^stats\.category: must be one of/,
  'item-unknown-rarity': /^stats\.rarity: must be one of/,
  'item-missing-attunement': /^stats: missing required key "attunement"/,
  'item-zero-charge-cost': /^stats\.spells\[0\]\.chargeCost: must be >= 1/,
  'item-weapon-without-base': /^stats\.baseItem: a weapon needs a baseItem/,
  'item-rarity-variants-without-varies': /^stats\.rarityVariants: rarityVariants are allowed only when rarity is "varies"/,
  'item-requirement-without-attunement': /^stats\.attunement\.requirement: a requirement is allowed only when attunement\.required is true/,
  'item-max-charge-cost-not-above': /^stats\.spells\[0\]\.maxChargeCost: maxChargeCost must be above chargeCost \(3\)/,
  'item-max-charge-cost-without-charge-cost': /^stats\.spells\[0\]\.maxChargeCost: a maxChargeCost needs a chargeCost/,
  'item-charge-cost-without-charges': /^stats\.spells\[0\]\.chargeCost: a chargeCost is allowed only when the item has charges/,
  'item-ref-missing-target': /^stats\.spells\[0\]\.spell: ref "spell\/frost-lances-of-doom" does not resolve: no spell has id "frost-lances-of-doom"$/,
  'item-ref-type-mismatch': /^stats\.spells\[0\]\.spell: ref "creature\/frost-lance" does not resolve: no creature has id "frost-lance"; "frost-lance" is a spell$/,
  'blocklist-in-name': /^name: "Beholder" is on the blocklist \(config\/blocklist\.json\); use an SRD or original name$/,
  'placeholder-in-summary': /^summary: "TODO" is placeholder text/,
  'placeholder-in-stats-text': /^stats\.traits\[0\]\.text: "TBD" is placeholder text/,
  'blocklist-in-summary': /^summary: "mind flayer" is on the blocklist/,
  'blocklist-in-description': /^description: "Faerûn" is on the blocklist/,
  'blocklist-in-descriptors': /^stats\.descriptors\[0\]: "Githyanki" is on the blocklist/,
  'blocklist-in-stats-text': /^stats\.traits\[0\]\.text: "beholders" is on the blocklist/,
  'item-blocklist-in-spell': /^stats\.spells\[0\]\.spell: "Bigby's" is on the blocklist/,
  'spell-blocklist-in-effect': /^stats\.effect: "Tasha's" is on the blocklist/,
  'markdown-heading': /^description: a heading is not allowed; text fields use only paragraphs, \*\*bold\*\*, \*italic\*, lists, line breaks, and pipe tables$/,
  'markdown-image': /^description: an image is not allowed/,
  'markdown-link': /^stats\.traits\[0\]\.text: a link is not allowed/,
  'markdown-html': /^stats\.actions\[1\]\.onSuccess: HTML is not allowed/,
  'spell-malformed-table': /^stats\.higherLevels: table row 1 has 1 cell; its header has 2$/,
  'spell-markdown-trigger': /^stats\.castingTime\.trigger: a link is not allowed/,
  'item-markdown-autolink': /^stats\.effect: a link is not allowed/,
};

/** Where each invalid fixture is placed: its base example's path, so only the broken thing fails. */
const fixturePath = (name: string) =>
  name.startsWith('spell-')
    ? 'dnd-5e-2024/spell/frost-lance.json'
    : name.startsWith('item-')
      ? 'dnd-5e-2024/item/wand-of-frost-lances.json'
      : name.startsWith('equipment-')
        ? 'dnd-5e-2024/equipment/tidewater-net.json'
        : name.startsWith('condition-')
          ? `dnd-5e-2024/condition/${name === 'condition-name-of-primitive' ? 'prone' : 'mired'}.json`
          : 'dnd-5e-2024/creature/cinder-hound.json';

/** Fixtures that are a broken copy of a ruleset's balance.json, not an entry. */
const INVALID_BALANCE: Record<string, RegExp> = {
  'balance-missing-column': /^creature\[2\]: missing required key "saveDc"$/,
};

describe('invalid fixtures', () => {
  it('has a pattern for every fixture file', async () => {
    const files = (await readdir(join(FIXTURES, 'invalid'))).map((f) => f.replace(/\.json$/, ''));
    expect(files.sort()).toEqual([...Object.keys(INVALID), ...Object.keys(INVALID_BALANCE)].sort());
  });

  it.each(Object.entries(INVALID_BALANCE))('%s fails', async (name, pattern) => {
    const data = JSON.parse(await readFile(join(FIXTURES, 'invalid', `${name}.json`), 'utf8'));
    expect(await balanceProblems(data)).toContainEqual(expect.stringMatching(pattern));
  });

  it.each(Object.entries(INVALID))('%s fails', async (name, pattern) => {
    const entry = JSON.parse(await readFile(join(FIXTURES, 'invalid', `${name}.json`), 'utf8'));
    const others = (await Promise.all([cinderHound(), frostLance(), wandOfFrostLances()])).filter(
      (e) => `${e.ruleset}/${e.type}/${e.id}.json` !== fixturePath(name),
    );
    const { content } = await temp([...others, { path: fixturePath(name), entry }]);
    const { errors } = await validateLibrary(content);
    expect(errors.map((e) => e.message)).toContainEqual(expect.stringMatching(pattern));
  });
});

/**
 * Omission is the only way to say an optional field doesn't apply
 * (docs/content-model.md#situational-fields): each case sets one optional field
 * to a "none" value on an example, which the schema must reject.
 */
type Example = 'creature' | 'spell' | 'item';
const NONE_VALUES: [Example, string, unknown, RegExp][] = [
  ['creature', 'descriptors', [], /^stats\.descriptors: must NOT have fewer than 1 items/],
  ['creature', 'initiative', {}, /^stats\.initiative: must NOT have fewer than 1 properties/],
  ['creature', 'speed.fly', 0, /^stats\.speed\.fly: must be >= 5/],
  ['creature', 'speed.swim', 0, /^stats\.speed\.swim: must be >= 5/],
  ['creature', 'speed.climb', 0, /^stats\.speed\.climb: must be >= 5/],
  ['creature', 'speed.burrow', 0, /^stats\.speed\.burrow: must be >= 5/],
  ['creature', 'speed.note', '', /^stats\.speed\.note: must NOT have fewer than 1 characters/],
  ['creature', 'speed.hover', false, /^stats\.speed\.hover: must be equal to constant/],
  ['creature', 'saveProficiencies', [], /^stats\.saveProficiencies: must NOT have fewer than 1 items/],
  ['creature', 'skills', {}, /^stats\.skills: must NOT have fewer than 1 properties/],
  ['creature', 'vulnerabilities', [], /^stats\.vulnerabilities: must NOT have fewer than 1 items/],
  ['creature', 'resistances', [], /^stats\.resistances: must NOT have fewer than 1 items/],
  ['creature', 'immunities', {}, /^stats\.immunities: must NOT have fewer than 1 properties/],
  ['creature', 'immunities.damage', [], /^stats\.immunities\.damage: must NOT have fewer than 1 items/],
  ['creature', 'immunities.conditions', [], /^stats\.immunities\.conditions: must NOT have fewer than 1 items/],
  ['creature', 'gear', [], /^stats\.gear: must NOT have fewer than 1 items/],
  ['creature', 'gear', [{ ref: 'equipment/javelin', count: 1 }], /^stats\.gear\[0\]\.count: must be >= 2/],
  ['creature', 'senses', {}, /^stats\.senses: must NOT have fewer than 1 properties/],
  ['creature', 'senses.note', '', /^stats\.senses\.note: must NOT have fewer than 1 characters/],
  ['creature', 'senses.darkvision', 0, /^stats\.senses\.darkvision: must be >= 1/],
  ['creature', 'languages.telepathy', 0, /^stats\.languages\.telepathy: must be >= 1/],
  ['creature', 'languages.note', '', /^stats\.languages\.note: must NOT have fewer than 1 characters/],
  ['creature', 'languages.understood', [], /^stats\.languages\.understood: must NOT have fewer than 1 items/],
  ['creature', 'ac.note', '', /^stats\.ac\.note: must NOT have fewer than 1 characters/],
  ['creature', 'lair', false, /^stats\.lair: must be equal to constant/],
  ['creature', 'traits', [], /^stats\.traits: must NOT have fewer than 1 items/],
  ['creature', 'bonusActions', [], /^stats\.bonusActions: must NOT have fewer than 1 items/],
  ['creature', 'reactions', [], /^stats\.reactions: must NOT have fewer than 1 items/],
  ['creature', 'actions.0.attackNote', '', /^stats\.actions\[0\]\.attackNote: must NOT have fewer than 1 characters/],
  ['creature', 'actions.0.damage.1.condition', '', /^stats\.actions\[0\]\.damage\[1\]\.condition: must NOT have fewer than 1 characters/],
  ['creature', 'actions.0.damage.0.bonus', 0, /^stats\.actions\[0\]\.damage\[0\]\.bonus: must NOT be valid/],
  ['creature', 'spellcasting', { ability: 'wis', includeAttack: false }, /^stats\.spellcasting\.includeAttack: must be equal to constant/],
  ['creature', 'spellcasting', { ability: 'wis', noSaveDc: false }, /^stats\.spellcasting\.noSaveDc: must be equal to constant/],
  ['spell', 'components.m.consumed', false, /^stats\.components\.m\.consumed: must be equal to constant/],
  ['spell', 'castingTime.note', '', /^stats\.castingTime\.note: must NOT have fewer than 1 characters/],
  ['spell', 'duration.upTo', false, /^stats\.duration\.upTo: must be equal to constant/],
  ['spell', 'components.m.costGp', 0, /^stats\.components\.m\.costGp: must be > 0/],
  ['creature', 'actions.1.onFailureOrSuccess', '', /^stats\.actions\[1\]\.onFailureOrSuccess: must NOT have fewer than 1 characters/],
  ['creature', 'shortName', '', /^stats\.shortName: must NOT have fewer than 1 characters/],
  ['creature', 'spellcasting', { ability: 'wis', noComponents: '' }, /^stats\.spellcasting\.noComponents: must NOT have fewer than 1 characters/],
  ['item', 'spells.0.spell.note', '', /^stats\.spells\[0\]\.spell\.note: must NOT have fewer than 1 characters/],
  ['item', 'charges.recharge', '', /^stats\.charges\.recharge: must NOT have fewer than 1 characters/],
  ['item', 'rarityVariants', [], /^stats\.rarityVariants: must NOT have fewer than 2 items/],
  ['item', 'cursed', false, /^stats\.cursed: must be equal to constant/],
  ['item', 'spells.0.chargeCost', 0, /^stats\.spells\[0\]\.chargeCost: must be >= 1/],
  ['item', 'spells.0.maxChargeCost', 1.5, /^stats\.spells\[0\]\.maxChargeCost: must be integer/],
];

const EXAMPLES = { creature: cinderHound, spell: frostLance, 'item': wandOfFrostLances };

/** Sets `stats.<path>` (dot-separated, numeric segments index arrays). */
function setStat(stats: Record<string, any>, path: string, value: unknown) {
  const keys = path.split('.');
  const last = keys.pop()!;
  const parent = keys.reduce((node, key) => (node[key] ??= {}), stats);
  parent[last] = value;
}

describe('situational fields (docs/content-model.md#situational-fields)', () => {
  it.each(NONE_VALUES)('rejects a "none" value on %s stats.%s', async (type, path, value, pattern) => {
    const entry = await EXAMPLES[type]();
    setStat(entry.stats, path, value);
    const { content } = await temp([entry]);
    const { errors } = await validateLibrary(content);
    expect(errors.map((e) => e.message)).toContainEqual(expect.stringMatching(pattern));
  });

  it('keeps a magic item spell\'s attackBonus of 0 valid', async () => {
    const wand = await wandOfFrostLances();
    wand.stats.spells[0].attackBonus = 0;
    const { content } = await temp([wand, await frostLance()]);
    expect((await validateLibrary(content)).errors).toEqual([]);
  });

  describe('source and author (docs/content-model.md#source-and-author)', () => {
    const messages = async (entry: Record<string, any>) =>
      (await validateLibrary((await temp([entry])).content)).errors.map((e) => e.message);

    it('tells official content from homebrew by author alone, against the ruleset\'s publisher', () => {
      expect(dndDefinition.publisher).toBe('Wizards of the Coast');
      expect(isOfficial({ author: 'publisher' })).toBe(true);
      for (const author of ['bardic-inspiration', 'Wizards of the Coast', undefined]) expect(isOfficial({ author })).toBe(false);
    });

    it('requires author, and takes source optionally', async () => {
      const official = Object.assign(await cinderHound(), { source: 'SRD 5.2', author: 'publisher' });
      expect(await messages(official)).toEqual([]);
      const sourceless = await cinderHound();
      delete sourceless.source;
      expect(await messages(sourceless)).toEqual([]);
      const anonymous = await cinderHound();
      delete anonymous.author;
      expect(await messages(anonymous)).toContainEqual('(entry): missing required key "author"');
    });

    it('rejects the publisher\'s name as author, which is written "publisher"', async () => {
      const named = Object.assign(await cinderHound(), { author: 'Wizards of the Coast' });
      expect(await messages(named)).toContainEqual('author: "Wizards of the Coast" is the ruleset\'s publisher; write "publisher" for official content');
    });

    it('rejects "homebrew" as author, which the Library\'s Homebrew filter reserves', async () => {
      const reserved = Object.assign(await cinderHound(), { author: 'homebrew' });
      expect(await messages(reserved)).toContainEqual('author: "homebrew" is reserved for the Library\'s Homebrew filter; credit a name');
    });

    it('rejects any casing of the Library\'s reserved author values, which its filters fold together', async () => {
      const homebrew = Object.assign(await cinderHound(), { author: 'Homebrew' });
      expect(await messages(homebrew)).toContainEqual('author: "Homebrew" is reserved for the Library\'s Homebrew filter; credit a name');
      const publisher = Object.assign(await cinderHound(), { author: 'Publisher' });
      expect(await messages(publisher)).toContainEqual('author: "Publisher" is reserved for official content, written "publisher"; credit a name');
    });

    it('rejects the retired SRD marker', async () => {
      const marked = await cinderHound();
      marked.meta.source.srd = true;
      expect(await messages(marked)).toContainEqual(expect.stringMatching(/^meta\.source\.srd: unknown key/));
    });
  });

  describe('imported entries (docs/content-model.md#meta, docs/licensing.md#source-allowlist)', () => {
    const imported = async (license?: Record<string, unknown>) => {
      const entry = await cinderHound();
      entry.meta.source = { kind: 'import', issues: [7], ...(license ? { license } : {}) };
      if (license) entry.author = license.author;
      return entry;
    };
    const messages = async (entry: Record<string, any>) =>
      (await validateLibrary((await temp([entry])).content)).errors.map((e) => e.message);
    const LICENSE = { id: 'CC-BY-4.0', author: 'A. Author', url: 'https://example.com/hounds' };

    it('accepts an import with a license on the import allowlist', async () => {
      expect(await messages(await imported(LICENSE))).toEqual([]);
      expect(await messages(await imported({ ...LICENSE, id: 'CC0-1.0' }))).toEqual([]);
    });

    it('requires the license block on an import', async () => {
      expect(await messages(await imported())).toContainEqual(expect.stringMatching(/^meta\.source: missing required key "license"/));
    });

    it('rejects a license the allowlist doesn\'t accept for imports', async () => {
      for (const id of ['CC-BY-SA-4.0', 'public-domain']) {
        expect(await messages(await imported({ ...LICENSE, id }))).toContainEqual(expect.stringMatching(new RegExp(`^meta\\.source\\.license\\.id: "${id}" isn't a license`)));
      }
    });

    it('rejects the license block on any other kind', async () => {
      const routine = await cinderHound();
      routine.meta.source.license = LICENSE;
      expect(await messages(routine)).not.toEqual([]);
    });

    it('requires an import\'s author to be its license\'s (docs/content-model.md#source-and-author)', async () => {
      const entry = await imported(LICENSE);
      entry.author = 'Someone Else';
      expect(await messages(entry)).toContainEqual('author: an imported entry\'s author is its license\'s, "A. Author"');
    });
  });

  it('keeps required fields valid at 0, false, and empty', async () => {
    const hound = await cinderHound();
    Object.assign(hound.stats, { speed: { walk: 0 }, languages: { spoken: [] } });
    const spell = await frostLance();
    Object.assign(spell.stats, { ritual: false });
    spell.stats.duration.concentration = false;
    const { content } = await temp([hound, spell, await wandOfFrostLances()]);
    expect((await validateLibrary(content)).errors).toEqual([]);
  });
});

describe('library checks (docs/content-model.md#validation, all types)', () => {
  it('fails when the file path does not match ruleset, type, and id', async () => {
    const { content } = await temp([{ path: 'dnd-5e-2024/creature/hound.json', entry: await cinderHound() }]);
    const { errors } = await validateLibrary(content);
    expect(errors).toEqual([
      { file: 'content/dnd-5e-2024/creature/hound.json', message: expect.stringMatching(/must be content\/dnd-5e-2024\/creature\/cinder-hound\.json/) },
    ]);
  });

  it('fails a duplicate id and a case-insensitive duplicate name', async () => {
    const twin = { ...(await cinderHound()), name: 'CINDER HOUND', id: 'cinder-hound-two' };
    const { content } = await temp([
      await cinderHound(),
      { path: 'dnd-5e-2024/creature/elsewhere.json', entry: await cinderHound() },
      twin,
    ]);
    const messages = (await validateLibrary(content)).errors.map((e) => e.message);
    expect(messages).toContainEqual(expect.stringMatching(/^id "cinder-hound" is already used by/));
    expect(messages).toContainEqual(expect.stringMatching(/^name "cinder hound" is already used by/i));
  });

  it('warns on a near-duplicate name', async () => {
    const near = { ...(await cinderHound()), name: 'Cinder Hounds', id: 'cinder-hounds' };
    const { content } = await temp([await cinderHound(), near]);
    const result = await validateLibrary(content);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([
      { file: 'content/dnd-5e-2024/creature/cinder-hounds.json', message: expect.stringMatching(/close to "Cinder Hound"/) },
    ]);
  });

  it('allows the same id and name in different types, and warns on near names only within a type (docs/content-model.md#ids-and-names)', async () => {
    const spell = await frostLance();
    const creature = { ...(await cinderHound()), name: 'Frost Lance', id: 'frost-lance' };
    const nearCreature = { ...(await cinderHound()), name: 'Frost Lances', id: 'frost-lances' };
    const result = await validateLibrary((await temp([spell, creature, await wandOfFrostLances()])).content);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    const near = await validateLibrary((await temp([spell, creature, nearCreature, await wandOfFrostLances()])).content);
    expect(near.warnings.map((w) => w.file)).toEqual(['content/dnd-5e-2024/creature/frost-lances.json']);
  });

  it('skips the near-duplicate warning when both entries are official (docs/content-model.md#ids-and-names)', async () => {
    const srd = Object.assign(await cinderHound(), { author: 'publisher' });
    const near = await cinderHound();
    Object.assign(near, { name: 'Cinder Hounds', id: 'cinder-hounds', author: 'publisher' });
    expect((await validateLibrary((await temp([srd, near])).content)).warnings).toEqual([]);
    const custom = await cinderHound();
    Object.assign(custom, { name: 'Cinder Hounds', id: 'cinder-hounds' });
    expect((await validateLibrary((await temp([srd, custom])).content)).warnings).toHaveLength(1);
  });

  it('normalizes names and measures edit distance', () => {
    expect(normalizeName('Frost-Lance, Élan')).toBe('frostlanceelan');
    expect(editDistance('frostlance', 'frostlances')).toBe(1);
    expect(editDistance('kitten', 'sitting')).toBe(3);
  });

  describe('image', () => {
    const withImage = async (image: string, bytes?: number) => {
      const entry = { ...(await cinderHound()), image };
      const lib = await temp([entry]);
      if (bytes !== undefined) {
        await mkdir(join(lib.repo, 'assets/images/dnd-5e-2024/creature'), { recursive: true });
        await writeFile(join(lib.repo, image), Buffer.alloc(bytes));
      }
      return validateLibrary(lib.content);
    };

    it('passes when the file exists and is small', async () => {
      const result = await withImage('assets/images/dnd-5e-2024/creature/cinder-hound.png', 1024);
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
    });

    it('fails when the path names another entry', async () => {
      const { errors } = await withImage('assets/images/dnd-5e-2024/creature/other.png', 1024);
      expect(errors[0]?.message).toMatch(/^image must be assets\/images\/dnd-5e-2024\/creature\/cinder-hound/);
    });

    it('fails when the file is missing', async () => {
      const { errors } = await withImage('assets/images/dnd-5e-2024/creature/cinder-hound.png');
      expect(errors[0]?.message).toMatch(/does not exist/);
    });

    it('warns above 500 KB and fails above 2 MB', async () => {
      const big = await withImage('assets/images/dnd-5e-2024/creature/cinder-hound.webp', 600 * 1024);
      expect(big.warnings[0]?.message).toMatch(/above 500 KB/);
      const huge = await withImage('assets/images/dnd-5e-2024/creature/cinder-hound.jpg', 3 * 1024 * 1024);
      expect(huge.errors[0]?.message).toMatch(/above the 2 MB limit/);
    });
  });
});

describe('references (docs/content-model.md#references)', () => {
  it('resolves the example entries together and computes back-references', async () => {
    const result = await validateLibrary(join(library, 'valid'));
    expect(result.errors).toEqual([]);
    const byId = Object.fromEntries(result.entries.map((e) => [e.entry.id, e]));
    expect(byId['wand-of-frost-lances']).toMatchObject({
      refs: [{ path: 'stats.spells[0].spell', key: 'spell/frost-lance' }],
      refBy: [],
    });
    expect(byId['frost-lance']).toMatchObject({
      refs: [
        { path: 'stats.classes[0]', key: 'class/sorcerer' },
        { path: 'stats.classes[1]', key: 'class/wizard' },
      ],
      refBy: [{ path: 'stats.spells[0].spell', key: 'item/wand-of-frost-lances' }],
    });
    // The Arcane Focus's rules text links the class too (docs/rulesets.md#rules-data).
    expect(byId['sorcerer']).toMatchObject({
      refBy: [
        { path: 'stats.text', key: 'equipment/arcane-focus' },
        { path: 'stats.classes[0]', key: 'spell/frost-lance' },
      ],
    });
    expect(byId['cinder-hound']).toMatchObject({ refs: [], refBy: [] });
  });

  it('collects refs from creature spellcasting and gear, in document order', async () => {
    const hound = await cinderHound();
    hound.stats.gear = ['Collar', { ref: 'item/wand-of-frost-lances' }, { ref: 'equipment/javelin', count: 6 }];
    hound.stats.spellcasting = { ability: 'wis', atWill: [{ ref: 'spell/frost-lance' }], perDay: { '1': ['Fog Cloud', { ref: 'spell/frost-lance' }] } };
    const { content } = await temp([hound, await frostLance(), await wandOfFrostLances()]);
    const result = await validateLibrary(content);
    expect(result.errors).toEqual([]);
    const byId = Object.fromEntries(result.entries.map((e) => [e.entry.id, e]));
    expect(byId['cinder-hound']?.refs).toEqual([
      { path: 'stats.gear[1]', key: 'item/wand-of-frost-lances' },
      { path: 'stats.gear[2]', key: 'equipment/javelin' },
      { path: 'stats.spellcasting.atWill[0]', key: 'spell/frost-lance' },
      { path: 'stats.spellcasting.perDay.1[1]', key: 'spell/frost-lance' },
    ]);
    expect(byId['frost-lance']?.refBy.map((l) => l.key)).toEqual([
      'creature/cinder-hound',
      'creature/cinder-hound',
      'item/wand-of-frost-lances',
    ]);
  });

  it('fails a ref whose target was deleted', async () => {
    const { content } = await temp([await wandOfFrostLances()]);
    const { errors } = await validateLibrary(content);
    expect(errors).toEqual([
      {
        file: 'content/dnd-5e-2024/item/wand-of-frost-lances.json',
        message: 'stats.spells[0].spell: ref "spell/frost-lance" does not resolve: no spell has id "frost-lance"',
      },
    ]);
  });

  it('resolves a ref to an entry that fails its own stats schema, without a second error', async () => {
    const spell = await frostLance();
    spell.stats.level = 12;
    const { content } = await temp([spell, await wandOfFrostLances()]);
    const { errors } = await validateLibrary(content);
    expect(errors).toEqual([{ file: 'content/dnd-5e-2024/spell/frost-lance.json', message: expect.stringMatching(/^stats\.level:/) }]);
  });

  it('fails a ref into another ruleset', async () => {
    const spell = { ...(await frostLance()), ruleset: 'other-ruleset' };
    const { content } = await temp([spell, await wandOfFrostLances()]);
    const messages = (await validateLibrary(content)).errors.map((e) => e.message);
    expect(messages).toContainEqual(
      'stats.spells[0].spell: ref "spell/frost-lance" does not resolve: "frost-lance" is in other-ruleset; refs can\'t cross rulesets',
    );
  });
});

describe('creature warnings (docs/rulesets/dnd-5e-2024.md#consistency-checks)', () => {
  it('lists every adjustment and high derived values for the reviewer', async () => {
    const entry = await cinderHound();
    entry.stats.initiative = { adjust: 1 };
    entry.stats.actions[0].adjust = 1;
    entry.stats.actions[0].damage[0].bonus = 1;
    entry.stats.traits[0].text = 'Make a {dc:con:+1} save or take {dmg:1d4:fire}; it strikes at {atk:str:20}.';
    entry.stats.actions.push({ name: 'Glare', kind: 'save', ability: 'cha', adjust: 30, save: { ability: 'wis', targets: 'one creature' }, onFailure: 'Frightened.' });
    entry.stats.spellcasting = { ability: 'wis', adjust: -1, atWill: ['Light'] };
    const { content } = await temp([entry]);
    const { errors, warnings } = await validateLibrary(content);
    expect(errors).toEqual([]);
    expect(warnings.map((w) => w.message)).toEqual([
      expect.stringMatching(/^stats\.traits\[0\]\.text: token \{dc:con:\+1\} adjusts the formula by 1/),
      expect.stringMatching(/^stats\.traits\[0\]\.text: token \{atk:str:20\} adjusts the formula by 20/),
      expect.stringMatching(/^stats\.traits\[0\]\.text: token \{atk:str:20\} renders an attack bonus of \+24, above \+17/),
      expect.stringMatching(/^stats\.initiative\.adjust: initiative adjusted by 1/),
      expect.stringMatching(/^stats\.spellcasting\.adjust: spellcasting adjusted by -1/),
      expect.stringMatching(/^stats\.actions\[0\]\.adjust: Bite adjusted by 1/),
      expect.stringMatching(/^stats\.actions\[0\]\.damage\[0\]\.bonus: Bite damage has a bonus of 1/),
      expect.stringMatching(/^stats\.actions\[2\]\.adjust: Glare adjusted by 30/),
      expect.stringMatching(/^stats\.actions\[2\]: Glare save DC 38 is above DC 30/),
    ]);
  });
});

describe('authored DCs (docs/rulesets.md#text-tokens, #88)', () => {
  it('accepts an authored DC token, lists a save DC an ability gives for the reviewer, and still rejects a literal DC', async () => {
    const entry = await cinderHound();
    entry.stats.traits[0].text = 'It escapes with a {dc=12} Strength (Athletics) check, or a ({dc=5} plus the damage taken) save.';
    const fixed = await validateLibrary((await temp([entry])).content);
    expect(fixed.errors).toEqual([]);
    expect(fixed.warnings).toEqual([]);
    entry.stats.traits[0].text = 'The target makes a {dc=12} Dexterity saving throw.';
    const { errors, warnings } = await validateLibrary((await temp([entry])).content);
    expect(errors).toEqual([]);
    expect(warnings.map((w) => w.message)).toEqual([
      expect.stringMatching(/^stats\.traits\[0\]\.text: token \{dc=12\} is an authored DC; confirm it isn't derived/),
    ]);
    entry.stats.traits[0].text = 'It escapes with a DC 12 Strength (Athletics) check.';
    const literal = await validateLibrary((await temp([entry])).content);
    expect(literal.errors.map((e) => e.message)).toContainEqual(expect.stringMatching(/"DC 12" writes a derived number/));
  });

  it('skips ruleset warnings on official content, which is literal, but keeps its errors (docs/content-model.md#srd-and-custom-entries)', async () => {
    const entry = await cinderHound();
    entry.author = 'publisher';
    entry.stats.actions[0].adjust = 1;
    entry.stats.actions[0].damage[0].bonus = 1;
    entry.stats.traits[0].text = 'It escapes with a {dc=12} Strength (Athletics) check, or a {dc:con:+1} save.';
    const { errors, warnings } = await validateLibrary((await temp([entry])).content);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
    entry.stats.traits[0].text = 'It escapes with a DC 12 Strength (Athletics) check.';
    const literal = await validateLibrary((await temp([entry])).content);
    expect(literal.errors.map((e) => e.message)).toContainEqual(expect.stringMatching(/"DC 12" writes a derived number/));
  });

  it('accepts a conditional rider and an attack note on an attack', async () => {
    const entry = await cinderHound();
    entry.stats.actions[0].attackNote = 'with Advantage if the target is Prone';
    entry.stats.actions[0].damage[1].condition = 'if the target is Prone';
    const { errors, warnings } = await validateLibrary((await temp([entry])).content);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });
});

describe('item warnings (docs/rulesets/dnd-5e-2024.md#consistency-checks)', () => {
  it('warns when the effect restates an authored save DC or attack bonus', async () => {
    const wand = await wandOfFrostLances();
    wand.stats.spells = [
      { spell: 'Ray of Frost', attackBonus: 5 },
      { spell: 'Ice Storm', chargeCost: 3, saveDc: 15 },
      { spell: 'Chill Touch', attackBonus: -1 },
    ];
    wand.stats.effect = 'Cast *Ray of Frost* (+5 to hit) or *Ice Storm* (save DC 15). *Chill Touch* attacks at -1.';
    const { content } = await temp([wand]);
    const { errors, warnings } = await validateLibrary(content);
    expect(errors).toEqual([]);
    expect(warnings.map((w) => w.message)).toEqual([
      'stats.effect: "+5" restates stats.spells[0].attackBonus; the template renders it',
      'stats.effect: "DC 15" restates stats.spells[1].saveDc; the template renders it',
      'stats.effect: "-1" restates stats.spells[2].attackBonus; the template renders it',
    ]);
  });

  it('does not warn on other numbers in the effect', async () => {
    const wand = await wandOfFrostLances();
    wand.stats.spells[0].saveDc = 15;
    wand.stats.effect = 'It has 7 charges and regains +15 feet of range, or DC 150 on a crit.';
    const { content } = await temp([wand]);
    expect((await validateLibrary(content)).warnings).toEqual([]);
  });
});

describe('spell warnings (docs/rulesets/dnd-5e-2024.md#consistency-checks)', () => {
  it('warns on a cantrip marked ritual', async () => {
    const spell = await frostLance();
    spell.stats.level = 0;
    delete spell.stats.higherLevels;
    spell.stats.ritual = true;
    const { content } = await temp([spell]);
    const { errors, warnings } = await validateLibrary(content);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([{ file: 'content/dnd-5e-2024/spell/frost-lance.json', message: 'stats.ritual: a cantrip is marked ritual; confirm it' }]);
  });

  it('allows concentration on a timed duration and a trigger on a reaction', async () => {
    const spell = await frostLance();
    spell.stats.duration = { kind: 'timed', amount: 1, unit: 'minute', concentration: true };
    spell.stats.castingTime = { amount: 1, unit: 'reaction', trigger: 'which you take when a creature you can see moves' };
    spell.stats.components.m = { text: 'a diamond', costGp: 50, consumed: true };
    const { content } = await temp([spell]);
    const result = await validateLibrary(content);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  const spellErrors = async (patch: (stats: Record<string, any>) => void) => {
    const spell = await frostLance();
    patch(spell.stats);
    const { content } = await temp([spell]);
    return (await validateLibrary(content)).errors.map((e) => e.message);
  };

  it('takes damage as dice or a flat amount, not both (#166)', async () => {
    const houndErrors = async (damage: unknown) => {
      const hound = await cinderHound();
      hound.stats.actions[0].damage = [damage];
      const { content } = await temp([hound]);
      return (await validateLibrary(content)).errors;
    };
    expect(await houndErrors({ amount: 1, type: 'piercing' })).toEqual([]);
    expect(await houndErrors({ dice: '1d4', amount: 1, type: 'piercing' })).not.toEqual([]);
    expect(await houndErrors({ type: 'piercing' })).not.toEqual([]);
    expect(await houndErrors({ dice: '1d4', note: 'of a chosen type' })).toEqual([]);
    expect(await houndErrors({ dice: '1d4', type: 'fire', note: 'of a chosen type' })).not.toEqual([]);
  });

  it('takes a charge count as a whole number or a dice expression (#163)', async () => {
    const wandErrors = async (max: unknown) => {
      const wand = await wandOfFrostLances();
      wand.stats.charges = { max };
      const { content } = await temp([wand, await frostLance()]);
      return (await validateLibrary(content)).errors;
    };
    expect(await wandErrors('1d3')).toEqual([]);
    expect(await wandErrors('1d8 + 1')).toEqual([]);
    expect(await wandErrors('d8')).not.toEqual([]);
    expect(await wandErrors(0)).not.toEqual([]);
  });

  it('takes a distance range in feet or in miles, but not both (#153)', async () => {
    expect(await spellErrors((s) => (s.range = { kind: 'distance', miles: 1 }))).toEqual([]);
    expect(await spellErrors((s) => (s.range = { kind: 'distance', feet: 60, miles: 1 }))).toContainEqual(
      'stats.range: a distance range needs feet or miles, not both',
    );
    expect(await spellErrors((s) => (s.range = { kind: 'self', miles: 1 }))).toContainEqual('stats.range: feet and miles are for a distance range');
  });

  it('allows upTo only on a timed duration without concentration (#153)', async () => {
    expect(await spellErrors((s) => (s.duration = { kind: 'timed', amount: 1, unit: 'hour', upTo: true, concentration: false }))).toEqual([]);
    expect(await spellErrors((s) => (s.duration = { kind: 'timed', amount: 1, unit: 'hour', upTo: true, concentration: true }))).toContainEqual(
      'stats.duration.upTo: upTo is for a timed duration without concentration, which already reads "up to"',
    );
  });

  it('allows a trigger on a bonus action, which the card reads after "Bonus Action" (#153)', async () => {
    const trigger = 'immediately after hitting a target with a Melee weapon or an Unarmed Strike';
    expect(await spellErrors((s) => (s.castingTime = { amount: 1, unit: 'bonus-action', trigger }))).toEqual([]);
    const s = { ...((await frostLance()).stats as SpellStats), castingTime: { amount: 1, unit: 'bonus-action' as const, trigger } };
    expect(castingTimeLine(s)).toBe(`Bonus Action, which you take ${trigger}`);
  });
});
