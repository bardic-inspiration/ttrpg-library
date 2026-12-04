// The search palette (docs/site.md#search-palette): ranking, grouping, empty-query state,
// deduplication of carded primitives, accent-insensitive matching, highlight ranges, and recent
// storage.
import { describe, expect, it } from 'vitest';
import type { LibraryRecord, Registry } from '../../site/src/lib/gallery/config.ts';
import {
  buildPaletteGroups,
  highlightMatch,
  isPaletteShortcut,
  MAX_PER_GROUP,
  MAX_RECENT,
  readRecent,
  recordRecent,
  type RulesIndexItem,
  type StorageLike,
} from '../../site/src/lib/palette.ts';

const registry: Registry = {
  'dnd-5e-2024': {
    label: 'D&D 5e',
    types: {
      condition: { label: 'Condition', plural: 'Conditions', template: 'condition-card', facets: [] },
      spell: { label: 'Spell', plural: 'Spells', template: 'spell-card', facets: [] },
      feat: { label: 'Feat', plural: 'Feats', template: 'feat-card', facets: [] },
      creature: { label: 'Creature', plural: 'Creatures', template: 'creature-card', facets: [] },
    },
  },
};

function makeRecord(overrides: Partial<LibraryRecord> & Pick<LibraryRecord, 'id' | 'type' | 'name'>): LibraryRecord {
  const ruleset = overrides.ruleset ?? 'dnd-5e-2024';
  return {
    ruleset,
    source: 'SRD 5.2',
    author: 'publisher',
    summary: `${overrides.name} summary.`,
    url: `/ttrpg-library/${ruleset}/${overrides.type}/${overrides.id}/`,
    image: null,
    diagram: null,
    facets: {},
    createdAt: '2026-01-01',
    refs: [],
    refBy: [],
    ...overrides,
  };
}

const entries: LibraryRecord[] = [
  makeRecord({
    id: 'grappled',
    type: 'condition',
    name: 'Grappled',
    summary: '',
    url: '/ttrpg-library/dnd-5e-2024/rules/conditions/#condition-grappled',
    createdAt: null,
  }),
  makeRecord({
    id: 'fading',
    type: 'condition',
    name: 'Fading',
    author: 'bardic-inspiration',
    source: null,
    summary: 'Slowly slipping from the Material Plane.',
  }),
  makeRecord({
    id: 'blinded',
    type: 'condition',
    name: 'Blinded',
    summary: '',
    url: '/ttrpg-library/dnd-5e-2024/rules/conditions/#condition-blinded',
    createdAt: null,
  }),
  makeRecord({ id: 'fireball', type: 'spell', name: 'Fireball' }),
  makeRecord({ id: 'fire-bolt', type: 'spell', name: 'Fire Bolt' }),
  makeRecord({ id: 'grappler', type: 'feat', name: 'Grappler' }),
  makeRecord({ id: 'aboleth', type: 'creature', name: 'Aboleth' }),
  makeRecord({ id: 'naive-mage', type: 'creature', name: 'Naïve Mage' }),
];

const rules: RulesIndexItem[] = [
  // Carded primitive duplicate — same URL as condition/grappled, should be deduplicated.
  { id: 'condition-grappled', page: 'conditions', pageTitle: 'Conditions', title: 'Grappled', html: '<p>Grappled text</p>' },
  { id: 'glossary-grappling', page: 'glossary', pageTitle: 'Glossary', title: 'Grappling', html: '<p>Grappling text</p>' },
  { id: 'glossary-attack', page: 'glossary', pageTitle: 'Glossary', title: 'Attack [Action]', html: '<p>Attack text</p>' },
  { id: 'glossary-disadvantage', page: 'glossary', pageTitle: 'Glossary', title: 'Disadvantage', html: '<p>Disadvantage text</p>' },
];

const opts = { base: '/ttrpg-library/', ruleset: 'dnd-5e-2024' };

