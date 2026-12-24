// @vitest-environment happy-dom
// The margin's Nearest panel (docs/site/create.md#suggestions): Compare is the page's one Compare, opened with the neighbor
// as its other side, and Take is the parts list's.
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CompareDialog from '#site/components/create/CompareDialog.tsx';
import Neighbours from '#site/components/create/Neighbours.tsx';
import PartsList from '#site/components/create/PartsList.tsx';
import { takes } from '#site/lib/create/tools.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { Slot } from '#site/lib/user-library/types.ts';
import { fixtures } from './helpers.ts';

const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const jackal = fixtures.find((f) => f.id === 'jackal')!.entry;
const sides: Record<string, Slot> = { current: { entry: troll, components: [] }, 'library:jackal': { entry: jackal, components: [] }, 'library:troll': { entry: troll, components: [] } };
const options = Object.keys(sides).map((value) => ({ value, label: value, group: 'All' }));

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
});

const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)));
async function mount(node: ComponentChild) {
  if (!root?.isConnected) {
    root = document.createElement('div');
    document.body.append(root);
  }
  await act(async () => render(node, root!));
  await settle();
}
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
const click = async (name: string) => {
  await act(async () => button(name).click());
  await settle();
};

const line = ({ entry }: Slot) => h('p', { 'data-field': 'name' }, entry.name);
const compare = (other?: string) =>
  h(CompareDialog, { open: true, onClose: () => {}, phone: false, options, load: async (value) => sides[value], render: line, ...(other && { other }) });
const selected = () => [...document.querySelectorAll('select')].map((s) => s.value);

describe('Compare from Nearest', () => {
  it('asks the page to compare with the neighbor, and draws no dialog of its own', async () => {
    const onCompare = vi.fn();
    await mount(h(Neighbours, { neighbours: [{ row: { id: 'jackal', name: 'Jackal' } as never, facts: [] }], load: async () => jackal, onCompare }));
    await click('Compare');
    expect(onCompare).toHaveBeenCalledWith('jackal');
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(0);
  });

  it('opens on the neighbor, with both sides to change, and marks as from More does', async () => {
    await mount(compare('library:jackal'));
    expect(selected()).toEqual(['current', 'library:jackal']);
    expect(document.querySelectorAll('[data-differs]')).toHaveLength(2);
  });

  it('loads only the two sides it opens on', async () => {
    const load = vi.fn(async (value: string) => sides[value]);
    await mount(h(CompareDialog, { open: true, onClose: () => {}, phone: false, options, load, render: line, other: 'library:troll' }));
    expect(load.mock.calls.map(([value]) => value)).toEqual(['current', 'library:troll']);
  });

  it('takes each neighbor it is opened on', async () => {
    await mount(compare('library:jackal'));
    await mount(compare('library:troll'));
    expect(selected()).toEqual(['current', 'library:troll']);
    expect(document.querySelectorAll('[data-differs]')).toHaveLength(0);
  });
});

describe('Take', () => {
  it('takes a part from Nearest’s list, which stays open and says so', async () => {
    const take = vi.fn();
    await mount(
      h(Neighbours, {
        neighbours: [{ row: { id: 'troll', name: 'Troll' } as never, facts: [] }],
        load: async () => troll,
        onCompare: () => {},
        parts: (entry: Entry) => h(PartsList, { entry, takes: (part) => takes('creature', part), whyNot: () => undefined, reasonText: () => '', take }),
      }),
    );
    await click('Take');
    await click('Take Regeneration');
    expect(take).toHaveBeenCalledWith(expect.objectContaining({ name: 'Regeneration' }));
    expect(button('Take Regeneration')).toBeDefined();
    expect(document.querySelector('[role="status"]')!.textContent).toContain('Taken');
  });
});
