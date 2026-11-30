// @vitest-environment happy-dom
// Range slider and single max-level input (docs/site.md#gallery "Filters"), rendered into
// happy-dom and interacted with as a reader does.
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Menu, idFor } from '../../../site/src/components/gallery/Menu.tsx';
import type { FilterDef } from '../../../site/src/lib/gallery/config.ts';
import type { FilterNode, LibraryMenu } from '../../../site/src/lib/gallery/menu.ts';
import type { FilterValue } from '../../../site/src/lib/gallery/state.ts';

const CR: FilterDef = { path: 'stats.cr', label: 'CR', kind: 'range', format: 'cr', control: 'range' };
const LEVEL: FilterDef = { path: 'stats.level', label: 'Level', kind: 'range', control: 'max' };
const CR_STOPS = [0, 0.125, 0.25, 0.5, 1, 2, 5, 10, 20, 30];
const menu: LibraryMenu = {
  types: [],
  sources: { official: { key: 'publisher', label: 'Official', count: 0, selected: true, children: [] } },
  filters: [
    { kind: 'range', def: CR, bounds: { min: 0, max: 30 }, stops: CR_STOPS },
    { kind: 'max', def: LEVEL, bounds: { min: 4, max: 19 } },
  ],
};

let root: HTMLElement;
let commits: Array<{ path: string; value: { min?: number; max?: number } | undefined }>;
let clear: () => void;

function Harness() {
  const [filters, setFilters] = useState<Map<string, FilterValue>>(new Map());
  clear = () => setFilters(new Map());
  return h(Menu, {
    menu,
    filters,
    onEnum: () => {},
    onRange: (path, min, max) => {
      const value = { ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
      const active = min !== undefined || max !== undefined;
      commits.push({ path, value: active ? value : undefined });
      const next = new Map(filters);
      if (active) next.set(path, { kind: 'range', ...value });
      else next.delete(path);
      setFilters(next);
    },
  });
}

const slider = (def: FilterDef, bound: 'min' | 'max') =>
  document.getElementById(`${idFor(def.path)}-${bound}`) as HTMLInputElement;
const maxInput = (def: FilterDef) => document.getElementById(idFor(def.path)) as HTMLInputElement;
const slide = (el: HTMLInputElement, index: number) =>
  act(() => {
    el.value = String(index);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
const setVal = (el: HTMLInputElement, text: string) =>
  act(() => {
    el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(() => {
  root = document.body.appendChild(document.createElement('div'));
  commits = [];
  act(() => render(h(Harness, {}), root));
});

afterEach(() => {
  act(() => render(null, root));
  root.remove();
});

describe('two-grip range slider (docs/site.md#gallery "Filters")', () => {
  it('moves discrete min and max stops, formatting fractions and clearing at the outer ends', () => {
    const min = slider(CR, 'min');
    const max = slider(CR, 'max');
    expect(min.getAttribute('aria-valuetext')).toBe('0');
    expect(max.getAttribute('aria-valuetext')).toBe('30');
    // Stop 1 is 1/8 (0.125), stop 5 is 2.
    slide(min, 1);
    expect(min.getAttribute('aria-valuetext')).toBe('1/8');
    expect(commits.at(-1)).toEqual({ path: 'stats.cr', value: { min: 0.125 } });
    slide(max, 5);
    expect(max.getAttribute('aria-valuetext')).toBe('2');
    expect(commits.at(-1)).toEqual({ path: 'stats.cr', value: { min: 0.125, max: 2 } });
    // Returning both thumbs to outer stops clears the filter.
    slide(min, 0);
    slide(max, CR_STOPS.length - 1);
    expect(commits.at(-1)).toEqual({ path: 'stats.cr', value: undefined });
  });

  it('clamps min not to exceed max, and max not to drop below min', () => {
    const min = slider(CR, 'min');
    const max = slider(CR, 'max');
    slide(max, 4);
    slide(min, 7);
    expect(commits.at(-1)).toEqual({ path: 'stats.cr', value: { min: 1, max: 1 } });
  });

  it('follows external clears', () => {
    const min = slider(CR, 'min');
    slide(min, 3);
    expect(min.getAttribute('aria-valuetext')).toBe('1/2');
    act(() => clear());
    expect(min.getAttribute('aria-valuetext')).toBe('0');
  });
});

describe('single max-level input (docs/site.md#gallery "Filters")', () => {
  it('commits max when a number is entered and clears when emptied', () => {
    const input = maxInput(LEVEL);
    setVal(input, '4');
    expect(commits.at(-1)).toEqual({ path: 'stats.level', value: { max: 4 } });
    setVal(input, '');
    expect(commits.at(-1)).toEqual({ path: 'stats.level', value: undefined });
  });

  it('follows external clears', () => {
    const input = maxInput(LEVEL);
    setVal(input, '19');
    act(() => input.blur());
    act(() => clear());
    expect(input.value).toBe('');
  });
});
