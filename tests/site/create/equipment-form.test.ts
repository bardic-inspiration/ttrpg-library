// Equipment page form tests: model, group switching, controlOf, and sheet rendering.
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import type { EquipmentStats } from '#rulesets/dnd-5e-2024/types.ts';
import equipmentForm, {
  EQUIPMENT_LEAF_GROUPS,
  blankEquipment,
  changeGroup,
  controlOf,
  equipmentBlockForGroup,
} from '#site/rulesets/dnd-5e-2024/forms/equipment.ts';
import EquipmentSheet from '#site/rulesets/dnd-5e-2024/forms/equipment-sheet.tsx';
import type { Draft } from '#site/rulesets/dnd-5e-2024/forms/types.ts';

const renderSheet = (stats: EquipmentStats, name = 'Test Gear') => {
  const draft: Draft = { name, summary: '', stats, rest: {} };
  return renderToString(
    h(EquipmentSheet, {
      draft,
      onChange: () => {},
      focus: () => {},
      open: undefined,
    }),
  );
};

describe('equipment page form model', () => {
  it('lists all 14 leaf groups from equipment-groups.json', () => {
    expect(EQUIPMENT_LEAF_GROUPS.length).toBe(14);
    expect(EQUIPMENT_LEAF_GROUPS.map((g) => g.id)).toContain('simple-melee-weapons');
    expect(EQUIPMENT_LEAF_GROUPS.map((g) => g.id)).toContain('light-armor');
    expect(EQUIPMENT_LEAF_GROUPS.map((g) => g.id)).toContain('artisans-tools');
    expect(EQUIPMENT_LEAF_GROUPS.map((g) => g.id)).toContain('mounts-and-other-animals');
    expect(EQUIPMENT_LEAF_GROUPS.map((g) => g.id)).toContain('airborne-and-waterborne-vehicles');
    expect(EQUIPMENT_LEAF_GROUPS.map((g) => g.id)).toContain('adventuring-gear');
  });

  it('derives the category block from the ruleset equipment rules', () => {
    expect(equipmentBlockForGroup('martial-melee-weapons')).toBe('weapon');
    expect(equipmentBlockForGroup('heavy-armor')).toBe('armor');
    expect(equipmentBlockForGroup('shields')).toBe('armor');
    expect(equipmentBlockForGroup('artisans-tools')).toBe('tool');
    expect(equipmentBlockForGroup('mounts-and-other-animals')).toBe('mount');
    expect(equipmentBlockForGroup('airborne-and-waterborne-vehicles')).toBe('vehicle');
    expect(equipmentBlockForGroup('adventuring-gear')).toBeUndefined();
  });

  it('changing a weapon group to armor drops weapon and starts armor', () => {
    const weapon = changeGroup(blankEquipment(), 'martial-melee-weapons');
    expect(weapon.weapon).toBeDefined();
    expect(weapon.armor).toBeUndefined();

    const armor = changeGroup(weapon, 'medium-armor');
    expect(armor.group).toBe('medium-armor');
    expect(armor.weapon).toBeUndefined();
    expect(armor.armor).toEqual({ ac: 12, dex: true, dexMax: 2 });
  });

  it('keeps an existing block when switching between groups of the same category', () => {
    const sword = changeGroup(blankEquipment(), 'martial-melee-weapons');
    sword.weapon!.damage = { dice: '1d10', type: 'piercing' };
    const bow = changeGroup(sword, 'martial-ranged-weapons');
    expect(bow.weapon?.damage).toEqual({ dice: '1d10', type: 'piercing' });
  });

  it('starts armor again when the group moves to or from Shields, and keeps its AC between kinds of armor', () => {
    const plate: EquipmentStats = { ...changeGroup(blankEquipment(), 'heavy-armor'), armor: { ac: 18, strength: 15, stealthDisadvantage: true } };
    expect(changeGroup(plate, 'shields').armor).toEqual({ ac: 2 });
    expect(changeGroup(changeGroup(plate, 'shields'), 'heavy-armor').armor).toEqual({ ac: 14 });
    expect(changeGroup(plate, 'medium-armor').armor).toEqual({ ac: 18, strength: 15, stealthDisadvantage: true, dex: true, dexMax: 2 });
  });

  it('starts the appropriate block for every group kind', () => {
    expect(changeGroup(blankEquipment(), 'shields').armor).toEqual({ ac: 2 });
    expect(changeGroup(blankEquipment(), 'artisans-tools').tool).toBeDefined();
    expect(changeGroup(blankEquipment(), 'mounts-and-other-animals').mount).toBeDefined();
    expect(changeGroup(blankEquipment(), 'airborne-and-waterborne-vehicles').vehicle).toBeDefined();
    const gear = changeGroup(changeGroup(blankEquipment(), 'shields'), 'adventuring-gear');
    expect(gear.armor).toBeUndefined();
  });

  it('maps validator messages to control paths', () => {
    expect(controlOf('stats.group: required')).toBe('group');
    expect(controlOf('stats.cost.amount: must be >= 1')).toBe('cost.amount');
    expect(controlOf('stats.weapon.damage.dice: invalid')).toBe('weapon.damage.dice');
    expect(controlOf('stats.weapon.range.long: must be above normal')).toBe('weapon.range.long');
    expect(controlOf('stats.armor.dexMax: needs dex')).toBe('armor.dexMax');
    expect(controlOf('stats.tool.utilize: required')).toBe('tool.utilize');
    expect(controlOf('stats.mount.carryingCapacity: required')).toBe('mount.carryingCapacity');
    expect(controlOf('stats.vehicle.speedMph: required')).toBe('vehicle.speedMph');
    expect(controlOf('stats.variants[1].name: required')).toBe('variants.1.name');
    expect(controlOf('name: required')).toBe('name');
  });

  it('creates a valid blank draft and round-trips it', () => {
    const draft = equipmentForm.blank!();
    const entry = equipmentForm.toEntry(draft, {
      ruleset: 'dnd-5e-2024',
      type: 'equipment',
      id: 'test-gear',
      author: 'tester',
      meta: { createdAt: '2026-01-01', source: { kind: 'user' } },
    });
    expect(entry.stats).toEqual({ group: 'adventuring-gear', cost: { amount: 1, unit: 'gp' } });
  });
});

