// dnd-5e-2024 equipment (docs/rulesets/dnd-5e-2024.md#equipment): the SRD primitives and their pages, weapon and
// mastery properties, base items as links worded as the SRD prints them, custom equipment, and the checks.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { describe, expect, it } from 'vitest';
import { placeRules, rulePaths } from '#lib/rules.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import definition from '#rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };
import type { EquipmentStats, ItemStats } from '#rulesets/dnd-5e-2024/types.ts';
import { validateLibrary } from '#scripts/validate/index.ts';
import RulesPage from '#site/components/rules/RulesPage.astro';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { equipmentLines, numberText, propertiesText, variantsTable } from '#site/rulesets/dnd-5e-2024/lib/equipment.ts';
import { baseItemPhrase, subtitleLine } from '#site/rulesets/dnd-5e-2024/lib/item.ts';
import { toPlain } from '#lib/wording/phrase.ts';
import { loadLibrary, type Entry } from '#site/lib/data/library.ts';
import { baseLookup, rulesContext, rulesData } from '#site/lib/rules/data.ts';
import { listBlockConfig, listBlockItems } from '#site/lib/rules/list.ts';
import { FIXTURES, tempLibrary } from '#tests/support/helpers.ts';
import { textOf } from '#tests/support/library-fixtures.ts';
import { renderPreact } from '#tests/support/container.ts';

const ROOT = join(import.meta.dirname, '../../..');
const RULES = join(ROOT, 'rulesets/dnd-5e-2024/rules');
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const files: Record<string, unknown> = {};
for (const file of (await readdir(RULES, { recursive: true })).filter((f) => f.endsWith('.json'))) files[file] = await readJson(join(RULES, file));
const data = rulesData(definition, files);
const lookup = baseLookup([data]);
const stats = (id: string) => data.primitives.find((p) => p.type === 'equipment' && p.id === id)!.stats as unknown as EquipmentStats;
const item = async (id: string) => (await readJson(join(ROOT, 'content/dnd-5e-2024/item', `${id}.json`))) as Entry;
const render = async (component: any, props: Record<string, unknown>) => {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  return (await container.renderToString(component, { props })).replace(/ data-astro-cid-\w+/g, '');
};

describe('the SRD equipment', () => {
  it('is every weapon, armor, tool, piece of gear, mount, and vehicle, with the weapon and mastery properties', () => {
    const count = (type: string, category?: string) =>
      data.primitives.filter((p) => p.type === type && (!category || ruleset.derive(type, p.stats, data).category === category)).length;
    expect(count('equipment', 'weapons')).toBe(38);
    expect(count('equipment', 'armor')).toBe(13);
    expect(count('equipment', 'tools')).toBe(25);
    expect(count('equipment', 'adventuring-gear')).toBe(81);
    expect(count('equipment', 'mounts-and-vehicles')).toBe(23);
    expect(count('weapon-property')).toBe(10);
    expect(count('mastery-property')).toBe(8);
  });

  it('is placed on the Equipment page and one page per category, every primitive and group once', () => {
    expect(data.pages.map((p) => p.id)).toEqual(['glossary', 'conditions', 'equipment', 'weapons', 'armor', 'tools', 'adventuring-gear', 'mounts-and-vehicles']);
    const { pages, twice, unplaced } = placeRules(data);
    expect([twice, unplaced]).toEqual([[], []]);
    expect(pages.get('equipment/medium-armor')).toBe('armor');
    expect(pages.get('equipment/melee-weapons')).toBe('weapons');
    expect(pages.get('weapon-property/finesse')).toBe('weapons');
    expect(pages.get('equipment/saddle')).toBe('mounts-and-vehicles');
  });

  it('derives its category from its group, and its cost in gold pieces', () => {
    expect(ruleset.derive('equipment', stats('longsword'), data)).toEqual({ category: 'weapons', costGp: 15 });
    expect(ruleset.derive('equipment', stats('dart'), data)).toEqual({ category: 'weapons', costGp: 0.05 });
    expect(ruleset.derive('equipment', stats('ammunition'), data)).toEqual({ category: 'adventuring-gear' });
  });
});

