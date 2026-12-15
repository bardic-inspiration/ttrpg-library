// The ruleset's balance targets (docs/rulesets.md#the-ruleset-module): this library's own numbers for
// creatures, spells, and magic items, read from balance.json.

import balanceJson from './balance.json' with { type: 'json' };

/** `[min, max]`, inclusive. */
export type Range = [number, number];

export interface CreatureTarget {
  cr: number;
  ac: Range;
  hp: Range;
  attackBonus: Range;
  /** Damage per round. */
  dpr: Range;
  saveDc: Range;
}

export interface DamageTarget {
  min: number;
  max: number;
  dice: string;
}

export interface SpellTarget {
  level: number;
  oneTarget: DamageTarget;
  area: DamageTarget;
  typicalArea: string;
}

export interface ItemTarget {
  rarity: 'common' | 'uncommon' | 'rare' | 'very-rare' | 'legendary';
  flatBonus: number;
  /** The highest level of the spells it casts; 0 is a cantrip. */
  spellLevel: number;
  saveDc: number;
  spellAttack: number;
  extraDamage: string | null;
  charges: number;
  note?: string;
}

export interface Balance {
  creature: CreatureTarget[];
  spell: SpellTarget[];
  item: ItemTarget[];
}

export const balance = balanceJson as unknown as Balance;
