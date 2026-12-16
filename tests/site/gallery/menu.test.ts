// The Library's menu (docs/site/gallery.md#gallery "Filters"): the Type dropdown, Sources, and the active
// type's flat filters, on the spec cases, against the repo's own library.
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildIndex } from '#scripts/build-index/index.ts';
import { galleryConfig, type FacetData, type GalleryConfig, type LibraryRecord, type Registry } from '#site/lib/gallery/config.ts';
import { libraryFacetData } from '#site/lib/gallery/facet-data.ts';
import { libraryMenu, type FilterNode, type ValueNode } from '#site/lib/gallery/menu.ts';
import { parseQuery } from '#site/lib/gallery/state.ts';
import { rulesetRegistry } from '#site/lib/gallery/library-url.ts';
import { computeView } from '#site/lib/gallery/view.ts';
import { record, registry, whole } from './helpers.ts';

const ROOT = join(import.meta.dirname, '../../..');
let reg: Registry;
let data: FacetData;
let library: LibraryRecord[];
let home: GalleryConfig;

beforeAll(async () => {
  reg = await registry();
  data = libraryFacetData();
  const built = await buildIndex(join(ROOT, 'content'));
  expect(built.errors).toEqual([]);
  library = built.records;
  home = galleryConfig(rulesetRegistry(reg, 'dnd-5e-2024'), data);
}, 60_000);

const menuAt = (query: string, records = library, config = home) => libraryMenu(config, parseQuery(query, config), records);
const results = (query: string, records = library, config = home) => computeView(records, config, parseQuery(query, config)).results.map((r) => r.id);
const filter = (nodes: FilterNode[], label: string) => nodes.find((n) => n.def.label === label);
const valuesOf = (node: FilterNode | undefined): ValueNode[] => (node && 'values' in node ? node.values : []);
const labels = (node: FilterNode | undefined) => valuesOf(node).map((v) => v.label);

describe('the Type dropdown', () => {
  it('lists the types with entries by their plural label, in registry order, one of them active', () => {
    const { types } = menuAt('');
    const order = Object.values(reg['dnd-5e-2024']!.types).map((t) => t.plural);
    expect(types.map((t) => t.label)).toEqual(order.filter((label) => types.some((t) => t.label === label)));
    expect(types.filter((t) => t.selected).map((t) => t.label)).toEqual(['Creatures']);
  });

  it('counts each type under the search and Sources alone, so a name search shows which types hold matches', () => {
    const { types } = menuAt('?q=fire&f.type=creature&f.stats.cr=30..');
    const count = (label: string) => types.find((t) => t.label === label)?.count;
    const fire = (type: string) => library.filter((r) => r.type === type && /fire/i.test(r.name)).length;
    expect(count('Spells')).toBe(fire('spell'));
    expect(count('Spells')).toBeGreaterThan(0);
    expect(count('Creatures')).toBe(fire('creature'));
  });
});

