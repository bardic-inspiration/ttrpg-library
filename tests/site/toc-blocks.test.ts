import { describe, expect, it } from 'vitest';
import { tocBlocks, tocMark, type TocItem } from '../../site/src/lib/accordion.ts';

const leaf = (id: string): TocItem => ({ id, label: id });

describe('tocBlocks', () => {
  it('groups consecutive plain items into one list of links', () => {
    expect(tocBlocks([leaf('a'), leaf('b')])).toEqual([{ kind: 'links', items: [leaf('a'), leaf('b')] }]);
  });

  it('starts a new list after a group', () => {
    const group: TocItem = { id: 'g', label: 'g', children: [leaf('x')] };
    expect(tocBlocks([leaf('a'), group, leaf('b')]).map((b) => b.kind)).toEqual(['links', 'chips', 'links']);
  });

  it('reads a group of lines that nest links as a numbered list, and a group of links as chips', () => {
    const level: TocItem = { label: 'Level 1', children: [leaf('x')] };
    expect(tocBlocks([{ id: 'f', label: 'f', children: [level] }])).toEqual([{ kind: 'levels', heading: { id: 'f', label: 'f', children: [level] }, rows: [level] }]);
    expect(tocBlocks([{ id: 'o', label: 'o', children: [leaf('x'), leaf('y')] }])[0]).toMatchObject({ kind: 'chips', items: [leaf('x'), leaf('y')] });
  });

  it("marks a numbered line with the number in its label, else the label", () => {
    expect(tocMark('Level 12')).toBe('12');
    expect(tocMark('Prologue')).toBe('Prologue');
  });
});
