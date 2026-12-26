// @vitest-environment happy-dom
// Rescale and Start from (docs/site/create.md#rescale) take a challenge rating from one list.
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ArchetypeDialog from '#site/components/create/ArchetypeDialog.tsx';
import RescaleDialog from '#site/components/create/RescaleDialog.tsx';

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
});
async function mount(node: ComponentChild) {
  root = document.createElement('div');
  document.body.append(root);
  await act(async () => render(node, root!));
}
const rating = () => document.querySelector<HTMLSelectElement>('select[aria-label="Challenge rating"]')!;
const offered = () => [...rating().options].map((o) => o.textContent);

describe('picking a challenge rating', () => {
  it('lists the other ratings in Rescale, and previews the one picked', async () => {
    const preview = vi.fn(() => ({ changes: [], estimate: { cr: 2 } }) as never);
    await mount(h(RescaleDialog, { open: true, onClose: () => {}, crs: [0.5, 1, 2], current: 1, locked: false, preview, apply: () => {}, label: (cr) => `CR ${cr}` }));
    expect(offered()).toEqual(['Choose…', 'CR 0.5', 'CR 2']);
    await act(async () => {
      rating().value = '2';
      rating().dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(preview).toHaveBeenCalledWith(2);
  });

  it('lists every rating in Start from', async () => {
    await mount(h(ArchetypeDialog, { open: true, onClose: () => {}, choices: [{ type: 'beast', roles: ['brute'] }], crs: [0.5, 1, 2], crLabel: (cr) => `CR ${cr}`, replaces: false, start: async () => {} }));
    expect(offered()).toEqual(['CR 0.5', 'CR 1', 'CR 2']);
    expect(rating().value).toBe('1');
  });
});
