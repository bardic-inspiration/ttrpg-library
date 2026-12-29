// @vitest-environment happy-dom
// A type's list as a reader uses it (docs/site/gallery.md#gallery "Filters", "Active filters", "The table"):
// the filter buttons and their popovers, a toggle in the toolbar, Find, presets, the active filters
// bar, Clear all, Add to collection, and sorting by a header, rendered into happy-dom and clicked.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Gallery from '#site/components/gallery/Gallery.tsx';
import type { FacetData, LibraryRecord } from '#site/lib/gallery/config.ts';
import { COLLECTION_STORAGE_KEY, readCollection, resetPageCollection, writeCollection } from '#site/lib/collection/store.ts';
import { TOAST_ID } from '#site/lib/shared/toast.ts';
import { record } from './helpers.ts';

const records: LibraryRecord[] = [
  record({ id: 'lich', name: 'Lich', author: 'publisher', source: 'SRD 5.2', facets: { 'stats.cr': 21, 'stats.size': ['medium'], 'stats.creatureType': 'undead', 'stats.immunities.damage': ['poison'], 'stats.immunities.conditions': ['condition/poisoned', 'condition/charmed'] } }),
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
  resetPageCollection();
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
const popover = () => root.querySelector<HTMLElement>('.floating--popover');
const chipLabels = () => [...root.querySelectorAll('.chip')].map((c) => c.textContent?.replace(' ×', '').trim());
const open = (label: string) => act(() => button(label, root.querySelector('.toolbar__filters')!).click());

describe('the filter buttons', () => {
  it('lists Source, then the type’s filters; a fresh list shows every entry, homebrew included', () => {
    mount();
    const labels = [...root.querySelectorAll('.toolbar__filters .filter-button')].map((b) => b.firstChild?.textContent);
    expect(labels).toEqual(['Source', 'CR', 'Creature type', 'Size', 'Damage immunities', 'Condition immunities']);
    expect(names()).toContain('Scree Pika');
  });

  it('opens a non-modal dialog named for the filter, moves focus into it, and Escape closes it and returns focus', () => {
    mount();
    open('Creature type');
    const dialog = popover()!;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('Creature type');
    expect(button('Creature type').getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(dialog);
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
    expect(button('Creature type').querySelector('.count')?.textContent).toBe('1 chosen');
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
    expect(document.activeElement).toBe(popover());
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
    expect(document.activeElement).toBe(popover());
    expect([...popover()!.querySelectorAll('.menu__value label')].map((l) => l.firstChild?.textContent?.trim())).toEqual(['Charmed', 'Poisoned']);
    act(() => {
      find.value = 'poi';
      find.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect([...popover()!.querySelectorAll('.menu__value label')].map((l) => l.firstChild?.textContent?.trim())).toEqual(['Poisoned']);
    act(() => popover()!.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
    expect(names()).toEqual(['Lich']);
  });

  it('shows Scree Pika with Homebrew checked in Source, with the HB tag, and hides it unchecked', () => {
    mount();
    open('Source');
    const homebrew = () => root.querySelector<HTMLInputElement>('#filter-sources-homebrew')!;
    expect(homebrew().checked).toBe(true);
    act(() => homebrew().click());
    expect(names()).not.toContain('Scree Pika');
    expect(names()).toContain('Lich');
    act(() => homebrew().click());
    expect(names()).toContain('Scree Pika');
    const pika = [...root.querySelectorAll('tbody tr')].find((tr) => tr.textContent?.includes('Scree Pika'))!;
    expect(pika.querySelector('.tag--short')).not.toBeNull();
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
  it('names each immunity on its chip, keeps the other on removal, and restores focus', () => {
    mount('?f.stats.immunities.damage=poison&f.stats.immunities.conditions=condition/poisoned');
    expect(chipLabels()).toEqual(['Damage immunities: Poison', 'Condition immunities: Poisoned']);
    const remove = (name: string) => act(() => {
      const chip = button(name, root.querySelector('.active-filters')!);
      chip.focus();
      chip.click();
    });
    remove('Damage immunities:');
    expect(chipLabels()).toEqual(['Condition immunities: Poisoned']);
    expect(document.activeElement).toBe(button('Condition immunities:', root.querySelector('.active-filters')!));
    remove('Condition immunities:');
    expect(chipLabels()).toEqual([]);
    expect(document.activeElement).toBe(root.querySelector('#gallery-q'));
  });

  it('clears an empty query from the results, keeping sort and returning focus to the name field', () => {
    mount('?q=xyzzy&sort=name:desc');
    expect(names()).toEqual([]);
    act(() => button('Clear all', root.querySelector('.no-results')!).click());
    expect(names()).toEqual(['Troll', 'Scree Pika', 'Ogre', 'Lich', 'Goblin', 'Chimera']);
    expect(document.activeElement).toBe(root.querySelector('#gallery-q'));
    expect(root.querySelector<HTMLInputElement>('#gallery-q')!.value).toBe('');
  });

  it('separates numeric levels from their counts', () => {
    mount('', 'spell');
    open('Level');
    expect(button('Level 3', popover()!).querySelector('.count')?.textContent).toBe('1 entry');
  });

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
    expect(names()).toContain('Scree Pika');
    expect(names()).toContain('Lich');
  });

  it('Clear all returns to a fresh list: no search or filters, every entry, the bar empty', () => {
    mount('?q=o&f.ruleset=dnd-5e-2024&f.stats.creatureType=giant');
    act(() => button('Clear all').click());
    expect(root.querySelector<HTMLInputElement>('#gallery-q')!.value).toBe('');
    expect(names()).toEqual(['Scree Pika', 'Goblin', 'Ogre', 'Troll', 'Chimera', 'Lich']);
    expect(root.querySelector('.active-filters')!.hasAttribute('data-empty')).toBe(true);
  });

  it('Add <n> to collection adds the list’s entries in its order, skipping those already in, and says so', () => {
    writeCollection(['dnd-5e-2024/creature/troll']);
    mount('?f.stats.creatureType=giant,monstrosity&sort=stats.cr:desc');
    const add = button('Add 3 to collection');
    expect(add).toBeDefined();
    act(() => add.click());
    expect(readCollection()).toEqual(['dnd-5e-2024/creature/troll', 'dnd-5e-2024/creature/chimera', 'dnd-5e-2024/creature/ogre']);
    expect(JSON.parse(localStorage.getItem(COLLECTION_STORAGE_KEY)!)).toHaveLength(3);
    expect(document.getElementById(TOAST_ID)!.textContent).toBe('Added 2 entries to your collection');
  });

  it('offers Add to collection only while filters narrow the list', () => {
    mount();
    expect(button('Add ')).toBeUndefined();
  });
});

describe('sorting by a header', () => {
  it('starts beside the grouped spell level, then keeps a manual choice and follows its trigger', () => {
    mount('', 'spell');
    const picker = () => root.querySelector<HTMLButtonElement>('.list-table__picker-button')!;
    expect(root.querySelectorAll('.list-table__group-title')).toHaveLength(2);
    expect(picker().textContent).toContain('School');
    act(() => picker().click());
    act(() => popover()!.querySelector<HTMLInputElement>('input[id="list-column-stats-level"]')!.click());
    expect(popover()).toBeNull();
    expect(picker().textContent).toContain('Level');
    expect(document.activeElement).toBe(picker());
    act(() => root.querySelector<HTMLButtonElement>('.toolbar__direction')!.click());
    expect(picker().textContent).toContain('Level');
    expect(names()).toEqual(['Fireball', 'Bless']);
  });

  it('sorts ascending, then descending, marking the column with aria-sort', () => {
    mount();
    const head = () => [...root.querySelectorAll<HTMLElement>('th[scope="col"]')].find((th) => th.textContent?.startsWith('Name'))!;
    act(() => head().querySelector('button')!.click());
    expect(names()).toEqual(['Chimera', 'Goblin', 'Lich', 'Ogre', 'Scree Pika', 'Troll']);
    expect(head().getAttribute('aria-sort')).toBe('ascending');
    act(() => head().querySelector('button')!.click());
    expect(names()).toEqual(['Troll', 'Scree Pika', 'Ogre', 'Lich', 'Goblin', 'Chimera']);
    expect(head().getAttribute('aria-sort')).toBe('descending');
  });

  it('opens Sort as a popover of radios that re-sorts at once, focus on the dialog', () => {
    mount();
    act(() => button('Sort').click());
    const dialog = popover()!;
    expect(dialog.getAttribute('aria-label')).toBe('Sort by');
    expect(dialog.textContent).toContain('Damage immunities');
    expect(dialog.textContent).toContain('Condition immunities');
    expect(document.activeElement).toBe(dialog);
    const radios = [...dialog.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.length).toBeGreaterThan(1);
    const before = names();
    act(() => radios.find((r) => !r.checked)!.click());
    expect(popover()).not.toBeNull();
    expect(names()).not.toEqual(before);
  });

  it('reverses with the Sort direction button', () => {
    mount();
    act(() => root.querySelector<HTMLButtonElement>('.toolbar__direction')!.click());
    expect(names()).toEqual(['Lich', 'Chimera', 'Troll', 'Ogre', 'Goblin', 'Scree Pika']);
  });
});

describe('the Type dropdown, off a type’s page (the style guide’s gallery)', () => {
  it('changes type, clearing the old type’s filters, keeping the search and Sources, and opening the new type’s view', () => {
    act(() => render(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, facetData, initialQuery: '?q=l&f.stats.cr=20..&f.author=publisher,homebrew', ruleset: 'dnd-5e-2024' }), root));
    act(() => button('Type').click());
    const spells = [...popover()!.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find((r) => r.id.endsWith('spell'))!;
    expect(names()).toEqual(['Lich']);
    act(() => spells.click());
    expect(names()).toEqual(['Bless', 'Fireball']);
    expect(root.querySelector<HTMLInputElement>('#gallery-q')!.value).toBe('l');
    expect(button('Sort').textContent).toContain('Level');
  });
});

describe('class segmented filter, ability strip, and legend', () => {
  const classRecords: LibraryRecord[] = [
    record({
      id: 'wizard',
      name: 'Wizard',
      type: 'class',
      author: 'publisher',
      source: 'SRD 5.2',
      facets: {
        'stats.primaryAbility.abilities': ['int'],
        'stats.hitDie': 'd6',
        'derived.casterType': 'full',
        'stats.savingThrows': ['int', 'wis'],
        'derived.subclassCount': 2,
      },
    }),
    record({
      id: 'paladin',
      name: 'Paladin',
      type: 'class',
      author: 'publisher',
      source: 'SRD 5.2',
      facets: {
        'stats.primaryAbility.abilities': ['str', 'cha'],
        'stats.hitDie': 'd10',
        'derived.casterType': 'half',
        'stats.savingThrows': ['wis', 'cha'],
        'derived.subclassCount': 2,
      },
    }),
    record({
      id: 'warlock',
      name: 'Warlock',
      type: 'class',
      author: 'publisher',
      source: 'SRD 5.2',
      facets: {
        'stats.primaryAbility.abilities': ['cha'],
        'stats.hitDie': 'd8',
        'derived.casterType': 'pact',
        'stats.savingThrows': ['wis', 'cha'],
        'derived.subclassCount': 1,
      },
    }),
    record({
      id: 'fighter',
      name: 'Fighter',
      type: 'class',
      author: 'publisher',
      source: 'SRD 5.2',
      facets: {
        'stats.primaryAbility.abilities': ['str', 'dex'],
        'stats.hitDie': 'd10',
        'derived.casterType': 'none',
        'stats.savingThrows': ['str', 'con'],
        'derived.subclassCount': 2,
      },
    }),
  ];

  const mountClasses = (initialQuery?: string) =>
    act(() => render(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records: classRecords, facetData, ...(initialQuery !== undefined && { initialQuery }), ruleset: 'dnd-5e-2024', type: 'class' }), root));

  const cardNames = () => [...root.querySelectorAll('.card__name a')].map((n) => n.textContent?.trim());

  it('renders Magic segmented control inline in toolbar, filters classes, updates URL and active chip, and clears with Any', () => {
    window.history.replaceState(null, '', '/ttrpg-library/dnd-5e-2024/class/');
    mountClasses();
    const group = root.querySelector('.toolbar__filters [role="group"][aria-label="Magic"]')!;
    expect(group).not.toBeNull();
    const options = [...group.querySelectorAll<HTMLButtonElement>('.segmented__option')];
    expect(options.map((b) => b.textContent?.trim())).toEqual(['Any', 'Full', 'Half', 'Pact', 'None']);
    expect(options[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(cardNames()).toEqual(['Fighter', 'Paladin', 'Warlock', 'Wizard']);

    act(() => options.find((b) => b.textContent?.trim() === 'Full')!.click());
    expect(cardNames()).toEqual(['Wizard']);
    expect(options.find((b) => b.textContent?.trim() === 'Full')!.getAttribute('aria-pressed')).toBe('true');
    expect(window.location.search).toBe('?f.derived.casterType=full');
    expect(chipLabels()).toEqual(['Magic: Full']);

    act(() => options[0]!.click());
    expect(cardNames()).toEqual(['Fighter', 'Paladin', 'Warlock', 'Wizard']);
    expect(options[0]!.getAttribute('aria-pressed')).toBe('true');
    expect(window.location.search).toBe('');
    expect(chipLabels()).toEqual([]);

    act(() => options.find((b) => b.textContent?.trim() === 'Pact')!.click());
    expect(cardNames()).toEqual(['Warlock']);
    act(() => button('Magic: Pact', root.querySelector('.active-filters')!).click());
    expect(cardNames()).toEqual(['Fighter', 'Paladin', 'Warlock', 'Wizard']);
    expect(window.location.search).toBe('');
    window.history.replaceState(null, '', '/');
  });

  it('renders the ability-strip legend in cards view and each class card’s 6-cell ability strip, accessible text, and footer metadata', () => {
    mountClasses('');
    const legend = root.querySelector('.page-hero .ability-legend');
    expect(legend).not.toBeNull();
    expect(legend!.textContent).toContain('Primary ability');
    expect(legend!.textContent).toContain('Saving throw');

    const wizard = [...root.querySelectorAll('article.card')].find((c) => c.textContent?.includes('Wizard'))!;
    const cells = [...wizard.querySelectorAll('.card__ability')];
    expect(cells.map((c) => c.textContent?.trim())).toEqual(['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']);
    expect(cells.filter((c) => c.hasAttribute('data-primary')).map((c) => c.textContent?.trim())).toEqual(['INT']);
    expect(cells.filter((c) => c.querySelector('.card__ability-dot')).map((c) => c.textContent?.trim())).toEqual(['INT', 'WIS']);
    expect(wizard.querySelector('.card__abilities .visually-hidden')?.textContent).toBe('Primary ability: Intelligence. Saving throws: Intelligence and Wisdom');
    expect(wizard.querySelector('.card__meta')?.textContent).toContain('Full caster · slots to level 9');
    expect(wizard.querySelector('.card__meta')?.textContent).toContain('2 subclasses');

    // The strip and both footer lines share the footer pinned to the card's foot.
    expect([...wizard.querySelector('.card__footer')!.children].map((c) => c.className)).toEqual(['card__abilities', 'card__meta', 'card__foot']);

    const warlock = [...root.querySelectorAll('article.card')].find((c) => c.textContent?.includes('Warlock'))!;
    expect(warlock.querySelector('.card__meta')?.textContent).toContain('Pact Magic · slots to level 5');
    expect(warlock.querySelector('.card__meta')?.textContent).toContain('1 subclass');

    // Switching to table view hides the card ability legend.
    act(() => root.querySelector<HTMLButtonElement>('[aria-label="Layout"] .segmented__option')!.click());
    expect(root.querySelector('.ability-legend')).toBeNull();
  });
});
