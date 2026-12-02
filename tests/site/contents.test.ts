// The contents sidebar's data (docs/site.md#contents-sidebar): the registry's `chapters` groups,
// the "More" group for types no group names, the sources and their order, and the current link.
import { describe, expect, it } from 'vitest';
import registryJson from '../../config/types.json' with { type: 'json' };
import type { Registry } from '../../site/src/lib/gallery/config.ts';
import { MORE, UNCOLLECTED, chapterGroups, currentLink, rulesetHeading, sourceKey, sourceList, type ContentsRecord } from '../../site/src/lib/contents.ts';
import { loadContents } from '../../site/src/lib/contents-load.ts';

const registry = registryJson as unknown as Registry;
const type = (plural: string) => ({ label: plural, plural, template: 'generic', guideline: '', facets: [], cardFields: [], defaultSort: 'name:asc' });
const fixture: Registry = {
  test: {
    label: 'Test',
    chapters: [
      { label: 'Monsters', types: ['creature', 'spell'] },
      { label: 'Empty', types: ['item'] },
    ],
    types: { creature: type('Creatures'), spell: type('Spells'), item: type('Items'), condition: type('Conditions'), feat: type('Feats') },
  },
} as unknown as Registry;
const rec = (type: string, author = 'publisher', source?: string): ContentsRecord => ({ ruleset: 'test', type, author, ...(source && { source }) });

describe('the registry’s chapters (docs/site.md#type-registry)', () => {
  it.each(Object.keys(registry))('%s names only its own types, each once', (ruleset) => {
    const config = registry[ruleset]!;
    const named = (config.chapters ?? []).flatMap((group) => group.types);
    expect(named.filter((t) => !Object.hasOwn(config.types, t))).toEqual([]);
    expect(new Set(named).size).toBe(named.length);
  });

  it.each(Object.keys(registry))('%s shows every type with entries in exactly one group', (ruleset) => {
    const { groups } = loadContents(registry, ruleset);
    const shown = groups.flatMap((group) => group.chapters.map((c) => c.type));
    expect(new Set(shown).size).toBe(shown.length);
    expect(shown.length).toBeGreaterThan(0);
    // dnd-5e-2024's conditions are in no group, so they show under More.
    if (ruleset === 'dnd-5e-2024') expect(groups.at(-1)).toMatchObject({ label: MORE, chapters: [{ type: 'condition', plural: 'Conditions' }] });
  });
});

describe('chapterGroups', () => {
  it('puts each type with entries under its group, in the group’s order, and the rest under More in registry order', () => {
    const groups = chapterGroups(fixture, 'test', [rec('spell'), rec('creature'), rec('creature'), rec('feat'), rec('condition', 'someone')]);
    expect(groups).toEqual([
      { label: 'Monsters', chapters: [{ type: 'creature', plural: 'Creatures', count: 2 }, { type: 'spell', plural: 'Spells', count: 1 }] },
      { label: MORE, chapters: [{ type: 'condition', plural: 'Conditions', count: 1 }, { type: 'feat', plural: 'Feats', count: 1 }] },
    ]);
  });

  it('counts every source, ignores other rulesets and unregistered types, and shows a ruleset with no chapters under More alone', () => {
    const groups = chapterGroups({ test: { ...fixture.test!, chapters: undefined } } as Registry, 'test', [
      rec('creature', 'someone', 'A Book'),
      rec('creature'),
      rec('class-feature'),
      { ...rec('creature'), ruleset: 'other' },
    ]);
    expect(groups).toEqual([{ label: MORE, chapters: [{ type: 'creature', plural: 'Creatures', count: 2 }] }]);
    expect(chapterGroups(fixture, 'missing', [rec('creature')])).toEqual([]);
  });
});

