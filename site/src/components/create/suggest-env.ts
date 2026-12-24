// What the forms' suggestions share (docs/site/create.md#suggestions): the create page works out the chips and percentiles
// for the draft, and each field that has one reads it here by the field's name.
import { createContext } from 'preact';
import type { ArmorRow } from '#rulesets/dnd-5e-2024/armor.ts';
import type { WeaponRow } from '#rulesets/dnd-5e-2024/weapons.ts';
import type { FieldSuggestion } from '#site/lib/create/suggestions.ts';

export interface SuggestEnv {
  /** The suggestions for one form field, by name: `ac`, `hp`, `dpr`, `attackBonus`, `saveDc`, `level`, `rarity`, and `armor`. */
  field: (name: string) => FieldSuggestion;
  /** The armor the AC line can name, by the equipment key Gear stores. */
  armor?: readonly ArmorRow[];
  /** The weapons an attack can be named for. */
  weapons?: readonly WeaponRow[];
  /** A library spell's level, by its ref. */
  spellLevel?: (ref: string) => number | undefined;
  /** Hides a chip for the rest of the draft. */
  dismiss: (id: string) => void;
}

export const SuggestContext = createContext<SuggestEnv | null>(null);
