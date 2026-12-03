// The Collection's wording, grouping, and focus after a removal (docs/site.md#the-collection).
import { describe, expect, it } from 'vitest';
import { bookmarkLabel, entriesSuffix, focusAfterRemove, groupByType, toggleMessage } from '../../site/src/lib/collection.ts';

describe('the Collection (docs/site.md#the-collection)', () => {
  it('names its controls and confirms a toggle', () => {
    expect(entriesSuffix(1)).toBe(' entry');
    expect(entriesSuffix(3)).toBe(' entries');
    expect(bookmarkLabel('Aboleth', false)).toBe('Add Aboleth to collection');
    expect(bookmarkLabel('Aboleth', true)).toBe('Remove Aboleth from collection');
    expect(toggleMessage('Aboleth', true)).toBe('Added Aboleth to your collection');
    expect(toggleMessage('Aboleth', false)).toBe('Removed Aboleth');
  });

  it('groups by type in the order types were first added, keeping added order in each, a ruleset’s type apart from another’s', () => {
    const e = (ruleset: string, type: string, id: string) => ({ ruleset, type, id });
    const groups = groupByType([e('a', 'spell', '1'), e('a', 'creature', '2'), e('a', 'spell', '3'), e('b', 'spell', '4')]);
    expect(groups.map((g) => [g.ruleset, g.type, g.entries.map((x) => x.id)])).toEqual([
      ['a', 'spell', ['1', '3']],
      ['a', 'creature', ['2']],
      ['b', 'spell', ['4']],
    ]);
  });

  it('moves focus to the next row after a removal, or to Close after the last', () => {
    expect(focusAfterRemove(['a', 'b', 'c'], 'a')).toBe('b');
    expect(focusAfterRemove(['a', 'b', 'c'], 'c')).toBeUndefined();
    expect(focusAfterRemove(['a'], 'gone')).toBeUndefined();
  });
});
