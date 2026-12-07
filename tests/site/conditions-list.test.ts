// @vitest-environment happy-dom
// Selectable list and preview pane for the Conditions rules page (docs/site.md#rules-pages):
// search folding, selection, keyboard navigation, Includes chip switching, hash sync on load and
// hashchange, desktop pane vs < 69rem modal bottom drawer, Caused by disclosures, and Escape/Close
// focus restoration.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ConditionsList from '../../site/src/components/rules/ConditionsList.tsx';
import type { ConditionItem } from '../../site/src/lib/condition.ts';

const conditions: ConditionItem[] = [
  {
    id: 'blinded',
    name: 'Blinded',
    intro: 'While you have the Blinded condition, you experience the following effects.',
    effectCount: '2 effects',
    effectSummary: 'Can’t See · Attacks Affected',
    effects: [
      { name: 'Can’t See', html: '<p><em><strong>Can’t See.</strong></em> You can’t see.</p>' },
      { name: 'Attacks Affected', html: '<p><em><strong>Attacks Affected.</strong></em> Attack rolls have Advantage.</p>' },
    ],
    includes: [],
    causedBy: {
      buckets: [
        {
          label: 'Creatures',
          type: 'creature',
          entries: [
            { key: 'creature/grimlock', name: 'Grimlock', path: 'dnd-5e-2024/creature/grimlock/', type: 'creature', official: true, keyLine: 'CR 1/4 · Aberration' },
          ],
        },
        {
          label: 'Spells',
          type: 'spell',
          entries: [
            { key: 'spell/blindness-deafness', name: 'Blindness/Deafness', path: 'dnd-5e-2024/spell/blindness-deafness/', type: 'spell', official: true, keyLine: 'Level 2 Transmutation' },
          ],
        },
      ],
      total: 2,
      totalLabel: '2 entries',
      immuneCreatureCount: 4,
      immuneUrl: 'dnd-5e-2024/creature/?f.stats.immunities.conditions=condition/blinded',
      immuneLabel: 'Browse 4 immune creatures',
    },
  },
  {
    id: 'incapacitated',
    name: 'Incapacitated',
    intro: 'While you have the Incapacitated condition, you experience the following effects.',
    effectCount: '4 effects',
    effectSummary: 'Inactive · No Concentration · Speechless · Surprised',
    effects: [
      { name: 'Inactive', html: '<p><em><strong>Inactive.</strong></em> You can’t take actions.</p>' },
    ],
    includes: [],
    causedBy: {
      buckets: [],
      total: 0,
      totalLabel: '0 entries',
      immuneCreatureCount: 0,
    },
  },
  {
    id: 'petrified',
    name: 'Petrified',
    intro: 'While you have the Petrified condition, you experience the following effects.',
    effectCount: '2 effects',
    effectSummary: 'Incapacitated · Poison Immunity',
    effects: [
      { name: 'Incapacitated', html: '<p><em><strong>Incapacitated.</strong></em> You have the Incapacitated condition.</p>' },
      { name: 'Poison Immunity', html: '<p><em><strong>Poison Immunity.</strong></em> You have Immunity to Poisoned.</p>' },
    ],
    includes: [{ id: 'incapacitated', name: 'Incapacitated' }],
    causedBy: {
      buckets: [
        {
          label: 'Creatures',
          type: 'creature',
          entries: [
            { key: 'creature/medusa', name: 'Medusa', path: 'dnd-5e-2024/creature/medusa/', type: 'creature', official: true, keyLine: 'CR 6 · Monstrosity' },
          ],
        },
      ],
      total: 1,
      totalLabel: '1 entry',
      immuneCreatureCount: 2,
      immuneUrl: 'dnd-5e-2024/creature/?f.stats.immunities.conditions=condition/petrified',
      immuneLabel: 'Browse 2 immune creatures',
    },
  },
  {
    id: 'stunned',
    name: 'Stunned',
    intro: 'While you have the Stunned condition, you experience the following effects.',
    effectCount: '1 effect',
    effectSummary: 'Naïve Defense',
    effects: [
      { name: 'Naïve Defense', html: '<p><em><strong>Naïve Defense.</strong></em> Attacks have Advantage.</p>' },
    ],
    includes: [{ id: 'incapacitated', name: 'Incapacitated' }],
    causedBy: {
      buckets: [],
      total: 0,
      totalLabel: '0 entries',
      immuneCreatureCount: 0,
    },
  },
];

