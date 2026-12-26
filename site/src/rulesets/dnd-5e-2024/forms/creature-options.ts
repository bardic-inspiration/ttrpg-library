// The vocabularies the creature sheet's pickers offer. The armor is the rules data's, which a test compares them with.
import type { Ability, Size } from '#rulesets/dnd-5e-2024/types.ts';
import { name as word, titleCase, valuesOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';

export const SIZES = valuesOf<Size>('size');
export const CREATURE_TYPES = valuesOf('creatureType');
export const ABILITY_IDS: readonly Ability[] = valuesOf<Ability>('ability');
export const DAMAGE_TYPES = valuesOf('damageType');
export const SKILLS = valuesOf('skill');
export const CRS = tables.challengeRatings.map((row) => row.cr);

/** The alignments of the SRD, and the two a creature prints in place of one. */
export const ALIGNMENTS = ['lawful good', 'neutral good', 'chaotic good', 'lawful neutral', 'neutral', 'chaotic neutral', 'lawful evil', 'neutral evil', 'chaotic evil', 'unaligned', 'any alignment'] as const;
/** What a creature's Armor Class note names: armor of the equipment rules, by group, and what stands in for armor. */
export const ARMOR = {
  'No armor worn': ['natural armor', 'mage armor'],
  'Light Armor': ['padded armor', 'leather armor', 'studded leather armor'],
  'Medium Armor': ['hide armor', 'chain shirt', 'scale mail', 'breastplate', 'half plate armor'],
  'Heavy Armor': ['ring mail', 'chain mail', 'splint armor', 'plate armor'],
} as const;

export const ALIGNMENT_OPTIONS = ALIGNMENTS.map((value) => ({ value, label: titleCase(value) }));
export const ARMOR_OPTIONS = Object.entries(ARMOR).map(([group, options]) => ({ group, options }));
export const SIZE_OPTIONS = SIZES.map((value) => ({ value, label: word('size', value) }));
/** The sizes as a creature's first size is picked, each with the hit die it sets. */
export const HIT_DIE_SIZE_OPTIONS = SIZE_OPTIONS.map(({ value, label }) => ({ value, label: `${label} (d${tables.sizes[value].hitDie})` }));
export const TYPE_OPTIONS = CREATURE_TYPES.map((value) => ({ value, label: word('creatureType', value) }));
export const DAMAGE_OPTIONS = DAMAGE_TYPES.map((value) => ({ value, label: word('damageType', value) }));
export const ABILITY_OPTIONS = ABILITY_IDS.map((value) => ({ value, label: word('ability', value) }));
