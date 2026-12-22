// What the creature form's fields store (docs/site/create.md#the-creature-form): the spell list as one, an action's kind and ability,
// and the armor the picker offers.
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Action, CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { spellLists, spellRows } from '#site/rulesets/dnd-5e-2024/forms/creature-fields.tsx';
import { withAbility, withKind } from '#site/rulesets/dnd-5e-2024/forms/creature-action.tsx';
import { blankAction } from '#site/rulesets/dnd-5e-2024/forms/creature.ts';
import { ARMOR } from '#site/rulesets/dnd-5e-2024/forms/creature-options.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { read, RULESET } from './helpers.ts';

describe('the spell list', () => {
  it('reads every library creature’s lists as rows and writes the same lists back', () => {
    const casters = readdirSync(`content/${RULESET}/creature`).map((file) => read('content', RULESET, 'creature', file) as Entry).filter((e) => (e.stats as CreatureStats).spellcasting);
    expect(casters.length).toBeGreaterThan(0);
    for (const { id, stats } of casters) {
      const { atWill, perDay } = (stats as CreatureStats).spellcasting!;
      expect(spellLists(spellRows({ atWill, perDay })), id).toEqual({ atWill, perDay });
    }
  });

  it('orders the rows as the stat block prints them, by number and not by digit', () => {
    expect(spellRows({ atWill: ['Light'], perDay: { 2: ['Fly'], 10: ['Shield'] } }).map((r) => r.uses)).toEqual([0, 10, 2]);
  });
});

describe('an action’s kind and ability', () => {
  it('starts an untouched attack at the new kind’s own defaults', () => {
    expect(withKind({ ...blankAction('melee-attack'), name: 'Sling' }, 'ranged-attack')).toEqual({ ...blankAction('ranged-attack'), name: 'Sling' });
  });

  it('keeps what the author changed where the new kind has a place for it', () => {
    const action: Action = { ...blankAction('melee-attack'), name: 'Lash', recharge: '5-6', damage: [{ dice: '3d8', ability: 'cha', type: 'cold' }], onHit: 'It is chilled.' };
    const save = withKind(action, 'save');
    expect(save).toMatchObject({ kind: 'save', name: 'Lash', recharge: '5-6', damage: action.damage });
    expect(save).not.toHaveProperty('onHit');
    expect(save).not.toHaveProperty('reach');
  });

  it('moves damage that added the attack’s ability to the new one, and leaves the rest', () => {
    const action: Action = { ...blankAction('melee-attack'), damage: [{ dice: '1d6', ability: 'str', type: 'slashing' }, { dice: '1d4', type: 'fire' }] };
    expect(withAbility(action, 'dex').damage).toEqual([{ dice: '1d6', ability: 'dex', type: 'slashing' }, { dice: '1d4', type: 'fire' }]);
  });
});

describe('the armor picker', () => {
  it('offers every armor of the equipment rules', () => {
    const groups: Record<string, string> = { 'light-armor': 'Light Armor', 'medium-armor': 'Medium Armor', 'heavy-armor': 'Heavy Armor' };
    const armor = Object.fromEntries(Object.values(groups).map((name) => [name, [] as string[]]));
    for (const file of readdirSync(`rulesets/${RULESET}/rules/equipment`)) {
      const rule = read('rulesets', RULESET, 'rules/equipment', file) as { name: string; stats: { group: string } };
      armor[groups[rule.stats.group] ?? '']?.push(rule.name.toLowerCase());
    }
    for (const [group, names] of Object.entries(armor)) expect([...ARMOR[group as keyof typeof ARMOR]].sort(), group).toEqual(names.sort());
  });
});
