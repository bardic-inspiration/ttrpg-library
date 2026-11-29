// @vitest-environment happy-dom
// The Library's menu as a reader uses it (docs/site.md#gallery "Filters"): changing type, a chip,
// a toggle, and the type-ahead field, rendered into happy-dom and clicked and typed into.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Gallery from '../../../site/src/components/gallery/Gallery.tsx';
import type { FacetData, LibraryRecord } from '../../../site/src/lib/gallery/config.ts';
import { record } from './helpers.ts';

const records: LibraryRecord[] = [
  record({ id: 'lich', name: 'Lich', author: 'publisher', facets: { 'stats.cr': 21, 'stats.size': ['medium'], 'stats.immunities.conditions': ['condition/poisoned', 'condition/charmed'] } }),
  record({ id: 'goblin', name: 'Goblin', author: 'publisher', facets: { 'stats.cr': 0.25, 'stats.size': ['small'] } }),
  record({ id: 'fireball', name: 'Fireball', type: 'spell', author: 'publisher', facets: { 'stats.level': 3, 'stats.duration.concentration': false } }),
  record({ id: 'bless', name: 'Bless', type: 'spell', author: 'publisher', facets: { 'stats.level': 1, 'stats.duration.concentration': true } }),
];
const facetData: FacetData = { names: { 'condition/poisoned': 'Poisoned', 'condition/charmed': 'Charmed' }, groups: {}, publishers: {}, chips: {} };

let root: HTMLElement;
beforeEach(() => {
  root = document.body.appendChild(document.createElement('div'));
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
});

const mount = (initialQuery = '') => act(() => render(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, facetData, initialQuery, ruleset: 'dnd-5e-2024' }), root));
const names = () => [...root.querySelectorAll('.card__name')].map((n) => n.textContent?.trim());
const select = () => root.querySelector<HTMLSelectElement>('#gallery-type')!;
const chip = (text: string) => [...root.querySelectorAll<HTMLButtonElement>('button.chip')].find((b) => b.textContent?.trim().startsWith(text))!;
const legends = () => [...root.querySelectorAll('.menu__filter .menu__label')].map((l) => l.textContent?.trim());

describe('the Type dropdown', () => {
  it('opens on the default type, and lists each type with its count', () => {
    mount();
    expect(select().value).toBe('dnd-5e-2024/creature');
    expect([...select().options].map((o) => o.textContent)).toEqual(['Creatures (2)', 'Spells (2)']);
    expect(names()).toEqual(['Goblin', 'Lich']);
  });

  it('changes type, clearing the old type’s filters and keeping the search and Sources', () => {
    mount('?q=l&f.stats.cr=20..&f.author=publisher,homebrew');
    expect(names()).toEqual(['Lich']);
    act(() => {
      select().value = 'dnd-5e-2024/spell';
      select().dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(names()).toEqual(['Bless', 'Fireball']);
    expect(legends()).toEqual(['Level']);
    expect(root.querySelector<HTMLInputElement>('#gallery-q')!.value).toBe('l');
    expect(root.querySelector<HTMLInputElement>('#filter-sources-homebrew')).toBeNull();
    // The spell's default sort, its level.
    expect(root.querySelector<HTMLSelectElement>('#gallery-sort')!.value).toBe('stats.level');
  });
});

describe('the controls', () => {
  it('a chip filters to its value, and pressing it again clears it', () => {
    mount('?f.type=spell');
    act(() => chip('3').click());
    expect(chip('3').getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Fireball']);
    act(() => chip('3').click());
    expect(names()).toEqual(['Bless', 'Fireball']);
  });

  it('a toggle filters to true', () => {
    mount('?f.type=spell');
    act(() => chip('Concentration').click());
    expect(names()).toEqual(['Bless']);
  });

  it('the type-ahead field adds the value Enter picks from what’s typed, as a removable chip', () => {
    mount();
    const field = root.querySelector<HTMLInputElement>('#filter-stats-immunities-conditions-input')!;
    expect(root.querySelector('label[for="filter-stats-immunities-conditions-input"]')?.textContent?.trim()).toBe('Condition immunities');
    expect([...root.querySelectorAll('#filter-stats-immunities-conditions-options option')].map((o) => o.getAttribute('value'))).toEqual(['Charmed', 'Poisoned']);
    act(() => {
      field.value = 'poi';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => void field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    expect(names()).toEqual(['Lich']);
    expect(field.value).toBe('');
    expect(chip('Poisoned').getAttribute('aria-pressed')).toBe('true');
    expect([...root.querySelectorAll('#filter-stats-immunities-conditions-options option')].map((o) => o.getAttribute('value'))).toEqual(['Charmed']);
    act(() => chip('Poisoned').click());
    expect(names()).toEqual(['Goblin', 'Lich']);
  });

  it('the type-ahead field adds a value chosen by its whole name', () => {
    mount();
    const field = root.querySelector<HTMLInputElement>('#filter-stats-immunities-conditions-input')!;
    act(() => {
      field.value = 'Charmed';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(names()).toEqual(['Lich']);
  });

  it('has no disclosure anywhere in the menu', () => {
    mount('?f.type=creature&f.stats.cr=1..');
    expect(root.querySelector('.gallery__filters [aria-expanded]')).toBeNull();
  });
});
