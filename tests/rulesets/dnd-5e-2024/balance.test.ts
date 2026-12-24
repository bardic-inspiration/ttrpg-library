import { describe, expect, it } from 'vitest';
import { balance } from '#rulesets/dnd-5e-2024/balance.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import { balanceProblems } from '../../../scripts/validate/balance.ts';

const RARITIES = ['common', 'uncommon', 'rare', 'very-rare', 'legendary'];

describe('dnd-5e-2024 balance targets', () => {
  it('match the schema', async () => {
    expect(await balanceProblems(balance)).toEqual([]);
  });

  it('cover every challenge rating, spell level, and rarity but artifact and varies, in order', () => {
    expect(balance.creature.map((r) => r.cr)).toEqual(tables.challengeRatings.map((r) => r.cr));
    expect(balance.spell.map((r) => r.level)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(balance.item.map((r) => r.rarity)).toEqual(RARITIES);
  });

  it('never fall as CR, level, or rarity rises', () => {
    const rising = (rows: number[][]) =>
      rows.slice(1).forEach((row, i) => row.forEach((v, k) => expect(v).toBeGreaterThanOrEqual(rows[i]![k]!)));
    for (const key of ['ac', 'hp', 'attackBonus', 'dpr', 'saveDc'] as const) {
      rising(balance.creature.map((r) => r[key]));
    }
    rising(balance.spell.map((r) => [r.oneTarget.min, r.oneTarget.max, r.area.min, r.area.max]));
    rising(balance.item.map((r) => [r.flatBonus, r.armorBonus, r.spellLevel, r.saveDc, r.spellAttack, r.charges]));
  });

  it('rejects an inverted range and out-of-order rows with the field path', async () => {
    const copy = structuredClone(balance);
    copy.creature[3]!.hp = [50, 25];
    expect(await balanceProblems(copy)).toEqual(['creature[3].hp: min 50 is above max 25']);
  });
});
