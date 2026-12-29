// Key lines (docs/site/gallery.md#key-lines): each type's `keyLine.<type>` sentence in the phrase book,
// its slots read through the facets' formats, and the type's label where a type has none or an
// entry lacks a slot's facet.
import { describe, expect, it } from 'vitest';
import registryJson from '#config/types.json' with { type: 'json' };
import { sentenceSlots, type PhraseBook } from '#lib/wording/index.ts';
import { phrases } from '#rulesets/dnd-5e-2024/index.ts';
import type { FilterDef, Registry } from '#site/lib/gallery/config.ts';
import { keyLine, keyLineKey, slotName } from '#site/lib/entries/key-line.ts';
import { landingRecords } from '#site/lib/landing/load.ts';

const registry = registryJson as unknown as Registry;
const records = landingRecords(registry);
/** A record by key, by its page. */
const lineOf = (key: string) => {
  const [type, id] = key.split('/') as [string, string];
  const record = records.find((r) => r.ruleset === 'dnd-5e-2024' && r.path.endsWith(`/${type}/${id}/`));
  expect(record, key).toBeDefined();
  return record!.keyLine;
};

describe('key lines (docs/site/gallery.md#key-lines)', () => {
  it.each([
    ['creature/adult-black-dragon', 'CR 14 · Dragon'],
    ['creature/aboleth', 'CR 10 · Aberration'],
    ['spell/acid-arrow', 'Level 2 Evocation'],
    ['spell/fire-bolt', 'Evocation cantrip'],
    ['item/armor-of-resistance', 'Rare armor'],
    ['item/armor-1-2-or-3', 'Armor, rarity varies'],
    ['equipment/hooked-glaive', 'Martial Melee Weapons · 25 GP'],
    ['equipment/wooden-stake', 'Simple Melee Weapons · 1 SP'],
    ['feat/grappler', 'General feat'],
    ['subclass/champion', 'Fighter subclass'],
    ['class/wizard', 'd6 hit die'],
    ['encounter/dreddits-rite', '1,250 XP'],
    ['encounter/forbidden-words', '2,800 XP'],
    ['module/library-anomalies', 'Levels 5–7'],
    ['character/aldric-marrowquill', 'Wizard 6'],
  ])('%s reads "%s"', (key, line) => {
    expect(lineOf(key)).toBe(line);
  });

  it('reads as the type’s label for a type with none', () => {
    expect(lineOf('condition/fading')).toBe('Condition');
    for (const record of records.filter((r) => phrases.sentences[keyLineKey(r.type)] === undefined)) {
      expect(record.keyLine, record.path).toBe(registry[record.ruleset]!.types[record.type]!.label);
    }
  });

  it('gives every key line’s slots one facet of its type each', () => {
    const keys = Object.keys(phrases.sentences).filter((key) => key.startsWith('keyLine.'));
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      const type = key.split('.')[1]!;
      const facets = (registry['dnd-5e-2024']!.types[type]?.facets ?? []).map((f) => slotName(f.path));
      for (const slot of sentenceSlots(phrases, key)) expect(facets.filter((f) => f === slot), `${key}: ${slot}`).toHaveLength(1);
    }
  });
});

describe('a key line', () => {
  const book: PhraseBook = { sentences: { 'keyLine.thing': 'Tier {tier} · {kind:lower}', 'keyLine.thing.tier.0': 'Basic {kind}' }, vocabulary: {}, plurals: {}, articles: {} };
  const fields: FilterDef[] = [
    { path: 'stats.tier', label: 'Tier', kind: 'range' },
    { path: 'stats.kind', label: 'Kind', kind: 'enum', labels: { arcane: 'Arcane Focus' } },
  ];
  const info = { type: 'thing', label: 'Thing', fields };

  it('fills its slots through the facets’ labels, grouping a plain number by thousands', () => {
    expect(keyLine(book, info, { 'stats.tier': 1250, 'stats.kind': 'arcane' })).toBe('Tier 1,250 · arcane focus');
    expect(keyLine(book, info, { 'stats.tier': { min: 1, max: 3 }, 'stats.kind': 'arcane' })).toBe('Tier 1–3 · arcane focus');
  });

  it('uses the same level bounds in a module’s eyebrow and card, collapsing equal endpoints', () => {
    const module = { type: 'module', label: 'Module', fields: [{ path: 'stats.levels', label: 'Levels', kind: 'range' as const }] };
    for (const prefix of ['keyLine', 'cardLine']) {
      const line = (min: number, max: number) => keyLine(phrases, module, { 'stats.levels': { min, max } }, prefix);
      expect(line(7, 7)).toBe('Level 7');
      expect(line(5, 7)).toBe('Levels 5–7');
    }
  });

  it('rounds only the display of encounter XP in a card and key line', () => {
    const encounter = { type: 'encounter', label: 'Encounter', fields: [{ path: 'derived.xp', label: 'XP', kind: 'range' as const }] };
    const xp = { min: 112.5, max: 1999.5 };
    for (const prefix of ['keyLine', 'cardLine']) {
      expect(keyLine(phrases, encounter, { 'derived.xp': xp }, prefix)).toBe('113–2,000 XP');
      expect(keyLine(phrases, encounter, { 'derived.xp': { ...xp, max: xp.min } }, prefix)).toBe('113 XP');
    }
    expect(xp).toEqual({ min: 112.5, max: 1999.5 });
  });

  it('takes a variant sentence when a facet’s value names one', () => {
    expect(keyLine(book, info, { 'stats.tier': 0, 'stats.kind': 'arcane' })).toBe('Basic Arcane Focus');
  });

  it('reads as the label when a slot’s facet is missing, or the book has no key line for the type', () => {
    expect(keyLine(book, info, { 'stats.tier': 2 })).toBe('Thing');
    expect(keyLine(book, { ...info, type: 'other' }, { 'stats.tier': 2, 'stats.kind': 'arcane' })).toBe('Thing');
    expect(keyLine(undefined, info, { 'stats.tier': 2, 'stats.kind': 'arcane' })).toBe('Thing');
  });

  it('formats variant-rule key lines with mode and domain, and appends optional complexity when present', () => {
    const vrFields: FilterDef[] = [
      { path: 'stats.mode', label: 'Relationship', kind: 'enum', labels: { replaces: 'Replaces', expands: 'Expands' } },
      { path: 'stats.domain', label: 'Domain', kind: 'enum', labels: { exploration: 'Exploration', combat: 'Combat' } },
      { path: 'stats.complexity', label: 'Complexity', kind: 'enum', labels: { moderate: 'Moderate' } },
    ];
    const vrInfo = { type: 'variant-rule', label: 'Variant Rule', fields: vrFields };
    expect(keyLine(phrases, vrInfo, { 'stats.mode': 'replaces', 'stats.domain': 'exploration', 'stats.complexity': 'moderate' })).toBe('Replaces · Exploration · Moderate');
    expect(keyLine(phrases, vrInfo, { 'stats.mode': 'expands', 'stats.domain': 'combat' })).toBe('Expands · Combat');
  });
});
