// Similar entries (docs/site.md#detail-page, docs/site.md#type-registry): each type may declare
// `similar` (`match`, `prefer`, `near`) in the registry; a type without it lists entries from the
// same source, by name. Both cap at six.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import registryJson from '../../config/types.json' with { type: 'json' };
import { validateLibrary } from '../../scripts/validate/index.ts';
import { PROJECT_ROOT } from '../../scripts/validate/schema.ts';
import type { Registry } from '../../site/src/lib/gallery/config.ts';
import { loadLibrary, type Entry } from '../../site/src/lib/library.ts';
import { buildMarginIndex } from '../../site/src/lib/margin.ts';
import { SIMILAR_LIMIT, similarEntries, type SimilarCandidate } from '../../site/src/lib/similar.ts';

const registry = registryJson as unknown as Registry;

const item = (
  id: string,
  name: string,
  facets: Record<string, unknown>,
  { type = 'creature', sourceKey = 'srd', ruleset = 'dnd-5e-2024' } = {},
): SimilarCandidate => ({ key: `${type}/${id}`, ruleset, type, name, sourceKey, facets });

describe('similarEntries (docs/site.md#detail-page)', () => {
  it('matches creature type and orders by distance on CR then name, capped at six', () => {
    const self = item('adult-black-dragon', 'Adult Black Dragon', { 'stats.creatureType': 'dragon', 'stats.cr': 14 });
    const candidates = [
      self,
      item('adult-copper-dragon', 'Adult Copper Dragon', { 'stats.creatureType': 'dragon', 'stats.cr': 14 }),
      item('adult-white-dragon', 'Adult White Dragon', { 'stats.creatureType': 'dragon', 'stats.cr': 13 }),
      item('adult-brass-dragon', 'Adult Brass Dragon', { 'stats.creatureType': 'dragon', 'stats.cr': 13 }),
      item('adult-bronze-dragon', 'Adult Bronze Dragon', { 'stats.creatureType': 'dragon', 'stats.cr': 15 }),
      item('adult-green-dragon', 'Adult Green Dragon', { 'stats.creatureType': 'dragon', 'stats.cr': 15 }),
      item('adult-blue-dragon', 'Adult Blue Dragon', { 'stats.creatureType': 'dragon', 'stats.cr': 16 }),
      item('adult-gold-dragon', 'Adult Gold Dragon', { 'stats.creatureType': 'dragon', 'stats.cr': 17 }),
      item('pit-fiend', 'Pit Fiend', { 'stats.creatureType': 'fiend', 'stats.cr': 14 }),
    ];
    const got = similarEntries(self, candidates, { match: ['stats.creatureType'], near: 'stats.cr' });
    expect(got).toHaveLength(SIMILAR_LIMIT);
    expect(got.map((e) => e.name)).toEqual([
      'Adult Copper Dragon',
      'Adult Brass Dragon',
      'Adult Bronze Dragon',
      'Adult Green Dragon',
      'Adult White Dragon',
      'Adult Blue Dragon',
    ]);
  });

  it('matches spell level, puts the same school first, then orders by name', () => {
    const self = item('fireball', 'Fireball', { 'stats.level': 3, 'stats.school': 'evocation' }, { type: 'spell' });
    const candidates = [
      self,
      item('counterspell', 'Counterspell', { 'stats.level': 3, 'stats.school': 'abjuration' }, { type: 'spell' }),
      item('lightning-bolt', 'Lightning Bolt', { 'stats.level': 3, 'stats.school': 'evocation' }, { type: 'spell' }),
      item('daylight', 'Daylight', { 'stats.level': 3, 'stats.school': 'evocation' }, { type: 'spell' }),
      item('fly', 'Fly', { 'stats.level': 3, 'stats.school': 'transmutation' }, { type: 'spell' }),
      item('magic-missile', 'Magic Missile', { 'stats.level': 1, 'stats.school': 'evocation' }, { type: 'spell' }),
    ];
    const got = similarEntries(self, candidates, { match: ['stats.level'], prefer: ['stats.school'] });
    expect(got.map((e) => e.name)).toEqual(['Daylight', 'Lightning Bolt', 'Counterspell', 'Fly']);
  });

  it('matches item category, puts the same rarity first, then orders by name', () => {
    const self = item('adamantine-armor', 'Adamantine Armor', { 'stats.category': 'armor', 'stats.rarity': 'uncommon' }, { type: 'item' });
    const candidates = [
      self,
      item('demon-armor', 'Demon Armor', { 'stats.category': 'armor', 'stats.rarity': 'very-rare' }, { type: 'item' }),
      item('mithral-armor', 'Mithral Armor', { 'stats.category': 'armor', 'stats.rarity': 'uncommon' }, { type: 'item' }),
      item('bramble-scale', 'Bramble Scale Mail', { 'stats.category': 'armor', 'stats.rarity': 'uncommon' }, { type: 'item', sourceKey: 'hb' }),
      item('flame-tongue', 'Flame Tongue', { 'stats.category': 'weapon', 'stats.rarity': 'rare' }, { type: 'item' }),
    ];
    const got = similarEntries(self, candidates, { match: ['stats.category'], prefer: ['stats.rarity'] });
    expect(got.map((e) => e.name)).toEqual(['Bramble Scale Mail', 'Mithral Armor', 'Demon Armor']);
  });

  it('matches subclass class and orders by name', () => {
    const self = item('evoker', 'Evoker', { 'stats.class': 'class/wizard' }, { type: 'subclass' });
    const candidates = [
      self,
      item('illusionist', 'Illusionist', { 'stats.class': 'class/wizard' }, { type: 'subclass' }),
      item('abjurer', 'Abjurer', { 'stats.class': 'class/wizard' }, { type: 'subclass' }),
      item('berserker', 'Berserker', { 'stats.class': 'class/barbarian' }, { type: 'subclass' }),
    ];
    const got = similarEntries(self, candidates, { match: ['stats.class'] });
    expect(got.map((e) => e.name)).toEqual(['Abjurer', 'Illusionist']);
  });

  it('falls back to entries of the same type and source, by name, capped at six, when similar is omitted', () => {
    const self = item('acolyte', 'Acolyte', {}, { type: 'background', sourceKey: 'srd' });
    const candidates = [
      self,
      item('soldier', 'Soldier', {}, { type: 'background', sourceKey: 'srd' }),
      item('criminal', 'Criminal', {}, { type: 'background', sourceKey: 'srd' }),
      item('sage', 'Sage', {}, { type: 'background', sourceKey: 'srd' }),
      item('artisan', 'Artisan', {}, { type: 'background', sourceKey: 'srd' }),
      item('noble', 'Noble', {}, { type: 'background', sourceKey: 'srd' }),
      item('hermit', 'Hermit', {}, { type: 'background', sourceKey: 'srd' }),
      item('wayfarer', 'Wayfarer', {}, { type: 'background', sourceKey: 'srd' }),
      item('homebrew-bg', 'Alchemist', {}, { type: 'background', sourceKey: 'hb' }),
      item('other-type', 'Aboleth', {}, { type: 'creature', sourceKey: 'srd' }),
    ];
    const got = similarEntries(self, candidates, undefined);
    expect(got).toHaveLength(6);
    expect(got.map((e) => e.name)).toEqual(['Artisan', 'Criminal', 'Hermit', 'Noble', 'Sage', 'Soldier']);
  });

  it('ignores entries from other rulesets and returns empty when a required match facet is missing', () => {
    const self = item('a', 'A', { 'stats.creatureType': undefined, 'stats.cr': 2 });
    const other = item('b', 'B', { 'stats.creatureType': 'dragon', 'stats.cr': 2 });
    expect(similarEntries(self, [self, other], { match: ['stats.creatureType'], near: 'stats.cr' })).toEqual([]);

    const d = item('d1', 'Dragon 1', { 'stats.creatureType': 'dragon', 'stats.cr': 2 });
    const otherRuleset = item('d2', 'Dragon 2', { 'stats.creatureType': 'dragon', 'stats.cr': 2 }, { ruleset: 'other' });
    expect(similarEntries(d, [d, otherRuleset], { match: ['stats.creatureType'], near: 'stats.cr' })).toEqual([]);
  });
});

