import { describe, expect, it } from 'vitest';
import { VIEW_MODE_STORAGE_KEY, readViewMode, writeViewMode } from '#site/lib/gallery/view-mode.ts';

const memory = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
};

describe('view mode', () => {
  it('is unset until the reader chooses', () => {
    expect(readViewMode(memory())).toBeUndefined();
  });

  it('round-trips the choice', () => {
    const store = memory();
    writeViewMode('cards', store);
    expect(readViewMode(store)).toBe('cards');
    writeViewMode('table', store);
    expect(readViewMode(store)).toBe('table');
  });

  it('ignores an unknown stored value', () => {
    const store = memory();
    store.setItem(VIEW_MODE_STORAGE_KEY, 'grid');
    expect(readViewMode(store)).toBeUndefined();
  });

  it('survives blocked storage', () => {
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(readViewMode(blocked)).toBeUndefined();
    expect(() => writeViewMode('cards', blocked)).not.toThrow();
  });
});