describe('the active type’s filters (spec cases)', () => {
  it('finds creature/adult-red-dragon under CR 15–20 and Creature type › Dragon', () => {
    const query = '?f.type=creature&f.stats.cr=15..20&f.stats.creatureType=dragon';
    expect(results(query)).toContain('adult-red-dragon');
    const { filters } = menuAt(query);
    expect(filters.map((n) => [n.def.label, n.kind])).toEqual([
      ['CR', 'range'],
      ['Creature type', 'checkboxes'],
      ['Size', 'chips'],
      ['Damage immunities', 'combobox'],
      ['Condition immunities', 'combobox'],
      ['Rating', 'segmented'],
    ]);
    expect(valuesOf(filter(filters, 'Creature type')).find((v) => v.key === 'dragon')).toMatchObject({ label: 'Dragon', selected: true });
  });

  it('finds creature/lich through Condition immunities › Poisoned, its values named by their targets', () => {
    const immunities = filter(menuAt('?f.type=creature').filters, 'Condition immunities');
    expect(immunities?.kind).toBe('combobox');
    expect(labels(immunities).filter((l) => l.toLowerCase().startsWith('poi'))).toEqual(['Poisoned']);
    expect(results('?f.type=creature&f.stats.immunities.conditions=condition/poisoned')).toContain('lich');
  });

  it('finds spell/fireball under Level › 3 and School › Evocation, and spell/bless under Concentration', () => {
    const { filters } = menuAt('?f.type=spell');
    const level = filter(filters, 'Level');
    expect(level?.kind).toBe('chips');
    expect(labels(level).slice(0, 4)).toEqual(['Cantrip', '1', '2', '3']);
    expect(filter(filters, 'Concentration')).toMatchObject({ kind: 'toggle', value: { key: 'true', label: 'Concentration', selected: false } });
    expect(results('?f.type=spell&f.stats.level=3&f.stats.school=evocation')).toContain('fireball');
    expect(results('?f.type=spell&f.stats.level=3&f.stats.school=evocation')).not.toContain('bless');
    expect(results('?f.type=spell&f.stats.duration.concentration=true')).toContain('bless');
    expect(results('?f.type=spell&f.stats.duration.concentration=true')).not.toContain('fireball');
  });

  it('finds feat/alert under Category › Origin, with no other type’s values offered', () => {
    const category = filter(menuAt('?f.type=feat&f.stats.category=origin').filters, 'Category');
    expect(category?.kind).toBe('chips');
    expect(valuesOf(category).map((v) => v.key)).toEqual(expect.arrayContaining(['origin', 'general']));
    // An item's categories share the path but aren't offered.
    expect(valuesOf(category).map((v) => v.key)).not.toContain('wondrous-item');
    expect(results('?f.type=feat&f.stats.category=origin')).toContain('alert');
  });

  it('finds equipment/astronomers-tools under Group, its groups nested and open', () => {
    const group = filter(menuAt('?f.type=equipment').filters, 'Group');
    expect(group?.kind).toBe('checkboxes');
    const tools = valuesOf(group).find((v) => v.label === 'Tools');
    expect(tools?.children.length).toBeGreaterThan(0);
    const artisan = tools!.children.find((v) => v.key === 'artisans-tools');
    expect(artisan?.label).toBe("Artisan's Tools");
    expect(results('?f.type=equipment&f.ruleset=dnd-5e-2024&f.stats.group=tools')).toContain('astronomers-tools');
    expect(results('?f.type=equipment&f.ruleset=dnd-5e-2024&f.stats.group=other-tools')).toContain('astronomers-tools');
  });

  it('shows only Sources and Rating for module/library-anomalies, a type with no facet filters', () => {
    const menu = menuAt('?f.type=module&f.ruleset=dnd-5e-2024');
    expect(menu.filters.map((n) => n.def.label)).toEqual(['Rating']);
    expect(results('?f.type=module&f.ruleset=dnd-5e-2024')).toContain('library-anomalies');
  });

  it('opens an old link naming several types on the first, Spells', () => {
    const menu = menuAt('?f.type=dnd-5e-2024/spell,dnd-5e-2024/creature');
    expect(menu.types.find((t) => t.selected)?.label).toBe('Spells');
    const shown = computeView(library, home, parseQuery('?f.type=dnd-5e-2024/spell,dnd-5e-2024/creature', home)).results;
    expect(new Set(shown.map((r) => r.type))).toEqual(new Set(['spell']));
  });

  it('offers class Primary ability chips and Magic segmented filter over derived.casterType', () => {
    const { filters } = menuAt('?f.type=class');
    expect(filters.map((n) => [n.def.label, n.kind])).toEqual([
      ['Primary ability', 'chips'],
      ['Magic', 'segmented'],
    ]);
    const magic = filter(filters, 'Magic');
    expect(labels(magic)).toEqual(['Full', 'Half', 'Pact', 'None']);
    expect(results('?f.type=class&f.derived.casterType=pact')).toEqual(['warlock']);
    expect(results('?f.type=class&f.derived.casterType=none')).toEqual(expect.arrayContaining(['barbarian', 'fighter', 'monk', 'rogue']));
    const wizard = library.find((r) => r.type === 'class' && r.id === 'wizard')!;
    expect(wizard.facets['derived.casterType']).toBe('full');
    expect(wizard.facets['derived.subclassCount']).toBe(1);
  });
});

