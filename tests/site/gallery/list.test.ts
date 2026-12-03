// What a type's list shows besides its filters (docs/site.md#gallery): the count line, cells, a
// filter button's range, presets, the active filters bar's chips, Clear all, and adding many to the
// Collection.
import { describe, expect, it } from 'vitest';
import registryJson from '../../../config/types.json' with { type: 'json' };
import { galleryConfig, typeKey, type FilterDef, type Registry } from '../../../site/src/lib/gallery/config.ts';
import { activeChips, cell, clearAll, countLine, headerSort, narrowed, presetText, rangeText } from '../../../site/src/lib/gallery/list.ts';
import { parseQuery, typeConfig } from '../../../site/src/lib/gallery/state.ts';
import { addAllToCart, type CartStore } from '../../../site/src/lib/cart.ts';
import { ADD_LIMIT, addAllLabel, addedMessage } from '../../../site/src/lib/collection.ts';
import { record } from './helpers.ts';

const registry = registryJson as unknown as Registry;
const own = { 'dnd-5e-2024': registry['dnd-5e-2024']! };
const creatures = typeConfig(galleryConfig(own), typeKey('dnd-5e-2024', 'creature'));
const info = creatures.types.get('dnd-5e-2024/creature')!;
const CR: FilterDef = { path: 'stats.cr', label: 'CR', kind: 'range', format: 'cr', control: 'range' };

describe('the count line', () => {
  const all = [
    record({ id: 'a', author: 'publisher', source: 'SRD 5.2' }),
    record({ id: 'b', author: 'bardic-inspiration', source: "Bardic's Compendium of Test Fixtures" }),
    record({ id: 'c', author: 'bardic-inspiration', source: null }),
  ];
  it('reads every entry and its sources while the list shows them all, else the share shown', () => {
    expect(countLine('Creature', 'Creatures', 3, all, own)).toBe('3 creatures from 3 sources');
    expect(countLine('Creature', 'Creatures', 1, all, own)).toBe('1 of 3 creatures');
    expect(countLine('Creature', 'Creatures', 1, all.slice(0, 1), own)).toBe('1 creature from 1 source');
  });
});

describe('cells', () => {
  const column = (path: string) => info.columns.find((c) => c.path === path)!;
  it('read a missing value as missing, a number as numeric, and a true flag column as its letters', () => {
    expect(cell(column('stats.ac.value'), record({ id: 'x', facets: {} }))).toEqual({ kind: 'missing' });
    expect(cell(column('stats.ac.value'), record({ id: 'x', facets: { 'stats.ac.value': 17 } }))).toEqual({ kind: 'text', text: '17', numeric: true });
    const spell = galleryConfig(own).types.get('dnd-5e-2024/spell')!;
    const flags = spell.columns.find((c) => c.path === 'flags')!;
    expect(flags.label).toBe('C · R');
    expect(cell(flags, record({ id: 's', type: 'spell', facets: { 'stats.duration.concentration': true, 'stats.ritual': false } }))).toEqual({
      kind: 'flags',
      flags: [{ letter: 'C', label: 'Concentration' }],
    });
  });

  it('read a true boolean column as Yes, and a false one as missing', () => {
    const item = galleryConfig(own).types.get('dnd-5e-2024/item')!;
    const attunement = item.columns.find((c) => c.path === 'stats.attunement.required')!;
    expect(cell(attunement, record({ id: 'w', type: 'item', facets: { 'stats.attunement.required': true } }))).toEqual({ kind: 'text', text: 'Yes', numeric: false });
    expect(cell(attunement, record({ id: 'w', type: 'item', facets: { 'stats.attunement.required': false } }))).toEqual({ kind: 'missing' });
  });

  it('sort a header ascending, then descending', () => {
    expect(headerSort({ path: 'name', dir: 'asc' }, 'stats.cr')).toEqual({ path: 'stats.cr', dir: 'asc' });
    expect(headerSort({ path: 'stats.cr', dir: 'asc' }, 'stats.cr')).toEqual({ path: 'stats.cr', dir: 'desc' });
    expect(headerSort({ path: 'stats.cr', dir: 'desc' }, 'stats.cr')).toEqual({ path: 'stats.cr', dir: 'asc' });
  });
});

