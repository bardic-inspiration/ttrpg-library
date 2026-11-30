// Gallery URL state (docs/site.md#gallery "URL state").
import { beforeAll, describe, expect, it } from 'vitest';
import { galleryConfig, sortChoices, validSort, type GalleryConfig } from '../../../site/src/lib/gallery/config.ts';
import { parseQuery, toQuery } from '../../../site/src/lib/gallery/state.ts';
import { registry } from './helpers.ts';

let library: GalleryConfig;
beforeAll(async () => {
  library = galleryConfig(await registry());
});

describe('defaults', () => {
  it('each type keeps its default sort and its menu filters from the registry', () => {
    const creature = library.types.get('dnd-5e-2024/creature')!;
    expect(creature.defaultSort).toEqual({ path: 'stats.cr', dir: 'asc' });
    expect(creature.filters.map((f) => [f.path, f.label, f.control])).toEqual([
      ['stats.cr', 'CR', 'range'],
      ['stats.creatureType', 'Creature type', 'chips'],
      ['stats.size', 'Size', 'chips'],
      ['stats.immunities.damage', 'Damage immunities', 'combobox'],
      ['stats.immunities.conditions', 'Condition immunities', 'combobox'],
    ]);
    expect(library.types.get('dnd-5e-2024/module')!.filters.map((f) => [f.path, f.control])).toEqual([
      ['stats.length', 'chips'],
      ['stats.levels', 'range'],
    ]);
    expect(library.types.get('dnd-5e-2024/condition')!.filters).toEqual([]);
  });

  it('opens on the ruleset’s defaultType, else its first type', () => {
    expect(library.defaultType).toBe('dnd-5e-2024/creature');
    const reg = { r: { label: 'R', types: { b: { label: 'B', plural: 'Bs', template: 't', facets: [] }, a: { label: 'A', plural: 'As', template: 't', facets: [] } } } };
    expect(galleryConfig(reg).defaultType).toBe('r/b');
    expect(galleryConfig({ r: { ...reg.r, defaultType: 'a' } }).defaultType).toBe('r/a');
  });

  it('the Library sorts by name, with the ruleset, source, author, and type filters first', () => {
    expect(library.defaultSort).toEqual({ path: 'name', dir: 'asc' });
    expect(library.filters[0]).toMatchObject({ path: 'ruleset', labels: { 'dnd-5e-2024': 'D&D 5e' } });
    expect(library.filters[1]).toMatchObject({ path: 'source', label: 'Source', kind: 'enum' });
    expect(library.filters[2]).toMatchObject({ path: 'author', label: 'Author', kind: 'enum' });
    expect(library.filters[3]).toMatchObject({ path: 'type', labels: { 'dnd-5e-2024/creature': 'Creature', 'dnd-5e-2024/spell': 'Spell' } });
    expect(sortChoices(library).map((c) => c.path)).not.toEqual(expect.arrayContaining(['ruleset', 'source', 'author', 'type']));
  });
});

