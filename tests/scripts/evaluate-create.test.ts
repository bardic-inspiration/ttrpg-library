// The create forms' /evaluate scripts' cases (scripts/evaluate-create/cases.ts): every type with a form, blank and from its
// first set-1 entry, the create page's URL, and the line-to-control measure's sums.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPath } from '#site/lib/gallery/library-url.ts';
import { cardOf, caseName, caseUrl, createCases, formTypes, lineReach, spread } from '#scripts/evaluate-create/cases.ts';

const read = (path: string) => JSON.parse(readFileSync(join(process.cwd(), path), 'utf8'));
const registry = read('config/types.json');
const set = read('tests/fixtures/create/set-1.json') as { ids: Record<string, string[]> };

describe('the evaluate cases', () => {
  it('names every type with a form in the registry', () => {
    expect(formTypes(registry).sort()).toEqual(['background', 'class', 'condition', 'creature', 'equipment', 'feat', 'item', 'species', 'spell', 'subclass']);
    expect(formTypes({ r: { types: { a: { form: 'a' }, b: {} } } }, 'r')).toEqual(['a']);
    expect(formTypes(registry, 'no-such-ruleset')).toEqual([]);
  });

  it('opens every type blank and from its first set-1 entry, then the extra cases once', () => {
    const types = formTypes(registry);
    const cases = createCases(types, set, [{ type: 'creature', id: 'elder-nightlord' }, { type: 'spell', id: set.ids.spell![0]! }]);
    for (const type of types) {
      expect(cases).toContainEqual({ type });
      expect(cases).toContainEqual({ type, id: set.ids[type]![0] });
    }
    expect(cases).toHaveLength(types.length * 2 + 1);
    expect(cases.at(-1)).toEqual({ type: 'creature', id: 'elder-nightlord' });
    expect(createCases(['map'], set)).toEqual([{ type: 'map' }]);
  });

  it('builds the create page URL and the capture name', () => {
    expect(caseUrl('http://127.0.0.1:4321/next/', { type: 'class' })).toBe('http://127.0.0.1:4321/next/dnd-5e-2024/create/class/');
    expect(caseUrl('http://h/', { type: 'class', id: 'wizard' })).toBe('http://h/dnd-5e-2024/create/class/?from=wizard');
    for (const c of [{ type: 'item' }, { type: 'spell', id: 'fire-bolt' }]) expect(caseUrl('/', c)).toBe(`/${createPath('dnd-5e-2024', c.type, c.id)}`);
    expect(caseName({ type: 'spell' })).toBe('spell-blank');
    expect(caseName({ type: 'spell', id: 'fire-bolt' })).toBe('spell-fire-bolt');
  });

  it('selects a line’s card by its path', () => {
    expect(cardOf('features.0')).toBe('[data-card-body="features.0"]');
    expect(cardOf('feature:Rage "x"')).toBe('[data-card-body="feature:Rage \\"x\\""]');
  });

  it('sums the line visits into the line-to-control measure', () => {
    const result = lineReach([
      { case: { type: 'spell' }, visits: [{ path: 'casting', opened: true, reached: true }] },
      { case: { type: 'class', id: 'wizard' }, visits: [{ path: 'features.0', opened: true, reached: false }, { path: 'equipment.0', opened: false, reached: false }] },
    ]);
    expect(result).toEqual({ lines: 3, opened: 2, reached: 1, missed: ['class/wizard#features.0', 'class/wizard#equipment.0'] });
  });

  it('spreads a list of numbers', () => {
    expect(spread([])).toBeUndefined();
    expect(spread([20, 31, 45])).toEqual({ mean: 32, min: 20, max: 45 });
    expect(spread([0.5, 0.25], 3)).toEqual({ mean: 0.375, min: 0.25, max: 0.5 });
  });
});
