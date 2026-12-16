import { describe, expect, it } from 'vitest';
import { balance, creatureDpr, estimateCr, estimateRarity, estimateSpellLevel } from '#rulesets/dnd-5e-2024/balance.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import type { Action, CreatureStats, ItemStats } from '#rulesets/dnd-5e-2024/types.ts';

const creature = (patch: Partial<CreatureStats> = {}): CreatureStats => ({
  size: ['medium'],
  creatureType: 'beast',
  alignment: 'Unaligned',
  ac: { value: 13 },
  hitDice: 10,
  speed: { walk: 30 },
  abilities: { str: 14, dex: 10, con: 10, int: 2, wis: 10, cha: 6 },
  languages: { spoken: [] },
  cr: 1,
  ...patch,
});

const bite = (patch: Partial<Action> = {}): Action => ({
  name: 'Bite',
  kind: 'melee-attack',
  ability: 'str',
  reach: 5,
  damage: [{ dice: '2d6', ability: 'str', type: 'piercing' }],
  ...patch,
});

describe('creatureDpr', () => {
  it('counts a named Multiattack with each attack the times the text gives', () => {
    const stats = creature({
      actions: [
        { name: 'Multiattack', kind: 'other', text: 'The beast makes one Bite attack and two Claw attacks.' },
        bite(),
        bite({ name: 'Claw', damage: [{ dice: '1d6', ability: 'str', type: 'slashing' }] }),
      ],
    });
    // Bite 9 + two Claw at 5 each.
    expect(creatureDpr(stats, tables)).toMatchObject({ dpr: 19, kind: 'attack' });
  });

  it('applies "N attacks, using A or B" to the better named attack', () => {
    const stats = creature({
      actions: [
        { name: 'Multiattack', kind: 'other', text: 'The beast makes three attacks, using Bite or Claw in any combination.' },
        bite(),
        bite({ name: 'Claw', damage: [{ dice: '1d4', ability: 'str', type: 'slashing' }] }),
      ],
    });
    expect(creatureDpr(stats, tables).dpr).toBe(27);
  });

  it('uses the best action without a Multiattack, plus a bonus action', () => {
    const stats = creature({
      actions: [bite(), bite({ name: 'Tail', damage: [{ dice: '1d4', type: 'bludgeoning' }] })],
      bonusActions: [bite({ name: 'Nip', damage: [{ dice: '1d4', type: 'piercing' }] })],
    });
    expect(creatureDpr(stats, tables).dpr).toBe(9 + 2);
  });

  it('leaves out a recharge action, a limited action, and a conditional rider', () => {
    const stats = creature({
      actions: [
        bite({ damage: [{ dice: '1d6', ability: 'str', type: 'piercing' }, { dice: '2d6', type: 'fire', condition: 'if it has Advantage' }] }),
        { name: 'Breath', kind: 'save', ability: 'con', recharge: '5-6', save: { ability: 'dex', targets: 'each creature in a Cone' }, damage: [{ dice: '8d6', type: 'fire' }] },
        bite({ name: 'Smite', uses: '1/Day', damage: [{ dice: '6d6', type: 'radiant' }] }),
      ],
    });
    expect(creatureDpr(stats, tables).dpr).toBe(5);
  });

  it('reports a save creature as save-based, with its DC', () => {
    const stats = creature({
      actions: [{ name: 'Spit', kind: 'save', ability: 'con', save: { ability: 'dex', targets: 'one creature' }, damage: [{ dice: '4d6', type: 'acid' }] }],
    });
    expect(creatureDpr(stats, tables)).toEqual({ dpr: 14, kind: 'save', roll: 10 });
  });

  it('is zero with no damaging action', () => {
    expect(creatureDpr(creature({ actions: [{ name: 'Gaze', kind: 'other', text: 'The beast stares.' }] }), tables)).toEqual({ dpr: 0, kind: 'none' });
  });
});