describe('equipment lines in SRD 5.2 form', () => {
  it('word weapon properties with their range, ammunition, versatile damage, and notes', () => {
    expect(propertiesText(stats('heavy-crossbow').weapon!)).toBe(
      '{ref:weapon-property/ammunition} (Range 100/400; Bolt), {ref:weapon-property/heavy}, {ref:weapon-property/loading}, {ref:weapon-property/two-handed}',
    );
    expect(propertiesText(stats('spear').weapon!)).toBe('{ref:weapon-property/thrown} (Range 20/60), {ref:weapon-property/versatile} (1d8)');
    expect(propertiesText(stats('lance').weapon!)).toContain('{ref:weapon-property/two-handed} (unless mounted)');
    expect(propertiesText(stats('mace').weapon!)).toBe('—');
  });

  it('print armor, weights as fractions, and Varies for equipment with variants', () => {
    const line = (id: string, label: string) => equipmentLines(stats(id), id === 'shield').find((l) => l.label === label)?.value;
    expect(line('hide-armor', 'Armor Class')).toBe('12 + Dex modifier (max 2)');
    expect(line('plate-armor', 'Armor Class')).toBe('18');
    expect(line('plate-armor', 'Strength')).toBe('Str 15');
    expect(line('plate-armor', 'Cost')).toBe('1,500 GP');
    expect(line('shield', 'Armor Class')).toBe('+2');
    expect(line('dart', 'Weight')).toBe('1/4 lb.');
    expect(line('waterskin', 'Weight')).toBe('5 lb. (full)');
    expect(line('sling', 'Weight')).toBe('—');
    expect(line('holy-symbol', 'Cost')).toBe('Varies');
    expect(line('gaming-set', 'Weight')).toBe('—');
    expect(line('gaming-set', 'Variants')).toBe('Dice (1 SP), dragonchess (1 GP), playing cards (5 SP), three-dragon ante (1 GP)');
    expect(numberText(58.5)).toBe('58½');
    expect(numberText(0.5)).toBe('1/2');
  });

  it('table the variants of gear', () => {
    expect(variantsTable(stats('ammunition'))).toEqual({
      headers: ['Variant', 'Amount', 'Storage', 'Weight', 'Cost'],
      rows: [
        ['Arrows', '20', 'Quiver', '1 lb.', '1 GP'],
        ['Bolts', '20', 'Case', '1½ lb.', '1 GP'],
        ['Bullets, Firearm', '10', 'Pouch', '2 lb.', '3 GP'],
        ['Bullets, Sling', '20', 'Pouch', '1½ lb.', '4 CP'],
        ['Needles', '50', 'Pouch', '1 lb.', '1 GP'],
      ],
    });
  });
});

