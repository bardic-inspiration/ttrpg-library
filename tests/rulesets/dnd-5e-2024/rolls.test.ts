import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { stringsIn } from '#lib/check/text.ts';
import { findRolls } from '#rulesets/dnd-5e-2024/hints.ts';

const found = (text: string) => findRolls(text).map(({ from, to, ...roll }) => ({ ...roll, words: text.slice(from, to) }));

describe('findRolls', () => {
  it('gives a damage roll with its type and its place', () => {
    expect(found('It takes 8d6 Fire damage.')).toEqual([{ words: '8d6 Fire damage', dice: '8d6', types: ['Fire'] }]);
    expect(found('2d6 + 3 Cold damage')).toEqual([{ words: '2d6 + 3 Cold damage', dice: '2d6', bonus: 3, types: ['Cold'] }]);
    expect(found('1d6 Acid, Cold, or Fire damage')[0]).toMatchObject({ types: ['Acid', 'Cold', 'Fire'] });
  });

  it('gives bare dice, and leaves a d20 alone', () => {
    expect(found('regains 2d8 + 4 Hit Points after 1d4 hours; roll a d20')).toEqual([
      { words: '2d8 + 4', dice: '2d8', bonus: 4, types: [] },
      { words: '1d4', dice: '1d4', types: [] },
    ]);
    expect(found('1d6 + 2d8 Fire damage').map((r) => r.words)).toEqual(['1d6', '2d8 Fire damage']);
    expect(found('1d4 − 1').map((r) => r.bonus)).toEqual([-1]);
  });

  it('reads a damage token, and no other token', () => {
    expect(found('{dmg:2d6+str:slashing} and {dmg:1d4} at {dc:con} {ref:spell/x}')).toEqual([
      { words: '{dmg:2d6+str:slashing}', dice: '2d6', ability: 'str', types: ['slashing'], token: true },
      { words: '{dmg:1d4}', dice: '1d4', types: [], token: true },
    ]);
  });

  it('reads every damage token in the library', () => {
    const root = join(import.meta.dirname, '../../../content/dnd-5e-2024');
    for (const type of readdirSync(root)) {
      for (const file of readdirSync(join(root, type)).filter((f) => f.endsWith('.json'))) {
        for (const { text } of stringsIn(JSON.parse(readFileSync(join(root, type, file), 'utf8')), '')) {
          const written = text.match(/\{dmg:[^{}]*\}/g) ?? [];
          expect(findRolls(text).filter((r) => r.token).length, `${type}/${file}`).toBe(written.length);
        }
      }
    }
  });
});
