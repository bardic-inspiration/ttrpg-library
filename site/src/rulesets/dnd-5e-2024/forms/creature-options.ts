// The vocabularies the creature sheet's pickers offer. The armor is the rules data's, which a test compares them with.
import type { Ability } from '#rulesets/dnd-5e-2024/types.ts';
import { name as word, titleCase } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

export const SIZES = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan'] as const;
export const CREATURE_TYPES = ['aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead'] as const;
export const ABILITY_IDS: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const DAMAGE_TYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'] as const;
export const SKILLS = ['acrobatics', 'animal-handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight-of-hand', 'stealth', 'survival'] as const;
export const CRS = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)];

/** The alignments of the SRD, and the two a creature prints in place of one. */
export const ALIGNMENTS = ['lawful good', 'neutral good', 'chaotic good', 'lawful neutral', 'neutral', 'chaotic neutral', 'lawful evil', 'neutral evil', 'chaotic evil', 'unaligned', 'any alignment'] as const;
/** What a creature's Armor Class note names: armor of the equipment rules, by group, and what stands in for armor. */
export const ARMOR = {
  'No armor worn': ['natural armor', 'mage armor'],
  'Light Armor': ['padded armor', 'leather armor', 'studded leather armor'],
  'Medium Armor': ['hide armor', 'chain shirt', 'scale mail', 'breastplate', 'half plate armor'],
  'Heavy Armor': ['ring mail', 'chain mail', 'splint armor', 'plate armor'],
} as const;
/** The dice damage rolls, smallest first. */
export const DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'] as const;

export const ALIGNMENT_OPTIONS = ALIGNMENTS.map((value) => ({ value, label: titleCase(value) }));
export const ARMOR_OPTIONS = Object.entries(ARMOR).map(([group, options]) => ({ group, options }));
export const SIZE_OPTIONS = SIZES.map((value) => ({ value, label: word('size', value) }));
export const TYPE_OPTIONS = CREATURE_TYPES.map((value) => ({ value, label: word('creatureType', value) }));
export const DAMAGE_OPTIONS = DAMAGE_TYPES.map((value) => ({ value, label: word('damageType', value) }));
export const ABILITY_OPTIONS = ABILITY_IDS.map((value) => ({ value, label: value.toUpperCase() }));

export const signedText = (n: number): string => (n < 0 ? String(n) : `+${n}`);