describe('the equipment pages', async () => {
  const all = loadLibrary([await item('adamantine-armor')], [data]);
  const ctx = rulesContext(data, all, [data]);
  const page = (id: string) => data.pages.find((p) => p.id === id)!;

  it('anchor every item and group of a category, and print armor by AC then cost', async () => {
    const html = await render(RulesPage, { ctx, page: page('armor') });
    for (const p of data.primitives.filter((p) => ['armor'].includes(ruleset.derive(p.type, p.stats, data).category as string))) {
      expect(html).toContain(`id="equipment-${p.id}"`);
    }
    // The armor reads as one table: each category is a delineator row, which a link to the category lands on.
    for (const g of ['armor', 'light-armor', 'medium-armor', 'heavy-armor', 'shields']) expect(html).toContain(`id="equipment-${g}"`);
    expect(html).toMatch(/<tr[^>]*id="equipment-light-armor"/);
    expect(html).toContain('data-table__divider');
    const order = ['hide-armor', 'chain-shirt', 'scale-mail', 'breastplate', 'half-plate-armor'].map((id) => html.indexOf(`id="equipment-${id}"`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(textOf(html)).toContain('Medium armor 5 minutes 1 minute');
  });

  it('show weapon properties and mastery properties, linked from each weapon', async () => {
    const html = await render(RulesPage, { ctx, page: page('weapons') });
    expect(html).toContain('id="weapon-property-finesse"');
    expect(html).toContain('id="mastery-property-vex"');
    expect(html).toMatch(/id="equipment-rapier"[\s\S]*href="\/dnd-5e-2024\/rules\/weapons\/#weapon-property-finesse">Finesse<\/a>/);
    expect(html).toMatch(/id="weapon-property-finesse"[\s\S]*Weapons[\s\S]*Dagger/);
    // Melee Weapons, a union, has no section; a link to it lands on Weapons.
    expect(html).not.toContain('id="equipment-melee-weapons"');
    expect(rulePaths(data).get('equipment/melee-weapons')).toBe('dnd-5e-2024/rules/weapons/#equipment-weapons');
  });
});

describe('the rules pages’ presentation', async () => {
  const all = loadLibrary([await item('adamantine-armor')], [data]);
  const ctx = rulesContext(data, all, [data]);
  const page = (id: string) => data.pages.find((p) => p.id === id)!;

  it('read a rules list as a throughline list, with its terms over their text', async () => {
    const html = await render(RulesPage, { ctx, page: page('weapons') });
    expect(html).toMatch(/<ul class="throughline">\s*<li><em><strong>Category\.<\/strong><\/em> Every weapon/);
  });

  it('keep the guide and group links to a flat list available before hydration', async () => {
    for (const [chapter, targets] of Object.entries({
      weapons: ['section-properties', 'section-mastery-properties', 'section-weapons', 'equipment-weapons', 'equipment-simple-weapons', 'equipment-martial-melee-weapons'],
      tools: ['section-tools', 'equipment-tools', 'equipment-artisans-tools', 'equipment-other-tools'],
      'adventuring-gear': ['section-adventuring-gear', 'equipment-adventuring-gear'],
    })) {
      const html = await render(RulesPage, { ctx, page: page(chapter) });
      for (const id of targets) expect(html.split(` id="${id}"`).length - 1, id).toBe(1);
    }
  });

  it('list the weapons as a selectable list with a preview, with no table', async () => {
    const html = await render(RulesPage, { ctx, page: page('weapons') });
    expect(html).toContain('rules-list-page');
    expect(html).not.toContain('<table');
    for (const id of ['greatsword', 'rapier', 'weapon-property-finesse']) expect(html).toContain(`id="${id.startsWith('weapon') ? id : `equipment-${id}`}"`);
  });

  it('put the armor’s donning and doffing in a table of its own, apart from the one armor table', async () => {
    const html = await render(RulesPage, { ctx, page: page('armor') });
    expect(html.match(/<table/g)).toHaveLength(2);
    expect(textOf(html)).toContain('Donning and Doffing How long it takes to don or doff armor depends on its category.');
    expect(html.indexOf('Donning and Doffing')).toBeLessThan(html.indexOf('id="equipment-armor"'));
  });

  it('show magic items as a timeline of dots and crafting as numbered steps', async () => {
    const html = await render(RulesPage, { ctx, page: page('equipment') });
    const magic = html.slice(html.indexOf('id="section-magic-items"'), html.indexOf('id="section-crafting-nonmagical-items"'));
    expect(magic).toContain('feature-timeline');
    expect(magic).not.toContain('feature-medal');
    const crafting = html.slice(html.indexOf('id="section-crafting-nonmagical-items"'), html.indexOf('id="section-brewing-potions-of-healing"'));
    expect(crafting.match(/class="[^"]*feature-timeline__item/g)).toHaveLength(3);
    expect(textOf(crafting)).toMatch(/1\s*Tools[\s\S]*2\s*Raw Materials[\s\S]*3\s*Time/);
  });

  it('put each lifestyle in a table row with its food and drink prices, and the food and drink prices alone in their table', async () => {
    const html = await render(RulesPage, { ctx, page: page('equipment') });
    expect(textOf(html)).toContain('Lifestyle Cost Inn Stay Meal Description Wretched Free');
    expect(textOf(html)).toContain('Item Cost Ale (mug) 4 CP Bread (loaf) 2 CP Cheese (wedge) 1 SP Wine, Common (bottle) 2 SP Wine, Fine (bottle) 10 GP');
  });
});

describe('base items (docs/rulesets/dnd-5e-2024.md#items)', () => {
  // One item per base item the SRD prints, with the words it prints.
  const SRD: [string, string][] = [
    ['ammunition-1-2-or-3', 'Any Ammunition'],
    ['armor-1-2-or-3', 'Any Light, Medium, or Heavy'],
    ['adamantine-armor', 'Any Medium or Heavy, Except Hide Armor'],
    ['defender', 'Any Melee Weapon'],
    ['dragon-slayer', 'Any Simple or Martial'],
    ['berserker-axe', 'Battleaxe, Greataxe, or Halberd'],
    ['elven-chain', 'Chain Mail or Chain Shirt'],
    ['dagger-of-venom', 'Dagger'],
    ['luck-blade', 'Glaive, Greatsword, Longsword, Rapier, Scimitar, Sickle, or Shortsword'],
    ['frost-brand', 'Glaive, Greatsword, Longsword, Rapier, Scimitar, or Shortsword'],
    ['sword-of-sharpness', 'Glaive, Greatsword, Longsword, or Scimitar'],
    ['dancing-sword', 'Greatsword, Longsword, Rapier, Scimitar, or Shortsword'],
    ['dwarven-plate', 'Half Plate Armor or Plate Armor'],
    ['javelin-of-lightning', 'Javelin'],
    ['oathbow', 'Longbow or Shortbow'],
    ['sun-blade', 'Longsword'],
    ['mace-of-disruption', 'Mace'],
    ['hammer-of-thunderbolts', 'Maul or Warhammer'],
    ['armor-of-invulnerability', 'Plate Armor'],
    ['dragon-scale-mail', 'Scale Mail'],
    ['scimitar-of-speed', 'Scimitar'],
    ['animated-shield', 'Shield'],
    ['glamoured-studded-leather', 'Studded Leather Armor'],
    ['trident-of-fish-command', 'Trident'],
    ['dwarven-thrower', 'Warhammer'],
  ];

  it.each(SRD)('%s reads "%s" word for word', async (id, words) => {
    const s = (await item(id)).stats as ItemStats;
    expect(toPlain(baseItemPhrase(s.baseItem!, lookup))).toBe(words);
  });

  it('links each qualifier and name, and leaves "Any", "or", and "Except" plain (item/adamantine-armor)', async () => {
    const s = (await item('adamantine-armor')).stats as ItemStats;
    expect(baseItemPhrase(s.baseItem!, lookup)).toEqual([
      { text: 'Any ' },
      { ref: 'equipment/medium-armor', text: 'Medium' },
      { text: ' or ' },
      { ref: 'equipment/heavy-armor', text: 'Heavy' },
      { text: ', Except ' },
      { ref: 'equipment/hide-armor', text: 'Hide Armor' },
    ]);
    expect(subtitleLine(s, lookup)).toBe('Armor (Any Medium or Heavy, Except Hide Armor), Uncommon');
    expect(subtitleLine(s, lookup, ['stats.rarity'])).toBe('Armor (Any Medium or Heavy, Except Hide Armor)');
  });

  it('render as links on the item card (item/dragon-slayer)', async () => {
    const entry = await item('dragon-slayer');
    const [loaded] = loadLibrary([entry], [data]);
    const ctx = rulesContext(data, [loaded!], [data]);
    const html = await render(EntryTemplate, { entry, derived: loaded!.derived, names: ctx.names, paths: ctx.paths });
    expect(textOf(html)).toContain('Weapon (Any Simple or Martial), Rare');
    expect(html).toContain('<a class="ref-link" href="/dnd-5e-2024/rules/weapons/#equipment-simple-weapons">Simple</a>');
  });

  it('check what each list may name', async () => {
    const wand = await readJson(join(FIXTURES, 'library/valid/dnd-5e-2024/item/wand-of-frost-lances.json'));
    const base = (baseItem: unknown, i: number) => ({ ...wand, id: `wand-${'abcde'[i]}`, name: `Wand ${'ABCDE'[i]}`, stats: { ...wand.stats, category: 'weapon', baseItem } });
    const cases = [
      { oneOf: [{ ref: 'equipment/martial-weapons' }] },
      { any: [{ ref: 'equipment/longsword' }] },
      { any: [{ ref: 'equipment/light-armor' }], except: [{ ref: 'equipment/plate-armor' }] },
      { any: [{ ref: 'equipment/light-armor' }], oneOf: [{ ref: 'equipment/dagger' }] },
      { oneOf: [{ ref: 'spell/frost-lance' }] },
    ];
    const { content } = await tempLibrary([await readJson(join(FIXTURES, 'library/valid/dnd-5e-2024/spell/frost-lance.json')), ...cases.map(base)]);
    const messages = (await validateLibrary(content)).errors.map((e) => e.message);
    expect(messages).toContain('stats.baseItem.oneOf[0]: equipment/martial-weapons is a group; name groups under "any"');
    expect(messages).toContain('stats.baseItem.any[0]: equipment/longsword is one item; "any" names groups or items with variants, and "oneOf" names items');
    expect(messages).toContain('stats.baseItem.except[0]: equipment/plate-armor isn\'t in any of the groups "any" names');
    expect(messages).toContain('stats.baseItem: must match exactly one schema in oneOf');
    expect(messages).toContain('stats.baseItem.oneOf[0].ref: must match pattern "^equipment/[a-z0-9]+(-[a-z0-9]+)*$"');
  });
});

describe('custom equipment', () => {
  it('validates as an extension and renders as a card', async () => {
    const net = await readJson(join(FIXTURES, 'equipment/tidewater-net.json'));
    const { content } = await tempLibrary([net]);
    const result = await validateLibrary(content);
    expect(result.errors).toEqual([]);
    expect(result.entries[0]!.derived).toEqual({ category: 'adventuring-gear', costGp: 3 });
    const [loaded] = loadLibrary([net], [data]);
    const ctx = rulesContext(data, [loaded!], [data]);
    const html = await render(EntryTemplate, { entry: net, derived: loaded!.derived, names: ctx.names, paths: ctx.paths });
    expect(textOf(html)).toContain('Tidewater Net Adventuring Gear');
    expect(html).toContain('href="/dnd-5e-2024/rules/conditions/#condition-restrained">Restrained</a>');
    expect(textOf(html)).toContain('Cost 3 GP');
  });
});

describe('the weapons list', async () => {
  const srd = ['luck-blade', 'vorpal-sword', 'dancing-sword', 'frost-brand', 'sword-of-sharpness', 'sword-of-wounding', 'flame-tongue', 'dagger-of-venom', 'weapon-1-2-or-3'];
  const all = loadLibrary([...(await Promise.all([...srd, 'dawnforged-longsword'].map(item)))], [data]);
  const ctx = rulesContext(data, all, [data]);
  const block = { kind: 'group', group: 'equipment/weapons', view: 'list' } as const;
  const items = listBlockItems(ctx, block);
  const weapon = (id: string) => items.find((i) => i.id === id)!;

  it('has a row for every weapon, in name order', () => {
    expect(items).toHaveLength(38);
    expect(items.map((i) => i.name)).toEqual([...items.map((i) => i.name)].sort((a, b) => a.localeCompare(b)));
    expect(listBlockConfig(ctx, block)).toMatchObject({ type: 'equipment', noun: 'weapon', heading: { title: 'Weapons' } });
  });

  it('sums a weapon up as its category, melee or ranged, the SRD’s hand property, and its damage', () => {
    expect(weapon('longsword').summary).toBe('1d8 Slashing · Martial · Melee · Versatile');
    expect(weapon('greatsword').summary).toBe('2d6 Slashing · Martial · Melee · Two-Handed');
    expect(weapon('mace').summary).toBe('1d6 Bludgeoning · Simple · Melee');
    expect(weapon('shortbow').summary).toBe('1d6 Piercing · Simple · Ranged · Two-Handed');
    expect(weapon('blowgun').summary).toBe('1 Piercing · Martial · Ranged');
  });

  it('draws each die of a roll as its own icon in the row', () => {
    expect(weapon('greatsword').summaryHtml!.match(/class="die"/g)).toHaveLength(2);
    expect(weapon('greatsword').summaryHtml).not.toContain('2d6');
  });

  it('gives the preview its facts, each property’s rules with its detail, and its mastery', () => {
    const text = weapon('longbow').bodyHtml.map(textOf).join('\n');
    expect(text).toContain('Cost. 50 GP');
    expect(text).toContain('Ammunition (Range 150/600; Arrow).');
    expect(text).toContain('Mastery: Slow.');
    expect(weapon('club').bodyHtml.map(textOf).join('\n')).not.toContain('Versatile');
  });

  it('lists SRD magic items by their base item, the weapon’s own before any weapon of a kind, each by rarity', () => {
    const entries = weapon('longsword').related!.buckets[0]!.entries;
    expect(weapon('longsword').related!.title).toBe('Magic Longswords:');
    expect(entries.map((e) => [e.name, e.rarity])).toEqual([
      ['Luck Blade', 'legendary'],
      ['Vorpal Sword', 'legendary'],
      ['Dancing Sword', 'very-rare'],
      ['Frost Brand', 'very-rare'],
      ['Sword of Sharpness', 'very-rare'],
    ]);
    expect(entries.every((e) => e.official)).toBe(true);
    const dagger = weapon('dagger').related!.buckets[0]!.entries.map((e) => e.name);
    expect(dagger[0]).toBe('Dagger of Venom');
    expect(dagger).toContain('Flame Tongue');
    expect(dagger).toContain('Weapon, +1, +2, or +3');
  });

  it('names no weapon’s magic items from outside the SRD', () => {
    expect(items.flatMap((i) => i.related?.buckets.flatMap((b) => b.entries) ?? []).map((e) => e.name)).not.toContain('Dawnforged Longsword');
  });
});
