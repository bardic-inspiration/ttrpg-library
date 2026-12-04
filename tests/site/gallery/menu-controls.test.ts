// @vitest-environment happy-dom
// A type's list as a reader uses it (docs/site.md#gallery "Filters", "Active filters", "The table"):
// the filter buttons and their popovers, a toggle in the toolbar, Find, presets, the active filters
// bar, Clear all, Add to collection, and sorting by a header, rendered into happy-dom and clicked.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Gallery from '../../../site/src/components/gallery/Gallery.tsx';
import type { FacetData, LibraryRecord } from '../../../site/src/lib/gallery/config.ts';
import { CART_STORAGE_KEY, readCart, resetPageCart, writeCart } from '../../../site/src/lib/cart.ts';
import { TOAST_ID } from '../../../site/src/lib/toast.ts';
import { record } from './helpers.ts';

const records: LibraryRecord[] = [
  record({ id: 'lich', name: 'Lich', author: 'publisher', source: 'SRD 5.2', facets: { 'stats.cr': 21, 'stats.size': ['medium'], 'stats.creatureType': 'undead', 'stats.immunities.conditions': ['condition/poisoned', 'condition/charmed'] } }),
  record({ id: 'goblin', name: 'Goblin', author: 'publisher', source: 'SRD 5.2', facets: { 'stats.cr': 0.25, 'stats.size': ['small'], 'stats.creatureType': 'humanoid' } }),
  record({ id: 'ogre', name: 'Ogre', author: 'publisher', source: 'SRD 5.2', facets: { 'stats.cr': 2, 'stats.size': ['large'], 'stats.creatureType': 'giant' } }),
  record({ id: 'troll', name: 'Troll', author: 'publisher', source: 'SRD 5.2', facets: { 'stats.cr': 5, 'stats.size': ['large'], 'stats.creatureType': 'giant' } }),
  record({ id: 'chimera', name: 'Chimera', author: 'publisher', source: 'SRD 5.2', facets: { 'stats.cr': 6, 'stats.size': ['large'], 'stats.creatureType': 'monstrosity' } }),
  record({ id: 'scree-pika', name: 'Scree Pika', author: 'bardic-inspiration', source: "Bardic's Compendium of Test Fixtures", facets: { 'stats.cr': 0, 'stats.size': ['tiny'], 'stats.creatureType': 'beast' } }),
  record({ id: 'fireball', name: 'Fireball', type: 'spell', author: 'publisher', facets: { 'stats.level': 3, 'stats.duration.concentration': false } }),
  record({ id: 'bless', name: 'Bless', type: 'spell', author: 'publisher', facets: { 'stats.level': 1, 'stats.duration.concentration': true } }),
];
const facetData: FacetData = { names: { 'condition/poisoned': 'Poisoned', 'condition/charmed': 'Charmed' }, groups: {}, publishers: {}, chips: {} };

let root: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  resetPageCart();
  root = document.body.appendChild(document.createElement('div'));
  const toast = document.body.appendChild(document.createElement('div'));
  toast.id = TOAST_ID;
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
  document.getElementById(TOAST_ID)?.remove();
});

const mount = (initialQuery = '', type = 'creature') =>
  act(() => render(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, facetData, initialQuery, ruleset: 'dnd-5e-2024', type }), root));
const names = () => [...root.querySelectorAll('.list-table__name a')].map((n) => n.textContent?.trim());
const button = (text: string, scope: ParentNode = root) =>
  [...scope.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(text))!;
const popover = () => root.querySelector<HTMLElement>('.popover');
const chipLabels = () => [...root.querySelectorAll('.filter-chip')].map((c) => c.textContent?.replace(' ×', '').trim());
const open = (label: string) => act(() => button(label, root.querySelector('.toolbar__filters')!).click());