describe('each control', () => {
  const records = [
    record({ id: 'a', facets: { 'stats.cr': 5, 'stats.creatureType': 'dragon', 'stats.size': 'huge', 'stats.immunities.damage': ['fire'] } }),
    record({ id: 'b', facets: { 'stats.cr': 1, 'stats.creatureType': 'fiend', 'stats.size': 'small', 'stats.immunities.damage': ['fire', 'poison'] } }),
    record({ id: 'c', facets: { 'stats.cr': 9, 'stats.creatureType': 'dragon', 'stats.size': 'huge' } }),
  ];
  const at = (query: string) => menuAt(whole(query), records, galleryConfig(reg, data));

  it('chips: each value with its count under the other filters, in declared order', () => {
    const size = filter(at('?f.stats.creatureType=dragon').filters, 'Size');
    expect(valuesOf(size).map((v) => [v.label, v.count])).toEqual([
      ['Small', 0],
      ['Huge', 2],
    ]);
  });

  it('checkboxes: each value with its count, and a selected value no entry has kept so it can be cleared', () => {
    const type = filter(at('?f.stats.creatureType=celestial').filters, 'Creature type');
    expect(valuesOf(type).map((v) => [v.key, v.count, v.selected])).toEqual([
      ['celestial', 0, true],
      ['dragon', 2, false],
      ['fiend', 1, false],
    ]);
  });

  it('range: its bounds from the type’s entries', () => {
    expect(filter(at('').filters, 'CR')).toMatchObject({ kind: 'range', bounds: { min: 1, max: 9 } });
  });

  it('combobox: the values to choose from, with the chosen ones selected', () => {
    const damage = filter(at('?f.stats.immunities.damage=poison').filters, 'Damage immunities');
    expect(valuesOf(damage).map((v) => [v.label, v.selected])).toEqual([
      ['Fire', false],
      ['Poison', true],
    ]);
  });

  it('shows a filter only when some entry of the type has a value for it, or it’s active', () => {
    const bare = [record({ id: 'x', facets: { 'stats.cr': 1 } })];
    const config = galleryConfig(reg, data);
    expect(libraryMenu(config, parseQuery(whole(''), config), bare).filters.map((n) => n.def.label)).toEqual(['CR', 'Rating']);
    expect(libraryMenu(config, parseQuery(whole('?f.stats.size=tiny'), config), bare).filters.map((n) => n.def.label)).toEqual(['CR', 'Size', 'Rating']);
  });
});

describe('Sources (docs/site/gallery.md#gallery "Filters")', () => {
  const records = (): LibraryRecord[] => [
    record({ id: 'fireball', type: 'spell', source: 'SRD 5.2', author: 'publisher' }),
    record({ id: 'goblin', source: 'SRD 5.2', author: 'publisher' }),
    record({ id: 'frost-lance', type: 'spell', source: 'Ember Codex', author: 'bardic-inspiration' }),
    record({ id: 'cinder-hound', author: 'bardic-inspiration' }),
    record({ id: 'moss-imp', source: 'Moss Notes', author: 'someone' }),
  ];
  const ids = (query: string) => results(query, records(), galleryConfig(reg, data)).sort();
  const sources = (query: string) => menuAt(query, records(), galleryConfig(reg, data)).sources;

  it('starts on every entry, with Official and Homebrew checked', () => {
    expect(ids('')).toEqual(['cinder-hound', 'goblin', 'moss-imp']);
    expect(ids('?f.type=spell')).toEqual(['fireball', 'frost-lance']);
    expect(sources('').official).toMatchObject({ key: 'publisher', selected: true, count: 1 });
    expect(sources('').homebrew?.value).toMatchObject({ key: 'homebrew', selected: true, count: 2 });
  });

  it('puts the homebrew sources and authors under Homebrew, without the official ones', () => {
    const { homebrew } = sources('');
    expect(homebrew?.value).toMatchObject({ key: 'homebrew', count: 2 });
    expect(homebrew?.filters.map((n) => [n.def.label, n.kind])).toEqual([
      ['Source', 'checkboxes'],
      ['Author', 'checkboxes'],
    ]);
    expect(labels(homebrew?.filters[0])).toEqual(['Ember Codex', 'Moss Notes']);
    expect(valuesOf(homebrew?.filters[1]).map((v) => v.key)).toEqual(['bardic-inspiration', 'someone']);
  });

  it('adds each checked box’s entries, and the type narrows them', () => {
    expect(ids('?f.author=publisher,homebrew')).toEqual(['cinder-hound', 'goblin', 'moss-imp']);
    expect(ids('?f.author=homebrew&f.type=spell')).toEqual(['frost-lance']);
    expect(ids('?f.author=publisher&f.source=ember%20codex&f.type=spell')).toEqual(['fireball', 'frost-lance']);
    expect(ids('?f.ruleset=')).toEqual([]);
  });

  it('narrows the homebrew entries by a Source or Author value under Homebrew, which reads checked with one', () => {
    expect(ids('?f.author=publisher,homebrew&f.source=moss%20notes')).toEqual(['goblin', 'moss-imp']);
    expect(ids('?f.author=homebrew,bardic-inspiration')).toEqual(['cinder-hound']);
    expect(ids('?f.author=publisher')).toEqual(['goblin']);
    expect(sources('?f.author=publisher').homebrew?.value.selected).toBe(false);
    expect(sources('?f.author=bardic-inspiration').homebrew?.value.selected).toBe(true);
  });

  it('has no Homebrew when every entry is official', () => {
    const official = records().filter((r) => r.author === 'publisher');
    const config = galleryConfig(reg, data);
    expect(libraryMenu(config, parseQuery('', config), official).sources.homebrew).toBeUndefined();
  });
});