describe('search palette ranking and grouping', () => {
  it('lists spell/fireball first under Spells for "fireb"', () => {
    const groups = buildPaletteGroups('fireb', entries, rules, registry, undefined, opts);
    expect(groups.map((g) => g.label)).toEqual(['Spells']);
    expect(groups[0]!.items.map((i) => i.name)).toEqual(['Fireball']);
    expect(groups[0]!.items[0]!.url).toBe('/ttrpg-library/dnd-5e-2024/spell/fireball/');
  });

  it('ranks "grap" as Grappled condition, then Grappling under Rules, then Grappler feat, with no duplicates or unrelated items', () => {
    const groups = buildPaletteGroups('grap', entries, rules, registry, undefined, opts);
    expect(groups.map((g) => g.label)).toEqual(['Conditions', 'Rules', 'Feats']);
    expect(groups[0]!.items.map((i) => i.name)).toEqual(['Grappled']);
    expect(groups[1]!.items.map((i) => i.name)).toEqual(['Grappling']);
    expect(groups[2]!.items.map((i) => i.name)).toEqual(['Grappler']);
  });

  it("searches only the page's ruleset, whose rules index it searches too", () => {
    const other = makeRecord({ ruleset: 'other-ruleset', id: 'fireball', type: 'spell', name: 'Fireball' });
    const groups = buildPaletteGroups('fireb', [...entries, other], rules, registry, undefined, opts);
    expect(groups.flatMap((g) => g.items.map((i) => i.url))).toEqual(['/ttrpg-library/dnd-5e-2024/spell/fireball/']);
  });

  it('finds homebrew condition/fading and points to its detail page', () => {
    const groups = buildPaletteGroups('fading', entries, rules, registry, undefined, opts);
    expect(groups.map((g) => g.label)).toEqual(['Conditions']);
    expect(groups[0]!.items[0]!.name).toBe('Fading');
    expect(groups[0]!.items[0]!.url).toBe('/ttrpg-library/dnd-5e-2024/condition/fading/');
  });

  it('matches ignoring case and accents, and treats bracketed rule tags as exact matches for their base title', () => {
    const naive = buildPaletteGroups('NAIVE', entries, rules, registry, undefined, opts);
    expect(naive[0]?.items[0]?.name).toBe('Naïve Mage');

    const attack = buildPaletteGroups('attack', entries, rules, registry, undefined, opts);
    expect(attack[0]?.label).toBe('Rules');
    expect(attack[0]?.items[0]?.name).toBe('Attack [Action]');
  });

  it('caps each group at MAX_PER_GROUP (6) results', () => {
    const many = Array.from({ length: 10 }, (_, i) => makeRecord({ id: `fire-${i}`, type: 'spell', name: `Fire Spell ${i}` }));
    const groups = buildPaletteGroups('fire', many, [], registry, undefined, opts);
    expect(groups[0]!.items).toHaveLength(MAX_PER_GROUP);
  });

  it('shows Recently viewed then Conditions on an empty query', () => {
    const groups = buildPaletteGroups('', entries, rules, registry, undefined, {
      ...opts,
      recent: ['dnd-5e-2024/spell/fireball', 'dnd-5e-2024/creature/aboleth', 'dnd-5e-2024/spell/deleted'],
    });
    expect(groups.map((g) => g.label)).toEqual(['Recently viewed', 'Conditions']);
    expect(groups[0]!.items.map((i) => i.name)).toEqual(['Fireball', 'Aboleth']);
    expect(groups[1]!.items.map((i) => i.name)).toEqual(['Blinded', 'Fading', 'Grappled']);
  });
});

describe('highlightMatch', () => {
  it('finds accent- and case-insensitive match spans in the original string', () => {
    expect(highlightMatch('Fireball', 'fireb')).toEqual({ before: '', match: 'Fireb', after: 'all' });
    expect(highlightMatch('Naïve Mage', 'naive')).toEqual({ before: '', match: 'Naïve', after: ' Mage' });
    expect(highlightMatch('Aboleth', 'zzz')).toBeNull();
  });
});

describe('recent storage', () => {
  it('deduplicates and caps recently viewed keys at MAX_RECENT (8)', () => {
    const map = new Map<string, string>();
    const store: StorageLike = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => map.set(k, v),
    };
    for (let i = 1; i <= 10; i++) recordRecent(`dnd-5e-2024/spell/s${i}`, store);
    recordRecent('dnd-5e-2024/spell/s5', store);
    const list = readRecent(store);
    expect(list).toHaveLength(MAX_RECENT);
    expect(list[0]).toBe('dnd-5e-2024/spell/s5');
    expect(list.filter((k) => k === 'dnd-5e-2024/spell/s5')).toHaveLength(1);
  });
});

describe('isPaletteShortcut', () => {
  it('recognizes Ctrl+K / Meta+K anywhere and / outside editable fields', () => {
    expect(isPaletteShortcut({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, target: null } as unknown as KeyboardEvent)).toBe(true);
    expect(isPaletteShortcut({ key: 'K', ctrlKey: false, metaKey: true, altKey: false, shiftKey: false, target: null } as unknown as KeyboardEvent)).toBe(true);
    expect(isPaletteShortcut({ key: '/', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: null } as unknown as KeyboardEvent)).toBe(true);
    expect(isPaletteShortcut({ key: 'a', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: null } as unknown as KeyboardEvent)).toBe(false);
  });
});
