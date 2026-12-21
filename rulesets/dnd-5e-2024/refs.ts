// Detail-page labels for references (docs/content-model.md#references, docs/rulesets.md#the-ruleset-module).

import type { RefLabels } from '../module.ts';

const CASTS: RefLabels = { forward: 'Casts', back: 'Cast by' };
const GEAR: RefLabels = { forward: 'Gear', back: 'Carried by' };
const IMMUNE: RefLabels = { forward: 'Immune to', back: 'Immune creatures' };
const BASE: RefLabels = { forward: 'Base item', back: 'Base of' };
const PROPERTIES: RefLabels = { forward: 'Properties', back: 'Weapons' };
const MASTERY: RefLabels = { forward: 'Mastery', back: 'Weapons' };
const GRANTS: RefLabels = { forward: 'Grants', back: 'Granted by' };
const TOOL: RefLabels = { forward: 'Tool proficiency', back: 'Backgrounds' };
const STARTING: RefLabels = { forward: 'Starting equipment', back: 'Starting equipment of' };
const SPELLS: RefLabels = { forward: 'Spells', back: 'Classes' };
const CLASSES: RefLabels = { forward: 'Classes', back: 'Spells' };
const SUBCLASS: RefLabels = { forward: 'Subclass of', back: 'Subclasses' };
const WITHIN: RefLabels = { forward: 'Within', back: 'Child maps' };
const INCLUDES: RefLabels = { forward: 'Includes', back: 'Appears in' };
const SET_IN: RefLabels = { forward: 'Set in', back: 'Set here' };
const CONTAINS: RefLabels = { forward: 'Contains', back: 'Part of' };
const REQUIRES: RefLabels = { forward: 'Requires', back: 'Required by' };
const AFFECTS: RefLabels = { forward: 'Affects', back: 'Affected by' };
const OTHER: RefLabels = { forward: 'References', back: 'Referenced by', generic: true };

/**
 * Spell lists are "Casts", creature gear is "Gear", condition immunities "Immune to", an item's base
 * "Base item", a weapon's properties and mastery "Properties" and "Mastery", a background's feat "Grants", its tool
 * "Tool proficiency", and its equipment "Starting equipment", as a class's is; a class's own spells
 * are "Spells", as a spell's classes are "Classes", a subclass's class "Subclass of", and a map's parent "Within". An encounter's parts are inventory
 * (docs/content-model.md#arrangements), "Includes" and "Appears in", apart from rules refs, and its map is "Set in"; a
 * module's parts are inventory too, but the arrangements it contains are "Contains" and "Part of"
 * (docs/rulesets/dnd-5e-2024.md#modules). Any other field gets a generic label.
 */
export function refLabels(type: string, path: string): RefLabels {
  if (path.startsWith('requires[')) return REQUIRES;
  if (type === 'creature' && path.startsWith('stats.spellcasting.')) return CASTS;
  if (type === 'creature' && path.startsWith('stats.gear[')) return GEAR;
  if (type === 'creature' && path.startsWith('stats.immunities.conditions[')) return IMMUNE;
  if (type === 'item' && /^stats\.spells\[\d+\]\.spell$/.test(path)) return CASTS;
  if (type === 'item' && path.startsWith('stats.baseItem.')) return BASE;
  if (type === 'equipment' && path.startsWith('stats.weapon.properties[')) return PROPERTIES;
  if (type === 'equipment' && path === 'stats.weapon.mastery') return MASTERY;
  if (type === 'background' && path === 'stats.feat') return GRANTS;
  if (type === 'background' && path === 'stats.tool') return TOOL;
  if (type === 'background' && /^stats\.equipment\[\d+\]\.items\[\d+\]$/.test(path)) return STARTING;
  if (type === 'class' && /^stats\.equipment\[\d+\]\.items\[\d+\]$/.test(path)) return STARTING;
  if (type === 'class' && path.startsWith('stats.spells[')) return SPELLS;
  if (type === 'subclass' && path === 'stats.class') return SUBCLASS;
  if (type === 'spell' && path.startsWith('stats.classes[')) return CLASSES;
  if (type === 'campaign') return path.startsWith('stats.chapters[') && path.includes('.modules[') ? CONTAINS : INCLUDES;
  if (type === 'map' && path === 'stats.within') return WITHIN;
  if (type === 'encounter' && path.startsWith('stats.parts[')) return INCLUDES;
  if (type === 'encounter' && path === 'stats.setIn') return SET_IN;
  if (type === 'module' && /^stats\.parts\[\d+\]\.arrangement$/.test(path)) return CONTAINS;
  if (type === 'module' && path.startsWith('stats.parts[')) return INCLUDES;
  if (type === 'variant-rule' && path.startsWith('stats.affects[')) return AFFECTS;
  if (type === 'variant-rule' && /^stats\.sections\[\d+\]\.entries\[\d+\]$/.test(path)) return INCLUDES;
  return OTHER;
}