describe('EquipmentSheet rendering', () => {
  it('renders weapon lines for a weapon group', () => {
    const html = renderSheet(changeGroup(blankEquipment(), 'martial-melee-weapons'), 'Hooked Glaive');
    expect(html).toContain('Damage');
    expect(html).toContain('Properties');
    expect(html).toContain('Mastery');
    expect(html).not.toContain('Armor Class');
  });

  it('renders armor lines for armor and shields', () => {
    const armorHtml = renderSheet(changeGroup(blankEquipment(), 'medium-armor'), 'Chain Coat');
    expect(armorHtml).toContain('Armor Class');
    expect(armorHtml).toContain('Strength');
    expect(armorHtml).toContain('Stealth');

    const shieldHtml = renderSheet(changeGroup(blankEquipment(), 'shields'), 'Buckler');
    expect(shieldHtml).toContain('Armor Class');
    expect(shieldHtml).not.toContain('Stealth');
  });

  it('renders tool, mount, and vehicle lines for their groups', () => {
    const toolHtml = renderSheet(changeGroup(blankEquipment(), 'artisans-tools'), 'Lens Kit');
    expect(toolHtml).toContain('Ability');
    expect(toolHtml).toContain('Utilize');
    expect(toolHtml).toContain('Craft');

    const mountHtml = renderSheet(changeGroup(blankEquipment(), 'mounts-and-other-animals'), 'Mule');
    expect(mountHtml).toContain('Carrying Capacity');
    expect(mountHtml).not.toContain('<dt>Weight</dt>');

    const vehicleHtml = renderSheet(changeGroup(blankEquipment(), 'airborne-and-waterborne-vehicles'), 'Skiff');
    expect(vehicleHtml).toContain('Speed');
    expect(vehicleHtml).toContain('Crew');
    expect(vehicleHtml).toContain('Damage Threshold');
  });

  it('renders the variants table when variants are present', () => {
    const html = renderSheet({
      group: 'adventuring-gear',
      variants: [
        { name: 'Arrows', cost: { amount: 1, unit: 'gp' }, weight: 1, amount: 20, storage: 'Quiver' },
        { name: 'Bolts', cost: { amount: 1, unit: 'gp' }, weight: 1.5, amount: 20, storage: 'Case' },
      ],
    });
    expect(html).toContain('Variants');
    expect(html).toContain('Arrows');
    expect(html).toContain('Bolts');
    expect(html).not.toContain('<dt>Cost</dt>');
  });
});
