// @vitest-environment happy-dom
// The Library's Filters and Rules panels on phones and tablets (docs/site.md#gallery "Layout"):
// each button toggles its panel, only one panel opens at a time, focus moves into a panel on open
// and back to its button on close or Escape, and a click outside closes the open panel.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Gallery, { type RulesLink } from '../../../site/src/components/gallery/Gallery.tsx';
import { record } from './helpers.ts';

const records = [
  record({ id: 'lich', name: 'Lich', author: 'publisher', facets: { 'stats.cr': 21 } }),
  record({ id: 'goblin', name: 'Goblin', author: 'publisher', facets: { 'stats.cr': 0.25 } }),
];
const rules: RulesLink[] = [
  { title: 'Glossary', href: '/ttrpg-library/dnd-5e-2024/rules/glossary/' },
  { title: 'Conditions', href: '/ttrpg-library/dnd-5e-2024/rules/conditions/' },
];

let root: HTMLElement;
beforeEach(() => {
  root = document.body.appendChild(document.createElement('div'));
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
});

const mount = (givenRules: RulesLink[] = rules) =>
  act(() => render(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, initialQuery: '', ruleset: 'dnd-5e-2024', rules: givenRules }), root));

const filtersToggle = () => root.querySelector<HTMLButtonElement>('.gallery__filters-toggle')!;
const rulesToggle = () => root.querySelector<HTMLButtonElement>('.gallery__rules-toggle');
const filtersPanel = () => root.querySelector<HTMLElement>('#gallery-filters')!;
const rulesPanel = () => root.querySelector<HTMLElement>('#gallery-rules-panel');

describe('Library Filters and Rules panels (docs/site.md#gallery "Layout")', () => {
  it('opens Filters, moves focus into it, and returns focus to the button on Escape', () => {
    mount();
    expect(filtersToggle().getAttribute('aria-expanded')).toBe('false');
    expect(filtersPanel().hasAttribute('data-open')).toBe(false);

    act(() => filtersToggle().click());
    expect(filtersToggle().getAttribute('aria-expanded')).toBe('true');
    expect(filtersPanel().hasAttribute('data-open')).toBe(true);
    expect(filtersPanel().contains(document.activeElement)).toBe(true);

    act(() => void filtersPanel().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(filtersToggle().getAttribute('aria-expanded')).toBe('false');
    expect(filtersPanel().hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).toBe(filtersToggle());
  });

  it('opens Rules, moves focus into it, and returns focus to the button on Escape', () => {
    mount();
    expect(rulesToggle()?.getAttribute('aria-expanded')).toBe('false');
    expect(rulesPanel()?.hasAttribute('data-open')).toBe(false);

    act(() => rulesToggle()!.click());
    expect(rulesToggle()!.getAttribute('aria-expanded')).toBe('true');
    expect(rulesPanel()!.hasAttribute('data-open')).toBe(true);
    expect(rulesPanel()!.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.textContent).toBe('Glossary');

    act(() => void rulesPanel()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(rulesToggle()!.getAttribute('aria-expanded')).toBe('false');
    expect(rulesPanel()!.hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).toBe(rulesToggle());
  });

  it('closes a panel when its toggle is clicked again, keeping focus on the button', () => {
    mount();
    act(() => filtersToggle().click());
    expect(filtersPanel().hasAttribute('data-open')).toBe(true);

    act(() => filtersToggle().click());
    expect(filtersPanel().hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).toBe(filtersToggle());
  });

  it('keeps at most one panel open at a time, moving focus into the newly opened panel', () => {
    mount();
    act(() => filtersToggle().click());
    expect(filtersPanel().hasAttribute('data-open')).toBe(true);
    expect(rulesPanel()!.hasAttribute('data-open')).toBe(false);

    act(() => rulesToggle()!.click());
    expect(filtersPanel().hasAttribute('data-open')).toBe(false);
    expect(filtersToggle().getAttribute('aria-expanded')).toBe('false');
    expect(rulesPanel()!.hasAttribute('data-open')).toBe(true);
    expect(rulesToggle()!.getAttribute('aria-expanded')).toBe('true');
    expect(rulesPanel()!.contains(document.activeElement)).toBe(true);

    act(() => filtersToggle().click());
    expect(rulesPanel()!.hasAttribute('data-open')).toBe(false);
    expect(filtersPanel().hasAttribute('data-open')).toBe(true);
    expect(filtersPanel().contains(document.activeElement)).toBe(true);
  });

  it('closes an open panel on a click outside the menu without pulling focus back', () => {
    mount();
    act(() => rulesToggle()!.click());
    expect(rulesPanel()!.hasAttribute('data-open')).toBe(true);

    const results = root.querySelector('.gallery__results')!;
    act(() => void results.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    expect(rulesPanel()!.hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).not.toBe(rulesToggle());
  });

  it('omits the Rules toggle and panel when the ruleset has no rules pages', () => {
    mount([]);
    expect(rulesToggle()).toBeNull();
    expect(rulesPanel()).toBeNull();
  });
});
