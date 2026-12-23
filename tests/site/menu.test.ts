// @vitest-environment happy-dom
// The menu (docs/site/components.md#component-reference "Menu"): it lists exactly its items, runs one and closes,
// closes on Escape, and returns focus to its button.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Menu from '#site/components/shared/Menu.tsx';

let root: HTMLElement;
beforeEach(() => {
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  render(null, root);
  root.remove();
});

const trigger = () => root.querySelector<HTMLButtonElement>('button[aria-controls]')!;
const items = () => [...root.querySelectorAll<HTMLButtonElement>('.menu__item')];

describe('Menu', () => {
  it('opens to exactly its items, runs one, and closes with focus on its button', async () => {
    const run = vi.fn();
    await act(() => render(h(Menu, { id: 'm', label: 'More', items: [{ label: 'Download', onSelect: run }, { label: 'Fork', onSelect: () => undefined }] }), root));
    expect(items()).toEqual([]);
    await act(() => trigger().click());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(items().map((b) => b.textContent)).toEqual(['Download', 'Fork']);
    // In the top layer, where a sticky header's blur can't offset it.
    expect(root.querySelector('.floating')!.getAttribute('popover')).toBe('manual');
    await act(() => items()[0]!.click());
    expect(run).toHaveBeenCalledOnce();
    expect(items()).toEqual([]);
    expect(document.activeElement).toBe(trigger());
  });

  it('moves between items by arrow key and closes on Escape, returning focus', async () => {
    await act(() => render(h(Menu, { id: 'm', label: 'More', items: [{ label: 'A', onSelect: () => undefined }, { label: 'B', onSelect: () => undefined }] }), root));
    await act(() => trigger().click());
    items()[0]!.focus();
    await act(() => { items()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
    expect(document.activeElement).toBe(items()[1]);
    await act(() => { items()[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(items()).toEqual([]);
    expect(document.activeElement).toBe(trigger());
  });

  it('draws an item’s own content under its label’s name, and marks the choice in force', async () => {
    await act(() => render(h(Menu, { id: 'm', label: 'Die', items: [{ label: 'd6', content: h('i', null, '6'), current: true, onSelect: () => undefined }, { label: 'd8', onSelect: () => undefined }] }), root));
    await act(() => trigger().click());
    expect(items().map((b) => [b.getAttribute('aria-label') ?? b.textContent, b.getAttribute('aria-current')])).toEqual([['d6', 'true'], ['d8', null]]);
    expect(items()[0]!.textContent).toBe('6');
  });
});
