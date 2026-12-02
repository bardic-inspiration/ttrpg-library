// @vitest-environment happy-dom
// The Library's Filters panel on phones and tablets (docs/site.md#gallery "Layout"): its button
// toggles it, focus moves into it on open and back to the button on close or Escape, and a click
// outside closes it. The rules pages are in the contents sidebar, not the menu.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Gallery from '../../../site/src/components/gallery/Gallery.tsx';
import { record } from './helpers.ts';

const records = [
  record({ id: 'lich', name: 'Lich', author: 'publisher', facets: { 'stats.cr': 21 } }),
  record({ id: 'goblin', name: 'Goblin', author: 'publisher', facets: { 'stats.cr': 0.25 } }),
];

let root: HTMLElement;
beforeEach(() => {
  root = document.body.appendChild(document.createElement('div'));
});
afterEach(() => {
  act(() => render(null, root));
  root.remove();
});

const mount = () => act(() => render(h(Gallery, { indexUrl: '/library.json', base: '/ttrpg-library/', records, initialQuery: '', ruleset: 'dnd-5e-2024' }), root));

const filtersToggle = () => root.querySelector<HTMLButtonElement>('.gallery__filters-toggle')!;
const filtersPanel = () => root.querySelector<HTMLElement>('#gallery-filters')!;

describe('Library Filters panel (docs/site.md#gallery "Layout")', () => {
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

  it('closes when its toggle is clicked again, keeping focus on the button', () => {
    mount();
    act(() => filtersToggle().click());
    expect(filtersPanel().hasAttribute('data-open')).toBe(true);

    act(() => filtersToggle().click());
    expect(filtersPanel().hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).toBe(filtersToggle());
  });

  it('closes on a click outside the menu without pulling focus back', () => {
    mount();
    act(() => filtersToggle().click());
    expect(filtersPanel().hasAttribute('data-open')).toBe(true);

    const results = root.querySelector('.gallery__results')!;
    act(() => void results.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    expect(filtersPanel().hasAttribute('data-open')).toBe(false);
    expect(document.activeElement).not.toBe(filtersToggle());
  });

  it('has no Rules toggle or panel, since the contents sidebar lists the rules pages', () => {
    mount();
    expect(root.querySelector('.gallery__rules-toggle')).toBeNull();
    expect(root.querySelector('.gallery__rules')).toBeNull();
  });
});