describe('the filter buttons', () => {
  it('lists Source, then the type’s filters; a fresh list shows official entries only', () => {
    mount();
    const labels = [...root.querySelectorAll('.toolbar__filters .filter-button')].map((b) => b.firstChild?.textContent);
    expect(labels).toEqual(['Source', 'CR', 'Creature type', 'Size', 'Condition immunities']);
    expect(names()).not.toContain('Scree Pika');
  });

  it('opens a non-modal dialog named for the filter, moves focus into it, and Escape closes it and returns focus', () => {
    mount();
    open('Creature type');
    const dialog = popover()!;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Creature type');
    expect(button('Creature type').getAttribute('aria-expanded')).toBe('true');
    expect(dialog.contains(document.activeElement)).toBe(true);
    act(() => void dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(popover()).toBeNull();
    expect(document.activeElement).toBe(button('Creature type'));
  });

  it('closes on a click outside, keeping focus where it went', () => {
    mount();
    open('Size');
    act(() => void document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    expect(popover()).toBeNull();
  });

  it('applies a value at once and keeps the popover open, showing the count on its button', () => {
    mount();
    open('Creature type');
    act(() => (root.querySelector<HTMLInputElement>('#filter-stats-creatureType-giant')!).click());
    expect(names()).toEqual(['Ogre', 'Troll']);
    expect(popover()).not.toBeNull();
    expect(button('Creature type').getAttribute('data-active')).toBe('true');
    expect(button('Creature type').querySelector('.filter-button__count')?.textContent).toBe('1 chosen');
  });

  it('dims values with no matches', () => {
    mount('?f.stats.creatureType=giant');
    open('Size');
    const tiny = [...popover()!.querySelectorAll('li')].find((li) => li.textContent?.startsWith('Small'));
    expect(tiny?.hasAttribute('data-empty')).toBe(true);
  });

  it('chooses a CR preset, showing its range on the button: 5–10 shows the creatures from CR 5 to 10', () => {
    mount();
    open('CR');
    expect(document.activeElement?.id).toBe('filter-stats-cr-min');
    const presets = [...popover()!.querySelectorAll('.menu__chips .chip')].map((c) => c.textContent);
    expect(presets).toEqual(['0–1', '2–4', '5–10', '11–16', '17+']);
    act(() => button('5–10', popover()!).click());
    expect(names()).toEqual(['Troll', 'Chimera']);
    expect(button('CR').querySelector('.filter-button__range')?.textContent).toBe('5–10');
    expect(button('5–10', popover()!).getAttribute('aria-pressed')).toBe('true');
    act(() => button('17+', popover()!).click());
    expect(names()).toEqual(['Lich']);
    expect(button('CR').querySelector('.filter-button__range')?.textContent).toBe('17…');
  });

  it('shows a combobox as checkboxes under a Find field that narrows them', () => {
    mount();
    open('Condition immunities');
    const find = popover()!.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(document.activeElement).toBe(find);
    expect([...popover()!.querySelectorAll('.menu__value label')].map((l) => l.firstChild?.textContent?.trim())).toEqual(['Charmed', 'Poisoned']);
    act(() => {
      find.value = 'poi';
      find.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect([...popover()!.querySelectorAll('.menu__value label')].map((l) => l.firstChild?.textContent?.trim())).toEqual(['Poisoned']);
    act(() => popover()!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(names()).toEqual(['Lich']);
  });

  it('shows Scree Pika with Homebrew checked in Source, with the HB tag', () => {
    mount();
    open('Source');
    act(() => root.querySelector<HTMLInputElement>('#filter-sources-homebrew')!.click());
    expect(names()).toContain('Scree Pika');
    const pika = [...root.querySelectorAll('tbody tr')].find((tr) => tr.textContent?.includes('Scree Pika'))!;
    expect(pika.querySelector('.hb-tag')).not.toBeNull();
  });

  it('a toggle is a pressed button in the toolbar that filters to true', () => {
    mount('', 'spell');
    const toggle = button('Concentration', root.querySelector('.toolbar__filters')!);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    act(() => toggle.click());
    expect(names()).toEqual(['Bless']);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('the active filters bar', () => {
  it('shows a chip per active value, each removing its value', () => {
    mount('?q=r&f.stats.cr=1..10&f.stats.creatureType=giant,monstrosity');
    expect(chipLabels()).toEqual(['“r”', 'CR 1–10', 'Giant', 'Monstrosity']);
    expect(names()).toEqual(['Ogre', 'Troll', 'Chimera']);
    act(() => button('Monstrosity', root.querySelector('.active-filters')!).click());
    expect(chipLabels()).toEqual(['“r”', 'CR 1–10', 'Giant']);
    expect(names()).toEqual(['Ogre', 'Troll']);
    act(() => button('“r”', root.querySelector('.active-filters')!).click());
    expect(root.querySelector<HTMLInputElement>('#gallery-q')!.value).toBe('');
  });

  it('names Sources other than the default, and removing the last returns to the default', () => {
    mount('?f.source=bardic%27s%20compendium%20of%20test%20fixtures');
    expect(chipLabels()).toEqual(["Source: Bardic's Compendium of Test Fixtures"]);
    expect(names()).toEqual(['Scree Pika']);
    act(() => button('Source:', root.querySelector('.active-filters')!).click());
    expect(chipLabels()).toEqual([]);
    expect(names()).not.toContain('Scree Pika');
    expect(names()).toContain('Lich');
  });

  it('Clear all returns to a fresh list: no search or filters, official only, the hint showing', () => {
    mount('?q=o&f.ruleset=dnd-5e-2024&f.stats.creatureType=giant');
    act(() => button('Clear all').click());
    expect(root.querySelector<HTMLInputElement>('#gallery-q')!.value).toBe('');
    expect(names()).toEqual(['Goblin', 'Ogre', 'Troll', 'Chimera', 'Lich']);
    expect(root.querySelector('.active-filters')!.hasAttribute('data-hint')).toBe(true);
  });

  it('Add <n> to collection adds the list’s entries in its order, skipping those already in, and says so', () => {
    writeCart(['dnd-5e-2024/creature/troll']);
    mount('?f.stats.creatureType=giant,monstrosity&sort=stats.cr:desc');
    const add = button('Add 3 to collection');
    expect(add).toBeDefined();
    act(() => add.click());
    expect(readCart()).toEqual(['dnd-5e-2024/creature/troll', 'dnd-5e-2024/creature/chimera', 'dnd-5e-2024/creature/ogre']);
    expect(JSON.parse(localStorage.getItem(CART_STORAGE_KEY)!)).toHaveLength(3);
    expect(document.getElementById(TOAST_ID)!.textContent).toBe('Added 2 entries to your collection');
  });

  it('offers Add to collection only while filters narrow the list', () => {
    mount();
    expect(button('Add ')).toBeUndefined();
  });
});

describe('sorting by a header', () => {
  it('sorts ascending, then descending, marking the column with aria-sort', () => {
    mount();
    const head = () => [...root.querySelectorAll<HTMLElement>('th[scope="col"]')].find((th) => th.textContent?.startsWith('Name'))!;
    act(() => head().querySelector('button')!.click());
    expect(names()).toEqual(['Chimera', 'Goblin', 'Lich', 'Ogre', 'Troll']);
    expect(head().getAttribute('aria-sort')).toBe('ascending');
    act(() => head().querySelector('button')!.click());
    expect(names()).toEqual(['Troll', 'Ogre', 'Lich', 'Goblin', 'Chimera']);
    expect(head().getAttribute('aria-sort')).toBe('descending');
  });

  it('reverses with the Sort direction button', () => {
    mount();
    act(() => root.querySelector<HTMLButtonElement>('.toolbar__direction')!.click());
    expect(names()).toEqual(['Lich', 'Chimera', 'Troll', 'Ogre', 'Goblin']);
  });
});

describe('the Type dropdown, off a type’s page (the style guide’s gallery)', () => {
  it('changes type, clearing the old type’s filters, keeping the search and Sources, and opening the new type’s view', () => {
    act(() => render(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, facetData, initialQuery: '?q=l&f.stats.cr=20..&f.author=publisher,homebrew', ruleset: 'dnd-5e-2024' }), root));
    const select = root.querySelector<HTMLSelectElement>('#gallery-type')!;
    expect(names()).toEqual(['Lich']);
    act(() => {
      select.value = 'dnd-5e-2024/spell';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(names()).toEqual(['Bless', 'Fireball']);
    expect(root.querySelector<HTMLInputElement>('#gallery-q')!.value).toBe('l');
    expect(root.querySelector<HTMLSelectElement>('#gallery-sort')!.value).toBe('stats.level');
  });
});
