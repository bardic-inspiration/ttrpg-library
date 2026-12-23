// A test aid for the create forms' /evaluate rounds, lens B: every number a creature's sheet derives, worked out here from the SRD's
// own formulas rather than the ruleset's code, and compared with what the sheet prints. It is what says a derived value moved to the
// right number, not only that it moved.
import type { Action, Ability, CreatureStats, Proficiency } from '../../rulesets/dnd-5e-2024/types.ts';
import type { Reading } from './read-sheet.ts';

const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const HIT_DIE: Record<string, number> = { tiny: 4, small: 6, medium: 8, large: 10, huge: 12, gargantuan: 20 };
const XP: Record<number, string> = { 0.125: '25', 0.25: '50', 0.5: '100', 1: '200', 2: '450', 3: '700', 4: '1,100', 5: '1,800', 6: '2,300', 7: '2,900', 8: '3,900', 9: '5,000', 10: '5,900', 11: '7,200', 12: '8,400', 13: '10,000', 14: '11,500', 15: '13,000', 16: '15,000', 17: '18,000', 18: '20,000', 19: '22,000', 20: '25,000', 21: '33,000', 22: '41,000', 23: '50,000', 24: '62,000', 25: '75,000', 26: '90,000', 27: '105,000', 28: '120,000', 29: '135,000', 30: '155,000' };
const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);
const times = (p: Proficiency | undefined): number => (p === 'expertise' ? 2 : p === 'proficient' ? 1 : 0);

export interface WrongNumber {
  where: string;
  expected: string;
  printed: string;
}

/** The numbers checked, and those the sheet prints otherwise. `text` is a whole reading, with no control left out. */
export function creatureNumbers(s: CreatureStats, { text }: Pick<Reading, 'text'>): { checked: number; wrong: WrongNumber[] } {
  const wrong: WrongNumber[] = [];
  let checked = 0;
  const expect = (where: string, expected: string) => {
    checked++;
    const printed = (text[where] ?? '').replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/\( /g, '(').replace(/ \)/g, ')');
    if (!printed.includes(expected)) wrong.push({ where, expected, printed: printed.slice(0, 120) });
  };
  const mod = Object.fromEntries(ABILITIES.map((a) => [a, Math.floor(s.abilities[a] / 2) - 5])) as Record<Ability, number>;
  const pb = s.cr < 5 ? 2 : Math.ceil(s.cr / 4) + 1;
  for (const a of ABILITIES) {
    expect(`ability ${a.toUpperCase()}`, `${s.abilities[a]} ${signed(mod[a])}`);
    expect(`ability ${a.toUpperCase()}`, `Save ${signed(mod[a] + (s.saveProficiencies?.includes(a) ? pb : 0))}`);
  }
  const size = HIT_DIE[s.size[0]!]!;
  const con = s.hitDice * mod.con;
  expect('fact HP', `${Math.max(1, Math.floor((s.hitDice * (size + 1)) / 2) + con)} (${s.hitDice}d${size}`.replace(`(${s.hitDice}d`, `(${s.hitDice} d`));
  const initiative = mod.dex + pb * times(s.initiative?.proficiency) + (s.initiative?.adjust ?? 0);
  expect('fact Initiative', `${signed(initiative)} (${10 + initiative})`);
  expect('fact CR', `PB +${pb}`);
  if (s.cr > 0) expect('fact CR', `XP ${XP[s.cr]}`);
  const perception = s.skills?.perception;
  const seen = typeof perception === 'string' ? { proficiency: perception, adjust: 0 } : { proficiency: perception?.proficiency, adjust: perception?.adjust ?? 0 };
  expect('line senses', `Passive Perception ${10 + mod.wis + pb * times(seen.proficiency) + seen.adjust}`);
  const action = (a: Action, where: string) => {
    if (a.kind === 'other' || a.ability === undefined) return;
    const bonus = pb + mod[a.ability] + (a.adjust ?? 0);
    expect(where, a.kind === 'save' ? `DC ${8 + bonus}` : `Attack Roll: ${signed(bonus)}`);
    for (const d of a.damage ?? []) {
      const roll = /^(\d+)d(\d+)$/.exec(d.dice ?? '');
      if (!roll) continue;
      const add = (d.ability ? mod[d.ability] : 0) + (d.bonus ?? 0);
      const average = Math.floor((Number(roll[1]) * (Number(roll[2]) + 1)) / 2) + add;
      expect(where, `${average} (${d.dice}${add === 0 ? '' : ` ${add < 0 ? '−' : '+'} ${Math.abs(add)}`})`);
    }
  };
  for (const list of ['traits', 'actions', 'bonusActions', 'reactions'] as const) (s[list] ?? []).forEach((a, i) => action(a, `line ${list}.${i}`));
  (s.legendaryActions?.items ?? []).forEach((a, i) => action(a, `line legendary.${i}`));
  const c = s.spellcasting;
  if (c && !c.noSaveDc) expect('line spellcasting', `spell save DC ${8 + pb + mod[c.ability] + (c.adjust ?? 0)}`);
  return { checked, wrong };
}