describe('estimateCr', () => {
  it('rates a creature that deals no damage by its defenses alone', () => {
    const est = estimateCr(creature({ hitDice: 1, cr: 0 }), balance, tables);
    expect(est.offensive).toBe(est.defensive);
    expect(est.cr).toBe(est.defensive);
  });

  it('clamps at the top and bottom of the table', () => {
    const top = estimateCr(
      creature({ size: ['gargantuan'], hitDice: 200, ac: { value: 25 }, cr: 30, actions: [bite({ damage: [{ dice: '50d12', type: 'force' }] })] }),
      balance,
      tables,
    );
    expect(top.cr).toBeGreaterThanOrEqual(28);
    expect(top.cr).toBeLessThanOrEqual(30);
    const bottom = estimateCr(creature({ size: ['tiny'], hitDice: 1, ac: { value: 8 }, cr: 0 }), balance, tables);
    expect(bottom.cr).toBe(0);
  });

  it('raises no flag when the estimate is within a step of the chosen CR', () => {
    const stats = creature({ hitDice: 8, actions: [bite({ damage: [{ dice: '2d8', ability: 'str', type: 'piercing' }] })] });
    const est = estimateCr(stats, balance, tables);
    expect(est.flags).toEqual([]);
  });

  it('flags the disagreeing columns when the estimate is far from the chosen CR', () => {
    const est = estimateCr(creature({ cr: 20, hitDice: 2, actions: [bite()] }), balance, tables);
    expect(est.flags).toEqual(expect.arrayContaining(['hp', 'dpr']));
  });
});

describe('estimateSpellLevel', () => {
  it('is null for a spell with no damage', () => {
    expect(estimateSpellLevel({}, balance)).toBeNull();
  });

  it('reads one-target damage and area damage against their own columns', () => {
    expect(estimateSpellLevel({ dice: '3d8' }, balance)).toBe(1);
    expect(estimateSpellLevel({ dice: '8d6', area: true }, balance)).toBeLessThanOrEqual(4);
    expect(estimateSpellLevel({ dice: '8d6', area: true }, balance)).toBeGreaterThanOrEqual(3);
    expect(estimateSpellLevel({ dice: '1d10' }, balance)).toBe(0);
    expect(estimateSpellLevel({ dice: '15d10' }, balance)).toBe(9);
  });

  it('adds a level for each rider and weighs repeating damage up', () => {
    expect(estimateSpellLevel({ dice: '3d8', rider: 1 }, balance)).toBe(2);
    expect(estimateSpellLevel({ dice: '3d8', repeating: true }, balance)!).toBeGreaterThan(1);
  });

  it('sums several rolls', () => {
    expect(estimateSpellLevel({ dice: '4d6+4d6', area: true }, balance)).toBeGreaterThanOrEqual(3);
  });
});

describe('estimateRarity', () => {
  const item = (patch: Partial<ItemStats> = {}): ItemStats => ({
    category: 'wondrous',
    rarity: 'rare',
    attunement: { required: false },
    effect: '',
    ...patch,
  });
  const none = (): undefined => undefined;

  it('takes the middle row, marked as a fallback, when the item states no numbers', () => {
    expect(estimateRarity(item(), {}, balance, none)).toEqual({ rarity: 'rare', fallback: true });
  });

  it('reads charges, flat bonus, and extra damage from their columns', () => {
    expect(estimateRarity(item({ charges: { max: 3 } }), {}, balance, none).rarity).toBe('common');
    expect(estimateRarity(item(), { flatBonus: 2 }, balance, none).rarity).toBe('rare');
    expect(estimateRarity(item(), { flatBonus: 1, extraDamage: '2d6' }, balance, none)).toEqual({ rarity: 'very-rare', fallback: false });
  });

  it('takes the highest spell level the caller reports and the highest of all signals', () => {
    const stats = item({ spells: [{ spell: { ref: 'spell/a' } }, { spell: { ref: 'spell/b' } }, { spell: 'Text Spell' }] });
    const levels: Record<string, number> = { 'spell/a': 1, 'spell/b': 6 };
    expect(estimateRarity(stats, {}, balance, (ref) => levels[ref]).rarity).toBe('very-rare');
    expect(estimateRarity(stats, { flatBonus: 3 }, balance, (ref) => levels[ref]).rarity).toBe('very-rare');
    expect(estimateRarity(item({ spells: [{ spell: { ref: 'spell/c' } }] }), {}, balance, () => 9).rarity).toBe('legendary');
  });

  it('reads an authored save DC and attack bonus', () => {
    expect(estimateRarity(item({ spells: [{ spell: 'x', saveDc: 17 }] }), {}, balance, none).rarity).toBe('very-rare');
    expect(estimateRarity(item({ spells: [{ spell: 'x', attackBonus: 5 }] }), {}, balance, none).rarity).toBe('common');
  });
});