describe('sourceList', () => {
  it('lists each source official first, then by count, an entry with no source under Uncollected homebrew by its author, or under the ruleset by its publisher', () => {
    const sources = sourceList(fixture, 'test', 'The Publisher', [
      rec('creature', 'publisher', 'SRD'),
      rec('condition'),
      rec('condition'),
      rec('creature', 'ann', 'Ann’s Book'),
      rec('creature', 'ann'),
      rec('spell', 'ann'),
      rec('spell', 'bo'),
      rec('class-feature', 'bo'),
    ]);
    expect(sources.map(({ key: _, ...source }) => source)).toEqual([
      { name: 'Test', slug: 'test', official: true, author: 'The Publisher', count: 2, types: { condition: 2 } },
      { name: 'SRD', source: 'SRD', slug: 'srd', official: true, author: 'The Publisher', count: 1, types: { creature: 1 } },
      { name: UNCOLLECTED, slug: 'uncollected-ann', official: false, author: 'ann', count: 2, types: { creature: 1, spell: 1 } },
      { name: 'Ann’s Book', source: 'Ann’s Book', slug: 'ann-s-book', official: false, author: 'ann', count: 1, types: { creature: 1 } },
      { name: UNCOLLECTED, slug: 'uncollected-bo', official: false, author: 'bo', count: 1, types: { spell: 1 } },
    ]);
  });

  it('keys each source as sourceKey keys its entries', () => {
    const records = [rec('creature', 'publisher', 'SRD'), rec('condition'), rec('creature', 'ann', 'Ann’s Book'), rec('spell', 'ann')];
    const keys = sourceList(fixture, 'test', 'The Publisher', records).map((s) => s.key);
    expect(new Set(records.map((r) => sourceKey(fixture, r)))).toEqual(new Set(keys));
    expect(new Set(keys).size).toBe(4);
  });

  it('gives a slug a source earlier in the list took a number, so every source page has its own path (docs/site.md#source-pages)', () => {
    const sources = sourceList(fixture, 'test', 'P', [rec('creature', 'ann', 'Tome'), rec('spell', 'ann', 'Tome'), rec('creature', 'bo', 'Tome'), rec('spell', 'cy', 'TOME!')]);
    expect(sources.map((s) => [s.author, s.slug])).toEqual([
      ['ann', 'tome'],
      ['bo', 'tome-2'],
      ['cy', 'tome-3'],
    ]);
  });

  it('slugs the library’s sources by name, and the Uncollected group by its author', () => {
    expect(loadContents(registry, 'dnd-5e-2024').sources.map((s) => s.slug)).toEqual(
      expect.arrayContaining(['srd-5-2', 'bardic-s-compendium-of-test-fixtures', 'uncollected-bardic-inspiration']),
    );
  });

  it('counts module/library-anomalies, with no source, under Uncollected homebrew by bardic-inspiration', () => {
    const uncollected = loadContents(registry, 'dnd-5e-2024').sources.find((s) => s.name === UNCOLLECTED && s.author === 'bardic-inspiration');
    expect(uncollected?.count).toBeGreaterThan(0);
  });
});

describe('the sidebar’s heading and current link', () => {
  it('reads the ruleset’s label and edition', () => {
    expect(rulesetHeading(registry, 'dnd-5e-2024')).toBe('D&D 5e · 2024 rules');
    expect(rulesetHeading(fixture, 'test')).toBe('Test');
  });

  it.each([
    ['dnd-5e-2024/', 'dnd-5e-2024/'],
    ['dnd-5e-2024/creature/', 'dnd-5e-2024/creature/'],
    ['dnd-5e-2024/creature/adult-black-dragon/', 'dnd-5e-2024/creature/'],
    ['dnd-5e-2024/rules/glossary/', 'dnd-5e-2024/rules/glossary/'],
    ['dnd-5e-2024/rules/', undefined],
    ['dnd-5e-2024/sources/srd-5-2/', 'dnd-5e-2024/sources/srd-5-2/'],
    ['dnd-5e-2024/sources/', undefined],
    ['print/', undefined],
    ['', undefined],
  ])('reads %s as %s', (path, current) => {
    expect(currentLink('dnd-5e-2024', path)).toBe(current);
  });
});
