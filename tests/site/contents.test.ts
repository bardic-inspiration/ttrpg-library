// The contents sidebar's model (docs/site.md#the-frame): the registry's `chapters` groups, with a
// "More" group for a type no group names, the sources and how entries with no `source` count, and
// which link a page marks current.
import { describe, expect, it } from 'vitest';
import registryJson from '../../config/types.json' with { type: 'json' };
import type { Registry } from '../../scripts/build-index/index.ts';
import { MORE_CHAPTER, UNCOLLECTED, chapterGroups, contentsModel, currentLink, sourceList, type CountedEntry } from '../../site/src/lib/shell/contents.ts';
import { libraryContents } from '../../site/src/lib/shell/load.ts';

const registry = registryJson as unknown as Registry;

describe('the chapters registry key (docs/site.md#type-registry)', () => {
  it.each(Object.entries(registry))('%s: every type its chapters name is registered, and named once', (_, config) => {
    const named = (config.chapters ?? []).flatMap((c) => c.types);
    expect(named.filter((t) => !Object.hasOwn(config.types, t))).toEqual([]);
    expect(new Set(named).size).toBe(named.length);
    expect((config.chapters ?? []).every((c) => c.label.trim() !== '' && c.label !== MORE_CHAPTER)).toBe(true);
  });

  it('shows a type with entries that no group names under a last "More" group, and leaves out types and groups with none', () => {
    const counts = new Map([['creature', 3], ['condition', 2], ['map', 0]]);
    expect(chapterGroups([{ label: 'Bestiary', types: ['creature', 'spell'] }, { label: 'Adventures', types: ['map'] }], ['condition', 'creature', 'map', 'spell'], counts)).toEqual([
      { label: 'Bestiary', types: ['creature'] },
      { label: MORE_CHAPTER, types: ['condition'] },
    ]);
    expect(chapterGroups(undefined, ['creature'], counts)).toEqual([{ label: MORE_CHAPTER, types: ['creature'] }]);
  });

  it('lists every type with entries in the library’s sidebar, so a new type always shows', () => {
    for (const ruleset of Object.keys(registry)) {
      const model = libraryContents(ruleset);
      const shown = model.chapters.flatMap((c) => c.types.map((t) => t.type));
      expect(new Set(shown).size, ruleset).toBe(shown.length);
      expect(shown.length, ruleset).toBeGreaterThan(0);
      expect(model.chapters.every((c) => c.types.every((t) => t.count > 0 && t.href === `/${ruleset}/${t.type}/`)), ruleset).toBe(true);
    }
  });
});

describe('the sidebar’s sources (docs/site.md#the-frame)', () => {
  const entries: CountedEntry[] = [
    { type: 'creature', source: 'SRD 5.2', author: 'publisher' },
    { type: 'spell', source: 'SRD 5.2', author: 'publisher' },
    { type: 'condition', author: 'publisher' },
    { type: 'condition', source: 'Compendium', author: 'bard' },
    { type: 'module', author: 'bard' },
    { type: 'map', author: 'skald' },
    { type: 'map', author: 'skald' },
  ];

  it('counts an entry with no source under "Uncollected homebrew" by its author, and an official primitive under the official source', () => {
    expect(sourceList(entries, 'Wizards of the Coast', 'D&D 5e')).toEqual([
      { name: 'SRD 5.2', official: true, author: 'Wizards of the Coast', count: 3 },
      { name: UNCOLLECTED, official: false, author: 'skald', count: 2 },
      { name: 'Compendium', official: false, author: 'bard', count: 1 },
      { name: UNCOLLECTED, official: false, author: 'bard', count: 1 },
    ]);
  });

  it('counts an official primitive under the ruleset’s label when no official entry names a source', () => {
    expect(sourceList([{ type: 'condition', author: 'publisher' }], 'Publisher', 'Fixture Rules')).toEqual([{ name: 'Fixture Rules', official: true, author: 'Publisher', count: 1 }]);
  });

  it('counts only the registered types, and labels the ruleset with its edition', () => {
    const model = contentsModel({
      registry,
      ruleset: 'dnd-5e-2024',
      entries: [...entries, { type: 'class-feature', source: 'SRD 5.2', author: 'publisher' }],
      rules: [],
      publisher: 'Wizards of the Coast',
      home: '/dnd-5e-2024/',
      typeHref: (type) => `/dnd-5e-2024/${type}/`,
    });
    expect(model.label).toBe('D&D 5e · 2024 rules');
    expect(model.sources[0]).toEqual({ name: 'SRD 5.2', official: true, author: 'Wizards of the Coast', count: 3 });
    expect(model.chapters.at(-1)).toEqual({ label: MORE_CHAPTER, types: [{ type: 'condition', plural: 'Conditions', count: 2, href: '/dnd-5e-2024/condition/' }] });
  });

  it('puts the library’s official source first, and counts its homebrew condition and sourceless module where the spec’s cases say', () => {
    const { sources } = libraryContents('dnd-5e-2024');
    expect(sources[0]).toMatchObject({ name: 'SRD 5.2', official: true, author: 'Wizards of the Coast' });
    expect(sources.some((s) => s.name === "Bardic's Compendium of Test Fixtures" && !s.official)).toBe(true);
    expect(sources.some((s) => s.name === UNCOLLECTED && s.author === 'bardic-inspiration')).toBe(true);
  });
});

describe('the current link (docs/site.md#the-frame)', () => {
  it.each([
    ['dnd-5e-2024/', 'home'],
    ['dnd-5e-2024/creature/', 'type:creature'],
    ['dnd-5e-2024/creature/adult-black-dragon/', 'type:creature'],
    ['dnd-5e-2024/rules/glossary/', 'rules:glossary'],
    ['dnd-5e-2024/rules/extensions/', 'rules:extensions'],
    ['print/', undefined],
    ['styleguide/', undefined],
  ])('%s marks %s', (path, key) => {
    expect(currentLink(registry, path)).toBe(key);
  });
});
