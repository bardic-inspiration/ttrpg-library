// The vocabularies the creature sheet's pickers offer.
import type { Ability } from '#rulesets/dnd-5e-2024/types.ts';
import { name as word } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

export const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
export const CREATURE_TYPES = ['aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead'] as const;
export const ABILITY_IDS: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const DAMAGE_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'] as const;
export const SKILLS = ['acrobatics', 'animal-handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight-of-hand', 'stealth', 'survival'] as const;
export const CRS = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)];

export const SIZE_OPTIONS = SIZES.map((value) => ({ value, label: word('size', value) }));
export const TYPE_OPTIONS = CREATURE_TYPES.map((value) => ({ value, label: word('creatureType', value) }));
export const DAMAGE_OPTIONS = DAMAGE_TYPES.map((value) => ({ value, label: word('damageType', value) }));
export const ABILITY_OPTIONS = ABILITY_IDS.map((value) => ({ value, label: value.toUpperCase() }));

export const signedText = (n: number): string => (n < 0 ? String(n) : `+${n}`);