describe('similar entries in the real library (docs/site.md#detail-page)', async () => {
  const library = await validateLibrary(join(PROJECT_ROOT, 'content'));
  const entries = [...library.entries, ...library.components].map(({ entry }) => entry as unknown as Entry);
  const all = loadLibrary(entries, library.rules);
  const index = buildMarginIndex(all, library.rules, registry);
  const byKey = (key: string) => all.find(({ entry }) => `${entry.type}/${entry.id}` === key)!;

  it('lists six dragons nearest CR 14 for creature/adult-black-dragon', () => {
    const similar = index.similarFor(byKey('creature/adult-black-dragon'));
    expect(similar).toHaveLength(6);
    expect(similar.map((s) => s.name)).toEqual([
      'Adult Copper Dragon',
      'Adult Brass Dragon',
      'Adult Bronze Dragon',
      'Adult Green Dragon',
      'Adult White Dragon',
      'Adult Blue Dragon',
    ]);
  });

  it('lists uncommon armors including homebrew ones for item/adamantine-armor', () => {
    const similar = index.similarFor(byKey('item/adamantine-armor'));
    expect(similar).toHaveLength(6);
    expect(similar.some((s) => !s.official && s.sourceName !== undefined)).toBe(true);
    expect(similar.map((s) => s.name)).toContain('Mithral Armor');
  });

  it('computes similar entries for spells, subclasses, and a fallback type without similar', () => {
    const fireball = byKey('spell/fireball');
    const spells = index.similarFor(fireball);
    expect(spells).toHaveLength(6);
    expect(spells.every((s) => s.type === 'spell' && s.keyLine?.startsWith('Level 3'))).toBe(true);
    expect(spells[0]!.keyLine).toBe('Level 3 Evocation');

    const subclass = all.find(({ entry }) => entry.type === 'subclass')!;
    const subclasses = index.similarFor(subclass);
    expect(subclasses.every((s) => s.type === 'subclass')).toBe(true);

    const background = all.find(({ entry }) => entry.type === 'background')!;
    const backgrounds = index.similarFor(background);
    expect(backgrounds.length).toBeGreaterThan(0);
    expect(backgrounds.length).toBeLessThanOrEqual(6);
    expect(backgrounds.map((s) => s.name)).toEqual([...backgrounds.map((s) => s.name)].sort((a, b) => a.localeCompare(b)));
  });
});
