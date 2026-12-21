// Hints read from a spell's or item's prose (docs/site/create.md#suggestions): the damage dice, area, save, and
// riders that feed `estimateSpellLevel` and `estimateRarity`. A pure parser of the markdown subset, shared by the
// index build's calibration rows and the create page, so both read the same numbers from the same words.

import type { ItemHints, SpellHints } from './balance.ts';
import type { ItemStats, SpellStats } from './types.ts';

const CONDITIONS =
  /\b(?:Prone|Restrained|Frightened|Blinded|Poisoned|Stunned|Paralyzed|Incapacitated|Charmed|Grappled|Speed|Deafened)\b|\{ref:condition\/[a-z]+\}/g;
const REPEATING = /start of (?:each|the creature's|its) turn|ends its turn|first time on a turn|enters the (?:wall's )?area|each turn/i;

/** The dice of every damage roll in the text: "8d6 Fire damage" in prose, or a `{dmg:8d6:fire}` token. */
function damageRolls(text: string): string[] {
  const prose = [...text.matchAll(/(\d+d\d+) (?:[A-Z][a-z]+(?:,? (?:or |and )?[A-Z][a-z]+)*) damage/g)].map((m) => m[1]!);
  const tokens = [...text.matchAll(/\{dmg:(\d+d\d+)(?:\+[a-z]+)?(?::[a-z]+)?\}/g)].map((m) => m[1]!);
  return [...prose, ...tokens];
}

/** A draft's stats drop an empty field, so its `effect` may be missing. */
export function spellHints(stats: Pick<SpellStats, 'range'> & Partial<Pick<SpellStats, 'effect'>>): SpellHints {
  const text = stats.effect ?? '';
  const rolls = damageRolls(text);
  const distinct = [...new Set(rolls)];
  const area = stats.range?.area !== undefined || /each creature/i.test(text);
  const save = /saving throw/i.test(text);
  const attack = /spell attack/i.test(text);
  // Damage that no roll delivers (an unarmed strike, an incidental effect) doesn't make a damage spell.
  const dice = rolls.length > 0 && (save || attack) ? distinct.join('+') : undefined;
  const rider = Math.min(2, new Set(text.match(CONDITIONS)).size);
  const repeating = REPEATING.test(text);
  return { ...(dice ? { dice } : {}), area, save, attack, rider, repeating };
}

export function itemHints(stats: Partial<Pick<ItemStats, 'effect'>>): ItemHints {
  const text = stats.effect ?? '';
  const bonus = /\+(\d) bonus to (?:attack|AC|Armor Class|saving)/i.exec(text);
  const extra = /extra (\d+d\d+)/i.exec(text) ?? /\{dmg:(\d+d\d+)(?:\+[a-z]+)?(?::[a-z]+)?\}/.exec(text);
  return { ...(bonus ? { flatBonus: Number(bonus[1]) } : {}), ...(extra ? { extraDamage: extra[1]! } : {}) };
}