describe('parseQuery and toQuery', () => {
  it('reads the docs/site.md#gallery example and writes the same view back, filters in registry order', () => {
    const query = '?q=frost&sort=stats.cr:desc&f.stats.creatureType=dragon,fiend&f.stats.cr=2..8&f.type=creature';
    const state = parseQuery(query, library);
    expect(state.q).toBe('frost');
    expect(state.sort).toEqual({ path: 'stats.cr', dir: 'desc' });
    expect(state.filters.get('stats.creatureType')).toEqual({ kind: 'enum', values: ['dragon', 'fiend'] });
    expect(state.filters.get('stats.cr')).toEqual({ kind: 'range', min: 2, max: 8 });
    const written = toQuery(state, library);
    expect(written).toBe('?q=frost&sort=stats.cr:desc&f.type=dnd-5e-2024/creature&f.stats.cr=2..8&f.stats.creatureType=dragon,fiend');
    expect(parseQuery(written, library)).toEqual(state);
  });

  it('accepts ranges open on either side, and fractions', () => {
    expect(parseQuery('?f.stats.cr=..4', library).filters.get('stats.cr')).toEqual({ kind: 'range', max: 4 });
    expect(parseQuery('?f.stats.cr=0.125..', library).filters.get('stats.cr')).toEqual({ kind: 'range', min: 0.125 });
    expect(parseQuery('?f.stats.cr=1/8..1/2', library).filters.get('stats.cr')).toEqual({ kind: 'range', min: 0.125, max: 0.5 });
    expect([...parseQuery('?f.stats.cr=..', library).filters.keys()]).toEqual(['author', 'type']);
  });

  it('ignores unknown parameters, unknown paths, unknown sorts, and malformed values', () => {
    const state = parseQuery('?utm_source=x&f.stats.nope=1&f.stats.cr=a..b&sort=stats.nope:asc&f.tags.theme=fire&f.stats.cr=3..4..5', library);
    // Only the default ruleset set and the default type remain.
    expect([...state.filters.keys()]).toEqual(['author', 'type']);
    expect(state.sort).toEqual(library.defaultSort);
    expect(toQuery(state, library)).toBe('?f.type=dnd-5e-2024/creature');
  });

  it('case-folds enum values, so links differing only in case give one view', () => {
    const state = parseQuery('?f.stats.creatureType=FIEND,Fiend', library);
    expect(state.filters.get('stats.creatureType')).toEqual({ kind: 'enum', values: ['fiend'] });
  });

  it('URL-encodes keys and values, keeping commas inside a value apart from the separator', () => {
    const state = parseQuery('?f.stats.creatureType=Grey%2C%20Hawk,sea%20of%20%C3%A9toiles&q=ice+storm', library);
    expect(state.filters.get('stats.creatureType')).toEqual({ kind: 'enum', values: ['grey, hawk', 'sea of étoiles'] });
    expect(state.q).toBe('ice storm');
    expect(toQuery(state, library)).toBe('?q=ice%20storm&f.type=dnd-5e-2024/creature&f.stats.creatureType=grey%2C%20hawk,sea%20of%20%C3%A9toiles');
  });

  it('writes filters in the Library’s order, then the type’s menu order, and leaves out the default sort', () => {
    const state = parseQuery('?f.stats.size=medium&f.stats.cr=1..&f.type=creature&f.ruleset=dnd-5e-2024&sort=name:asc', library);
    expect(toQuery(state, library)).toBe('?f.ruleset=dnd-5e-2024&f.type=dnd-5e-2024/creature&f.stats.cr=1..&f.stats.size=medium');
  });

  it('reads the ruleset and type filters', () => {
    expect(parseQuery('?f.type=spell', library).filters.get('type')).toEqual({ kind: 'enum', values: ['dnd-5e-2024/spell'] });
    expect(parseQuery('?f.ruleset=DND-5e-2024', library).filters.get('ruleset')).toEqual({ kind: 'enum', values: ['dnd-5e-2024'] });
  });
});

describe('one type at a time (docs/site.md#gallery "URL state")', () => {
  const type = (query: string) => parseQuery(query, library).filters.get('type');

  it('reads the first type the Library has from a link naming several', () => {
    expect(type('?f.type=dnd-5e-2024/spell,dnd-5e-2024/creature')).toEqual({ kind: 'enum', values: ['dnd-5e-2024/spell'] });
    expect(type('?f.type=nope,feat&f.type=spell')).toEqual({ kind: 'enum', values: ['dnd-5e-2024/feat'] });
  });

  it('reads the default type from a link naming none, or none the Library has', () => {
    expect(type('')).toEqual({ kind: 'enum', values: ['dnd-5e-2024/creature'] });
    expect(type('?f.type=other-ruleset/spell,nope')).toEqual({ kind: 'enum', values: ['dnd-5e-2024/creature'] });
  });

  it('writes the type back in every URL', () => {
    expect(toQuery(parseQuery('', library), library)).toBe('?f.type=dnd-5e-2024/creature');
    expect(toQuery(parseQuery('?f.type=spell,creature&q=fire', library), library)).toBe('?q=fire&f.type=dnd-5e-2024/spell');
  });

  it('ignores filters on another type’s paths, and on facets its menu leaves out', () => {
    expect([...parseQuery('?f.type=spell&f.stats.cr=1..2&f.stats.school=evocation', library).filters.keys()]).toEqual(['author', 'type', 'stats.school']);
    expect([...parseQuery('?f.type=creature&f.stats.ac.value=10..', library).filters.keys()]).toEqual(['author', 'type']);
  });

  it('reads a path two types share by the active type’s control', () => {
    // Both spell level (range) and feat level (max) parse as ranges; a custom chips-on-range control parses numbers.
    expect(parseQuery('?f.type=spell&f.stats.level=1..3', library).filters.get('stats.level')).toEqual({ kind: 'range', min: 1, max: 3 });
    expect(parseQuery('?f.type=spell&f.stats.level=3', library).filters.has('stats.level')).toBe(false);
    expect(parseQuery('?f.type=feat&f.stats.level=..4', library).filters.get('stats.level')).toEqual({ kind: 'range', max: 4 });
    expect(parseQuery('?f.type=feat&f.stats.level=4', library).filters.has('stats.level')).toBe(false);
  });
});

