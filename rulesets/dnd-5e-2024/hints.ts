// Hints read from a spell's or item's prose (docs/site/create.md#suggestions): the damage dice, area, save, and
// riders that feed `estimateSpellLevel` and `estimateRarity`. A pure parser of the markdown subset, shared by the
// index build's calibration rows and the create page, so both read the same numbers from the same words.

import type { ItemHints, SpellHints } from './balance.ts';
import type { Action, ItemStats, SpellStats } from './types.ts';

const CONDITIONS =
  /\b(?:Prone|Restrained|Frightened|Blinded|Poisoned|Stunned|Paralyzed|Incapacitated|Charmed|Grappled|Speed|Deafened)\b|\{ref:condition\/[a-z]+\}/g;
const REPEATING = /start of (?:each|the creature's|its) turn|ends its turn|first time on a turn|enters the (?:wall's )?area|each turn/i;

/** One roll in a text, and where it sits. */
export interface Roll {
  from: number;
  to: number;
  /** The dice alone: "8d6". */
  dice: string;
  /** A number written after the dice, "+ 3". */
  bonus?: number;
  /** The damage types the roll names, as written; none for dice that aren't damage, or a token without a type. */
  types: string[];
  /** A token's ability. */
  ability?: string;
  /** A `{dmg:…}` token in place of words. */
  token?: true;
}

// A damage token; any other token, which holds no roll; or dice, with what's added and the damage they're said to deal.
const ROLLS =
  /\{dmg:(\d+d\d+)(?:\+([a-z]+))?(?::([a-z]+))?\}|\{[^{}]*\}|(\d+d\d+)( ?[+−-] ?\d+(?![\dd]))?(?: ([A-Z][a-z]+(?:,? (?:or |and )?[A-Z][a-z]+)*) damage)?/g;

/** Every roll in a text: damage ("8d6 Fire damage", `{dmg:8d6:fire}`) and bare dice. The estimates and the editor both read it. */
export function findRolls(text: string): Roll[] {
  return [...text.matchAll(ROLLS)].flatMap((m): Roll[] => {
    const [all, tokenDice, ability, tokenType, dice, added, types] = m;
    const place = { from: m.index, to: m.index + all.length };
    if (tokenDice !== undefined) {
      return [{ ...place, dice: tokenDice, ...(ability && { ability }), types: tokenType ? [tokenType] : [], token: true as const }];
    }
    if (dice === undefined) return [];
    const bonus = added === undefined ? undefined : Number(added.replace(/[ +]/g, '').replace('−', '-'));
    return [{ ...place, dice, ...(bonus !== undefined && { bonus }), types: types?.split(/,? (?:or |and )?/) ?? [] }];
  });
}

const PROSE = ['text', 'onHit', 'onFailure', 'onSuccess', 'onFailureOrSuccess'] as const;

/** The dice an action's prose deals as damage, which its `damage` list doesn't hold: "10 (3d6) Fire damage", `{dmg:3d8:fire}`. */
export function proseDamage(action: Partial<Pick<Action, (typeof PROSE)[number]>>): string[] {
  return PROSE.flatMap((field) => {
    const text = action[field] ?? '';
    return findRolls(text)
      .filter((r) => r.token || r.types.length > 0 || /^\)? (?:[A-Z][a-z]+ )?damage/.test(text.slice(r.to)))
      .map((r) => r.dice);
  });
}

/** The dice of the rolls that deal damage: words with a type and nothing added, then tokens. */
function damageRolls(text: string): string[] {
  const rolls = findRolls(text);
  return [...rolls.filter((r) => !r.token && r.bonus === undefined && r.types.length > 0), ...rolls.filter((r) => r.token)].map((r) => r.dice);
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

/**
 * What a creature's Spellcasting line shows, by what its spells do: the attack bonus when one makes a spell attack, and
 * the save DC unless its spells only attack.
 */
export function spellcastingShows(spells: readonly { range: SpellStats['range']; effect?: string }[]): { save: boolean; attack: boolean } {
  const hints = spells.map(spellHints);
  const attack = hints.some((h) => h.attack);
  return { attack, save: !attack || hints.some((h) => h.save) };
}

export function itemHints(stats: Partial<Pick<ItemStats, 'effect'>>): ItemHints {
  const text = stats.effect ?? '';
  const bonus = /\+(\d) bonus to (?:attack|AC|Armor Class|saving)/i.exec(text);
  const rolls = findRolls(text);
  const extra = rolls.find((r) => !r.token && /extra $/i.test(text.slice(0, r.from))) ?? rolls.find((r) => r.token);
  return { ...(bonus ? { flatBonus: Number(bonus[1]) } : {}), ...(extra ? { extraDamage: extra.dice } : {}) };
}
