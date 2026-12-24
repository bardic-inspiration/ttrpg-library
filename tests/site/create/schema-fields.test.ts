// Each create form copies a draft's properties from lists it keeps (docs/site/create.md#form-modules), so a property a
// schema gains and its list lacks would be dropped on save. Every list is compared with the part of the schema it copies.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const SCHEMAS = join(ROOT, 'rulesets/dnd-5e-2024/schemas');
const FORMS = join(ROOT, 'site/src/rulesets/dnd-5e-2024/forms');

/** Every list's export, as `<form file>.<name>`. */
const lists = new Map<string, readonly string[]>(
  (
    await Promise.all(
      readdirSync(FORMS)
        .filter((file) => file.endsWith('.ts'))
        .map(async (file) => {
          const module = (await import(pathToFileURL(join(FORMS, file)).href)) as Record<string, unknown>;
          return Object.entries(module)
            .filter(([name]) => name.endsWith('_FIELDS'))
            .map(([name, list]) => [`${file.slice(0, -3)}.${name}`, list as readonly string[]] as const);
        }),
    )
  ).flat(),
);

/** The names of the properties at `pointer` (`<schema>#/a/b`); a list of choices gives every choice's. */
function properties(pointer: string): string[] {
  const [name, path = ''] = pointer.split('#/');
  let at: unknown = JSON.parse(readFileSync(join(SCHEMAS, `${name}.schema.json`), 'utf8'));
  for (const key of path.split('/').filter(Boolean)) at = (at as Record<string, unknown>)[key];
  const choices = (Array.isArray(at) ? at : [at]) as { properties: object }[];
  return [...new Set(choices.flatMap((choice) => Object.keys(choice.properties)))].sort();
}

const STARTING = 'common#/$defs/StartingEquipment/items';

/** What each list copies. */
const COPIES: Record<string, string | string[]> = {
  'background.BACKGROUND_FIELDS': 'background',
  'background.BACKGROUND_FEAT_FIELDS': 'common#/$defs/FeatRef',
  'background.BACKGROUND_TOOL_FIELDS': 'background#/properties/tool',
  'background.STARTING_OPTION_FIELDS': STARTING,
  'background.STARTING_ITEM_FIELDS': `${STARTING}/properties/items/items/anyOf/0`,
  'class.CLASS_FIELDS': 'class',
  'class.PRIMARY_ABILITY_FIELDS': 'class#/properties/primaryAbility',
  'class.SKILLS_FIELDS': 'class#/properties/skills',
  'class.COLUMN_FIELDS': 'class#/properties/columns/items',
  'class.SPELLCASTING_FIELDS': 'class#/properties/spellcasting',
  'class.REF_FIELDS': ['common#/$defs/ClassFeatureRef', 'common#/$defs/ClassOptionRef', 'common#/$defs/SpellRef'],
  'class-feature.CLASS_FEATURE_FIELDS': 'class-feature',
  'class-option.CLASS_OPTION_FIELDS': 'class-option',
  'class-option.OPTION_LIST_FIELDS': 'class#/properties/optionLists/items',
  'condition.CONDITION_FIELDS': 'condition',
  'condition.CONDITION_EFFECT_FIELDS': 'condition#/properties/effects/items',
  'creature.CREATURE_FIELDS': 'creature',
  'creature.ACTION_FIELDS': 'creature#/$defs/Action',
  'equipment.EQUIPMENT_FIELDS': 'equipment',
  'equipment.COST_FIELDS': 'equipment#/$defs/Cost',
  'equipment.VARIANT_FIELDS': 'equipment#/properties/variants/items',
  'equipment.WEAPON_FIELDS': 'equipment#/properties/weapon',
  'equipment.WEAPON_DAMAGE_FIELDS': 'equipment#/properties/weapon/properties/damage',
  'equipment.WEAPON_RANGE_FIELDS': 'equipment#/properties/weapon/properties/range',
  'equipment.REF_FIELDS': ['common#/$defs/WeaponPropertyRef', 'common#/$defs/MasteryPropertyRef'],
  'equipment.ARMOR_FIELDS': 'equipment#/properties/armor',
  'equipment.TOOL_FIELDS': 'equipment#/properties/tool',
  'equipment.MOUNT_FIELDS': 'equipment#/properties/mount',
  'equipment.VEHICLE_FIELDS': 'equipment#/properties/vehicle',
  'feat.FEAT_FIELDS': 'feat',
  'feat.FEAT_BENEFIT_FIELDS': 'feat#/properties/benefits/items',
  'feat.FEAT_REQUIRES_FIELDS': 'feat#/properties/requires',
  'item.ITEM_FIELDS': 'item',
  'item.BASE_ITEM_FIELDS': 'item#/properties/baseItem',
  'item.REF_FIELDS': 'common#/$defs/EquipmentRef',
  'item.VARIANT_FIELDS': 'item#/properties/rarityVariants/items',
  'item.ATTUNEMENT_FIELDS': 'item#/properties/attunement',
  'item.CHARGES_FIELDS': 'item#/properties/charges',
  'item.ITEM_SPELL_FIELDS': 'item#/properties/spells/items',
  'item.MODIFIER_FIELDS': 'common#/$defs/ItemModifier/oneOf',
  'species.SPECIES_FIELDS': 'species',
  'species.SPECIES_SIZE_FIELDS': 'species#/properties/sizes/items',
  'species.SPECIES_TRAIT_REF_FIELDS': 'common#/$defs/SpeciesTraitRef',
  'species.SPECIES_TRAIT_FIELDS': 'species-trait',
  'spell.SPELL_FIELDS': 'spell',
  'stat-block.STAT_BLOCK_FIELDS': 'common#/$defs/StatBlock',
  'stat-block.STAT_BLOCK_ITEM_FIELDS': 'common#/$defs/StatBlockItem',
  'subclass.SUBCLASS_FIELDS': 'subclass',
  'subclass.REF_FIELDS': ['common#/$defs/ClassRef', 'common#/$defs/ClassFeatureRef'],
};

describe('the property lists the forms copy by', () => {
  it('are each compared with a schema', () => {
    expect([...lists.keys()].sort()).toEqual(Object.keys(COPIES).sort());
  });

  it.each(Object.entries(COPIES))('%s names every property of %s', (name, pointers) => {
    for (const pointer of [pointers].flat()) {
      const schema = pointer.includes('#/') ? pointer : `${pointer}#/`;
      expect([...(lists.get(name) ?? [])].sort(), pointer).toEqual(properties(schema));
    }
  });
});