describe('the ruleset set in the URL (#380)', () => {
  it('starts on the publisher’s entries, written as no parameter', () => {
    const state = parseQuery('', library);
    expect(state.filters.get('author')).toEqual({ kind: 'enum', values: ['publisher'] });
    expect(toQuery(state, library)).toBe('?f.type=dnd-5e-2024/creature');
    expect(toQuery(parseQuery('?f.type=spell', library), library)).toBe('?f.type=dnd-5e-2024/spell');
    expect(toQuery(parseQuery('?f.author=publisher&f.type=spell', library), library)).toBe('?f.type=dnd-5e-2024/spell');
  });

  it('takes the whole set from a query that names any of it, and writes a set other than the default', () => {
    const state = parseQuery('?f.source=srd%205.2', library);
    expect([...state.filters.keys()]).toEqual(['type', 'source']);
    expect(toQuery(state, library)).toBe('?f.source=srd%205.2&f.type=dnd-5e-2024/creature');
    expect(toQuery(parseQuery('?f.author=publisher,bardic-inspiration&f.type=spell', library), library)).toBe('?f.author=publisher,bardic-inspiration&f.type=dnd-5e-2024/spell');
    expect(toQuery(parseQuery('?f.ruleset=dnd-5e-2024&f.type=spell', library), library)).toBe('?f.ruleset=dnd-5e-2024&f.type=dnd-5e-2024/spell');
  });

  it('reads and writes an empty set as f.ruleset with no value', () => {
    const state = parseQuery('?f.ruleset=&f.type=spell', library);
    expect([...state.filters.keys()]).toEqual(['type']);
    expect(toQuery(state, library)).toBe('?f.ruleset=&f.type=dnd-5e-2024/spell');
  });
});

describe('sort choices follow the filters', () => {
  const enumFilter = (values: string[]) => ({ kind: 'enum' as const, values });
  const paths = (filters: Map<string, { kind: 'enum'; values: string[] }>) => sortChoices(library, filters).map((c) => c.path);
  const facetsOf = (type: string) => library.types.get(`dnd-5e-2024/${type}`)!.facets.map((f) => f.path);

  it('offers name, date added, and only the active type’s facets, in registry order', () => {
    expect(paths(new Map([['type', enumFilter(['dnd-5e-2024/spell'])]]))).toEqual(['name', 'createdAt', ...facetsOf('spell')]);
    expect(paths(new Map([['type', enumFilter(['dnd-5e-2024/spell'])]]))).not.toContain('stats.cr');
  });

  it('offers the default type’s facets when no type is set, and never a card-only one', () => {
    expect(paths(new Map())).toEqual(['name', 'createdAt', ...facetsOf('creature')]);
    const custom = galleryConfig({
      r: {
        label: 'R',
        types: {
          a: {
            label: 'A',
            plural: 'As',
            template: 't',
            facets: [{ path: 'stats.hidden', label: 'Hidden', kind: 'enum', cardOnly: true }],
          },
        },
      },
    });
    expect(sortChoices(custom, new Map([['type', enumFilter(['r/a'])]])).map((c) => c.path)).toEqual(['name', 'createdAt']);
  });

  it('falls back to the default sort when the filters no longer offer the chosen one', () => {
    const spells = new Map([['type', enumFilter(['dnd-5e-2024/spell'])]]);
    expect(validSort(library, { path: 'stats.cr', dir: 'desc' }, spells)).toEqual(library.defaultSort);
    expect(validSort(library, { path: 'stats.level', dir: 'desc' }, spells)).toEqual({ path: 'stats.level', dir: 'desc' });
  });

  it('ignores a sort in the URL the filters don’t offer, wherever the filters come in it', () => {
    expect(parseQuery('?sort=stats.cr:desc&f.type=spell', library).sort).toEqual(library.defaultSort);
    expect(parseQuery('?sort=stats.level:desc&sort=stats.cr:asc&f.type=spell', library).sort).toEqual({ path: 'stats.level', dir: 'desc' });
    expect(toQuery(parseQuery('?sort=stats.cr:desc&f.type=spell', library), library)).toBe('?f.type=dnd-5e-2024/spell');
  });
});
