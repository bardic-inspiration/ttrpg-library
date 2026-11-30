// @vitest-environment happy-dom
// The Library's menu as a reader uses it (docs/site.md#gallery "Filters"): changing type, a chip,
// a toggle switch, a two-grip range slider, and a searchable multi-select dropdown.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Gallery from '../../../site/src/components/gallery/Gallery.tsx';
import type { FacetData, LibraryRecord } from '../../../site/src/lib/gallery/config.ts';
import { record } from './helpers.ts';

const records: LibraryRecord[] = [
  record({ id: 'lich', name: 'Lich', author: 'publisher', facets: { 'stats.cr': 21, 'stats.size': ['medium'], 'stats.immunities.conditions': ['condition/poisoned', 'condition/charmed'] } }),
  record({ id: 'goblin', name: 'Goblin', author: 'publisher', facets: { 'stats.cr': 0.25, 'stats.size': ['small'] } }),
  record({ id: 'fireball', name: 'Fireball', type: 'spell', author: 'publisher', facets: { 'stats.level': 3, 'stats.school': 'evocation', 'stats.duration.concentration': false } }),
  record({ id: 'bless', name: 'Bless', type: 'spell', author: 'publisher', facets: { 'stats.level': 1, 'stats.school': 'enchantment', 'stats.duration.concentration': true } }),
  record({ id: 'alric', name: 'Alric', type: 'character', author: 'bardic-inspiration', source: 'Test Book', facets: { 'derived.level': 5 } }),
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
const switchBtn = (text: string) => [...root.querySelectorAll<HTMLButtonElement>('button[role="switch"]')].find((b) => b.textContent?.trim().startsWith(text))!;
const legends = () => [...root.querySelectorAll('.menu__filter .menu__label')].map((l) => l.textContent?.trim());

describe('the Type dropdown', () => {
  it('opens on the default type, and lists each type with its count', () => {
    mount();
    expect(select().value).toBe('dnd-5e-2024/creature');
    expect([...select().options].map((o) => o.textContent)).toEqual(['Characters (0)', 'Creatures (2)', 'Spells (2)']);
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
    expect(legends()).toEqual(['Level', 'School']);
    expect(root.querySelector<HTMLInputElement>('#gallery-q')!.value).toBe('l');
    expect(root.querySelector<HTMLSelectElement>('#gallery-sort')!.value).toBe('stats.level');
  });

  it('includes Homebrew automatically when switching from Official-only to a homebrew-only type', () => {
    mount();
    act(() => {
      select().value = 'dnd-5e-2024/character';
      select().dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(names()).toEqual(['Alric']);
  });
});

describe('the controls', () => {
  it('a chip filters to its value, and pressing it again clears it', () => {
    mount('?f.type=spell');
    act(() => chip('Evocation').click());
    expect(chip('Evocation').getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Fireball']);
    act(() => chip('Evocation').click());
    expect(names()).toEqual(['Bless', 'Fireball']);
  });

  it('a toggle switch filters to true', () => {
    mount('?f.type=spell');
    const toggle = switchBtn('Concentration');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    act(() => toggle.click());
    expect(switchBtn('Concentration').getAttribute('aria-checked')).toBe('true');
    expect(names()).toEqual(['Bless']);
  });

  it('a searchable multi-select dropdown filters options, toggles checkboxes, and shows removable chips', () => {
    mount();
    const trigger = root.querySelector<HTMLButtonElement>('#filter-stats-immunities-conditions-trigger')!;
    expect(root.querySelector('label[for="filter-stats-immunities-conditions-trigger"]')?.textContent?.trim()).toBe('Condition immunities');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    act(() => trigger.click());
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const search = root.querySelector<HTMLInputElement>('#filter-stats-immunities-conditions-search')!;
    act(() => {
      search.value = 'poi';
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const checkboxes = [...root.querySelectorAll<HTMLInputElement>('#filter-stats-immunities-conditions-panel input[type="checkbox"]')];
    expect(checkboxes).toHaveLength(1);
    act(() => {
      checkboxes[0]!.checked = true;
      checkboxes[0]!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(names()).toEqual(['Lich']);
    expect(chip('Poisoned').getAttribute('aria-pressed')).toBe('true');
    act(() => chip('Poisoned').click());
    expect(names()).toEqual(['Goblin', 'Lich']);
  });

  it('hides Source and Author dropdowns until Homebrew is checked', () => {
    mount();
    expect(root.querySelector('#filter-source-trigger')).toBeNull();
    expect(root.querySelector('#filter-author-trigger')).toBeNull();
    const hb = root.querySelector<HTMLInputElement>('#filter-sources-homebrew')!;
    act(() => {
      hb.checked = true;
      hb.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(root.querySelector('#filter-source-trigger')).not.toBeNull();
    expect(root.querySelector('#filter-author-trigger')).not.toBeNull();
  });
});