let root: HTMLElement;
beforeEach(() => {
  window.history.replaceState(null, '', '/dnd-5e-2024/rules/conditions/');
  root = document.body.appendChild(document.createElement('div'));
});

afterEach(() => {
  act(() => render(null, root));
  root.remove();
  vi.restoreAllMocks();
});

const mount = async (modal = false, list = conditions) => {
  await act(() => {
    render(h(ConditionsList, { conditions: list, base: '/ttrpg-library/', sourceLabel: 'SRD 5.2', modal }), root);
  });
};

const rows = () => [...root.querySelectorAll<HTMLLIElement>('.conditions-list__row')];
const row = (id: string) => root.querySelector<HTMLLIElement>(`#condition-${id}`)!;
const rowBtn = (id: string) => row(id).querySelector<HTMLButtonElement>('.conditions-list__pick')!;
const pane = () => root.querySelector<HTMLElement>('.preview-pane');
const paneName = () => pane()?.querySelector('.preview-pane__name')?.textContent;
const searchInput = () => root.querySelector<HTMLInputElement>('#conditions-find')!;

const key = (target: HTMLElement, k: string) =>
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  });

const click = (target: HTMLElement) =>
  act(() => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

const input = (el: HTMLInputElement, value: string) =>
  act(() => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

describe('ConditionsList', () => {
  it('filters by condition name and effect headings using accent/case folding', async () => {
    await mount(false);
    expect(rows()).toHaveLength(4);

    // Match by effect heading ("Poison Immunity")
    await input(searchInput(), 'poison immunity');
    expect(rows().map((r) => r.dataset.condition)).toEqual(['petrified']);

    // Accent folding ("Naïve Defense" matches "NAIVE")
    await input(searchInput(), 'NAIVE');
    expect(rows().map((r) => r.dataset.condition)).toEqual(['stunned']);

    // Empty state + clear button
    await input(searchInput(), 'nonexistent');
    expect(rows()).toHaveLength(0);
    expect(root.querySelector('.conditions-list__empty-text')?.textContent).toContain('No conditions match');
    await click(root.querySelector<HTMLButtonElement>('.conditions-list__empty button')!);
    expect(rows()).toHaveLength(4);
  });

  it('selects rows on click, updates preview pane, and syncs hash with history.replaceState', async () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    await mount(false);
    expect(pane()!.tagName).toBe('SECTION');
    expect(paneName()).toBe('Blinded');

    await click(rowBtn('petrified'));
    expect(paneName()).toBe('Petrified');
    expect(row('petrified').getAttribute('data-selected')).toBe('true');
    expect(rowBtn('petrified').getAttribute('aria-pressed')).toBe('true');
    expect(replaceSpy).toHaveBeenLastCalledWith(null, '', '/dnd-5e-2024/rules/conditions/#condition-petrified');
    expect(window.location.hash).toBe('#condition-petrified');
  });

  it('supports roving tabIndex and keyboard navigation (ArrowDown, ArrowUp, Enter, Space, Escape)', async () => {
    await mount(false);
    expect(rows().map((r) => r.querySelector<HTMLButtonElement>('.conditions-list__pick')!.tabIndex)).toEqual([0, -1, -1, -1]);

    rowBtn('blinded').focus();
    await key(rowBtn('blinded'), 'ArrowDown');
    expect(document.activeElement).toBe(rowBtn('incapacitated'));
    expect(paneName()).toBe('Incapacitated');
    expect(rowBtn('incapacitated').tabIndex).toBe(0);

    await key(rowBtn('incapacitated'), 'ArrowDown');
    expect(document.activeElement).toBe(rowBtn('petrified'));
    expect(paneName()).toBe('Petrified');

    await key(rowBtn('petrified'), 'ArrowUp');
    expect(document.activeElement).toBe(rowBtn('incapacitated'));
    expect(paneName()).toBe('Incapacitated');

    // Escape closes desktop pane and keeps focus on the row
    await key(rowBtn('incapacitated'), 'Escape');
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(rowBtn('incapacitated'));

    // Enter re-opens preview
    await key(rowBtn('incapacitated'), 'Enter');
    expect(paneName()).toBe('Incapacitated');
  });

  it('switches selection and updates hash when clicking Includes chips in rows or preview pane', async () => {
    await mount(false);
    await input(searchInput(), 'petri');
    expect(rows().map((r) => r.dataset.condition)).toEqual(['petrified']);

    // Clicking the Includes chip in Petrified's row clears search so Incapacitated is visible and selected
    const rowChip = row('petrified').querySelector<HTMLButtonElement>('.conditions-list__chip')!;
    await click(rowChip);
    expect(searchInput().value).toBe('');
    expect(paneName()).toBe('Incapacitated');
    expect(window.location.hash).toBe('#condition-incapacitated');

    // Clicking Includes chip inside the preview pane switches selection too
    await click(rowBtn('stunned'));
    expect(paneName()).toBe('Stunned');
    const paneChip = pane()!.querySelector<HTMLButtonElement>('.conditions-list__chip')!;
    await click(paneChip);
    expect(paneName()).toBe('Incapacitated');
    expect(window.location.hash).toBe('#condition-incapacitated');
  });

  it('renders Caused by disclosures with EntryRow links, immune creatures filter link, and Copy link', async () => {
    const toast = document.body.appendChild(document.createElement('div'));
    toast.id = 'toast';
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await mount(false);
    expect(paneName()).toBe('Blinded');
    const buckets = [...pane()!.querySelectorAll<HTMLDetailsElement>('.conditions-preview__bucket')];
    expect(buckets).toHaveLength(2);
    expect(buckets.map((b) => b.querySelector('.conditions-preview__bucket-label')?.textContent)).toEqual(['Creatures', 'Spells']);
    expect(pane()!.querySelector('.entry-row a')?.getAttribute('href')).toBe('/ttrpg-library/dnd-5e-2024/creature/grimlock/');

    // Zero dead "#" links
    const hrefs = [...pane()!.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs.every((h) => h && h !== '#')).toBe(true);

    // Immune creatures filter link
    const immune = pane()!.querySelector<HTMLAnchorElement>('.conditions-preview__immune a')!;
    expect(immune.getAttribute('href')).toBe('/ttrpg-library/dnd-5e-2024/creature/?f.stats.immunities.conditions=condition/blinded');
    expect(immune.textContent).toContain('Browse 4 immune creatures');

    // Copy link
    await click(pane()!.querySelector<HTMLButtonElement>('.conditions-preview__copy')!);
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/dnd-5e-2024/rules/conditions/#condition-blinded`);
    expect(toast.textContent).toBe('Link to Blinded copied');

    toast.remove();
    vi.unstubAllGlobals();
  });

  it('selects #condition-<id> on initial load, scrolls row into view, and responds to hashchange', async () => {
    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;
    window.history.replaceState(null, '', '/dnd-5e-2024/rules/conditions/#condition-petrified');

    await mount(false);
    expect(paneName()).toBe('Petrified');
    expect(row('petrified').getAttribute('data-selected')).toBe('true');
    expect(scrollSpy).toHaveBeenCalled();

    // Filter out Stunned, then trigger hashchange to #condition-stunned
    await input(searchInput(), 'blind');
    expect(rows().map((r) => r.dataset.condition)).toEqual(['blinded']);

    scrollSpy.mockClear();
    await act(() => {
      window.history.replaceState(null, '', '/dnd-5e-2024/rules/conditions/#condition-stunned');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(searchInput().value).toBe('');
    expect(paneName()).toBe('Stunned');
    expect(row('stunned').getAttribute('data-selected')).toBe('true');
    expect(scrollSpy).toHaveBeenCalled();
  });

  it('uses modal bottom Drawer below 69rem, opens on hash/click, and restores focus on Escape and Close', async () => {
    await mount(true);
    // Initially closed on mobile without a hash
    expect(pane()).toBeNull();

    // Click opens modal bottom Drawer
    rowBtn('blinded').focus();
    await click(rowBtn('blinded'));
    const dialog = pane();
    expect(dialog).not.toBeNull();
    expect(dialog!.tagName).toBe('DIALOG');
    expect(dialog!.classList.contains('drawer--bottom')).toBe(true);
    expect(paneName()).toBe('Blinded');

    // Escape closes Drawer and restores focus to row button
    await key(dialog!, 'Escape');
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(rowBtn('blinded'));

    // Close button closes Drawer and restores focus to row button
    await click(rowBtn('petrified'));
    expect(paneName()).toBe('Petrified');
    await click(pane()!.querySelector<HTMLButtonElement>('.preview-pane__close')!);
    expect(pane()).toBeNull();
    expect(document.activeElement).toBe(rowBtn('petrified'));

    // hashchange on mobile opens the modal Drawer
    await act(() => {
      window.history.replaceState(null, '', '/dnd-5e-2024/rules/conditions/#condition-stunned');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(pane()!.tagName).toBe('DIALOG');
    expect(paneName()).toBe('Stunned');
  });
});
