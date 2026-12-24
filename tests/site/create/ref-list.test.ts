// @vitest-environment happy-dom
// A page form's list of links (docs/site/create.md#page-forms), and the condition immunities as chips.
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import RefList, { type RefRow } from '#site/components/create/page/RefList.tsx';
import { ConditionChips } from '#site/rulesets/dnd-5e-2024/forms/creature-fields.tsx';
import { pickOption } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
});
function mount(vnode: ComponentChildren) {
  root = document.createElement('div');
  document.body.appendChild(root);
  render(vnode, root);
  return root;
}

/** A list or a set of chips over a value of its own, with the last value written. */
function held<T>(start: T, draw: (value: T, set: (next: T) => void) => ComponentChildren) {
  const state = { latest: start };
  function Harness() {
    const [value, setValue] = useState(start);
    return h('div', null, draw(value, (next) => ((state.latest = next), setValue(() => next))));
  }
  return { el: mount(h(Harness, {})), state };
}

const RECORDS = [
  { type: 'equipment', id: 'dagger', name: 'Dagger' },
  { type: 'equipment', id: 'mace', name: 'Mace' },
];

describe('a list of links', () => {
  it('changes a row’s link in place, and keeps its count and note', async () => {
    const { el, state } = held<RefRow[]>([{ ref: 'equipment/dagger', count: 2, note: 'silvered' }, 'Wand'], (rows, onChange) =>
      h(RefList<RefRow>, { label: 'Gear', rows, records: RECORDS, onChange, noted: true, count: 999, text: {} }),
    );
    await pickOption(el.querySelector<HTMLInputElement>('[aria-label="Gear 1"]')!, 'Mace');
    await flush();
    expect(state.latest).toEqual([{ ref: 'equipment/mace', count: 2, note: 'silvered' }, 'Wand']);
    await pickOption(el.querySelector<HTMLInputElement>('[aria-label="Gear 2"]')!, 'Dagger');
    await flush();
    expect(state.latest[1]).toEqual({ ref: 'equipment/dagger' });
  });
});

describe('condition immunities', () => {
  const CONDITIONS = ['charmed', 'frightened', 'prone'].map((id) => ({ type: 'condition', id, name: id[0]!.toUpperCase() + id.slice(1) }));
  const chips = (start: { ref: string; note?: string }[]) =>
    held<{ ref: string; note?: string }[] | undefined>(start, (value, onChange) => h(ConditionChips, { value, records: CONDITIONS, onChange }));
  const chip = (el: HTMLElement, name: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === name)!;

  it('are a chip each, kept in the order of their names, and a note stays with its condition', async () => {
    const { el, state } = chips([{ ref: 'condition/charmed', note: 'with Mind Blank' }, { ref: 'condition/prone' }]);
    chip(el, 'Frightened').click();
    await flush();
    expect(state.latest).toEqual([{ ref: 'condition/charmed', note: 'with Mind Blank' }, { ref: 'condition/frightened' }, { ref: 'condition/prone' }]);
    expect(el.querySelector<HTMLInputElement>('[aria-label="Charmed note"]')!.value).toBe('with Mind Blank');
    chip(el, 'Charmed').click();
    await flush();
    chip(el, 'Frightened').click();
    await flush();
    chip(el, 'Prone').click();
    await flush();
    expect(state.latest).toBeUndefined();
  });

  it('take a note where one is asked for', async () => {
    const { el, state } = chips([{ ref: 'condition/prone' }]);
    const add = el.querySelector<HTMLSelectElement>('[aria-label="Add a note to a condition"]')!;
    add.value = 'condition/prone';
    add.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    const note = el.querySelector<HTMLInputElement>('[aria-label="Prone note"]')!;
    note.value = 'while flying';
    note.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    expect(state.latest).toEqual([{ ref: 'condition/prone', note: 'while flying' }]);
  });
});