describe('ranges and presets', () => {
  it('read a range with an open end as "…"', () => {
    expect(rangeText(CR, 5, 10)).toBe('5–10');
    expect(rangeText(CR, 0.125, 1)).toBe('1/8–1');
    expect(rangeText(CR, 17, undefined)).toBe('17…');
    expect(rangeText(CR, undefined, 4)).toBe('…4');
    expect(rangeText(CR, 3, 3)).toBe('3');
  });

  it('read creature CR’s presets, the last open', () => {
    const cr = info.filters.find((f) => f.path === 'stats.cr')!;
    expect(cr.presets!.map((p) => presetText(cr, p))).toEqual(['0–1', '2–4', '5–10', '11–16', '17+']);
  });
});

describe('the active filters bar', () => {
  const rows = [record({ id: 'z', facets: { 'stats.creatureType': 'undead' } })];
  it('names the search, each value, a range, and Sources beyond the default', () => {
    const state = parseQuery('?q=drag&f.stats.cr=5..10&f.stats.creatureType=undead&f.author=publisher,homebrew', creatures);
    expect(activeChips(creatures, info.filters, state, rows).map((c) => c.label)).toEqual(['“drag”', 'Source: Official', 'Source: Homebrew', 'CR 5–10', 'Undead']);
    expect(narrowed(state)).toBe(true);
    expect(narrowed(parseQuery('', creatures))).toBe(false);
    expect(activeChips(creatures, info.filters, parseQuery('', creatures), rows)).toEqual([]);
  });

  it('reads a number under chips with its filter’s label', () => {
    const spells = typeConfig(galleryConfig(own), typeKey('dnd-5e-2024', 'spell'));
    const spellInfo = spells.types.get('dnd-5e-2024/spell')!;
    const rows = [record({ id: 'a', type: 'spell', facets: { 'stats.level': 1 } }), record({ id: 'b', type: 'spell', facets: { 'stats.level': 0 } })];
    expect(activeChips(spells, spellInfo.filters, parseQuery('?f.stats.level=1,0', spells), rows).map((c) => c.label)).toEqual(['Level 1', 'Cantrip']);
  });

  it('removes one value, and Clear all returns to a fresh list keeping the type and sort', () => {
    const state = parseQuery('?q=drag&sort=name:desc&f.stats.creatureType=undead,fiend', creatures);
    const [, undead] = activeChips(creatures, info.filters, state, rows);
    const after = undead!.remove(state);
    expect(after.filters.get('stats.creatureType')).toEqual({ kind: 'enum', values: ['fiend'] });
    const cleared = clearAll(state);
    expect(cleared.q).toBe('');
    expect(narrowed(cleared)).toBe(false);
    expect(cleared.sort).toEqual({ path: 'name', dir: 'desc' });
    expect(cleared.filters.get('type')).toEqual(state.filters.get('type'));
  });
});

describe('adding many to the Collection', () => {
  const store = (initial: string[] = []): CartStore & { value: string | null } => {
    const s = { value: JSON.stringify(initial) as string | null, getItem: () => s.value, setItem: (_: string, v: string) => void (s.value = v) };
    return s;
  };
  it('adds in the order given, skipping those already in, and counts what it added', () => {
    const s = store(['b']);
    expect(addAllToCart(['a', 'b', 'c'], s)).toBe(2);
    expect(JSON.parse(s.value!)).toEqual(['b', 'a', 'c']);
    expect(addAllToCart(['a'], s)).toBe(0);
  });

  it('says how many it added, and offers itself up to its limit', () => {
    expect(addedMessage(12)).toBe('Added 12 entries to your collection');
    expect(addedMessage(1)).toBe('Added 1 entry to your collection');
    expect(addAllLabel(12)).toBe('Add 12 to collection');
    expect(ADD_LIMIT).toBe(150);
  });
});
