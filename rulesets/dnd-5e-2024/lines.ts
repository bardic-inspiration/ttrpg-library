// The one-line stat block values that the site's creature template and the PR summary share
// (docs/rulesets/dnd-5e-2024.md#creatures).

import { printMinus } from './derive.ts';
import type { CreatureStats, DerivedCreature } from './types.ts';

/** "15" or "15 (natural armor)". */
export const acLine = (s: CreatureStats): string => (s.ac.note !== undefined ? `${s.ac.value} (${s.ac.note})` : String(s.ac.value));

/** "32 (5d8 + 10)", with the formula's minus printed as a true minus. */
export const hpLine = (d: DerivedCreature): string => `${d.hp.average} (${printMinus(d.hp.formula)})`;
