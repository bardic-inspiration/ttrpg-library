// @vitest-environment happy-dom
// A list inside a card (docs/site/create.md#page-forms): in the stat block editor, an item opens in place under its line, one at a
// time, and moves and is removed while the card stays open, in a popover or a phone's bottom dialog. And the entry's name, in all
// ten forms, says when it's an SRD name.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { termMatcher } from '#lib/text.ts';
import { EditorEnvContext, type EditorEnv } from '#site/components/create/editor-env.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import type { Entry } from '#site/lib/data/library.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Draft, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { RULESET } from './helpers.ts';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 80));
const dragon = JSON.parse(readFileSync(join(process.cwd(), 'content', RULESET, 'spell', 'summon-dragon.json'), 'utf8')) as Entry;

const env: EditorEnv = {
  type: 'spell',
  tokens: [],
  refs: () => [],
  refLabel: () => undefined,
  textRefs: { names: new Map(), ruleset: RULESET },
  mentions: () => [],
  snippets: () => [],
  blocklist: termMatcher(['Waterdeep']),
  srdNames: new Set(['fireball']),
};

let root: HTMLDivElement | undefined;
function mount(vnode: ComponentChildren) {
  root = document.createElement('div');
  document.body.appendChild(root);
  return act(() => render(vnode, root!)).then(() => root!);
}

afterEach(async () => {
  await flush();
  if (root) {
    await act(() => render(null, root!));
    root.remove();
    root = undefined;
  }
});

function Harness({ type, start, phone = false }: { type: string; start: Draft; phone?: boolean }) {
  const [draft, setDraft] = useState(start);
  return h(EditorEnvContext.Provider, { value: env }, h(PageForm, { form: forms[type] as PageFormModule, type, draft, onChange: setDraft, author: 'tester', onAuthorChange: () => {}, problems: [], phone, library: [] }));
}

const click = async (el: Element | null | undefined) => {
  await act(() => (el as HTMLElement).click());
  await act(flush);
};

describe.each([['a popover', false], ['a phone’s dialog', true]] as const)('a list inside a card, in %s', (_where, phone) => {
  const card = () => root!.querySelector<HTMLElement>('[data-card-body="statBlocks.0"]');
  const list = () => card()!.querySelector<HTMLElement>('[role="group"][aria-label="Actions"].page-entry-list')!;
  const lines = () => [...list().querySelectorAll<HTMLButtonElement>('.page-line > .page-line__trigger')];
  const names = () => [...list().querySelectorAll('.page-line__content')].map((el) => el.querySelector('strong')?.textContent);
  const button = (label: string) => card()!.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`);
  const nameBox = () => list().querySelector<HTMLInputElement>('input[aria-label="Name"]');

  const open = async () => {
    await mount(h(Harness, { type: 'spell', start: forms.spell!.toDraft(dragon), phone }));
    await click(root!.querySelector('[data-card-path="statBlocks.0"] > .page-line__trigger'));
    expect(card()).toBeTruthy();
  };

  it('opens one item at a time, in place, and closes it by its line or Escape', async () => {
    await open();
    await click(button('+ action') ?? [...list().querySelectorAll('button')].find((b) => b.textContent === '+ Action'));
    expect(lines().length).toBeGreaterThan(1);
    expect(list().querySelectorAll('input[aria-label="Name"]')).toHaveLength(1);
    await click(lines()[0]);
    expect(card()).toBeTruthy();
    expect(list().querySelectorAll('input[aria-label="Name"]')).toHaveLength(1);
    expect(lines()[0]!.getAttribute('aria-expanded')).toBe('true');
    await act(() => void nameBox()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    await act(flush);
    expect(card()).toBeTruthy();
    expect(nameBox()).toBeNull();
    expect(document.activeElement).toBe(lines()[0]);
    await click(lines()[0]);
    await click(lines()[0]);
    expect(nameBox()).toBeNull();
    expect(card()).toBeTruthy();
  });

  it('moves and removes an item with the card still open', async () => {
    await open();
    await click([...list().querySelectorAll('button')].find((b) => b.textContent === '+ Action'));
    const before = names();
    const count = before.length;
    await click(button(`Earlier: action ${count}`));
    expect(card()).toBeTruthy();
    expect(lines()[count - 2]!.getAttribute('aria-expanded')).toBe('true');
    expect(names()[count - 1]).toBe(before[count - 2]);
    await click([...list().querySelectorAll('button')].find((b) => b.textContent === 'Remove'));
    expect(card()).toBeTruthy();
    expect(lines()).toHaveLength(count - 1);
    expect(nameBox()).toBeNull();
    expect(card()!.contains(document.activeElement)).toBe(true);
  });
});

describe('an entry’s name', () => {
  it.each(Object.keys(forms))('is flagged in the %s form when it’s an SRD name', async (type) => {
    const form = forms[type] as PageFormModule;
    const blank = form.blank?.() ?? { name: '', summary: '', stats: {}, rest: {} };
    const el = await mount(h(Harness, { type, start: { ...blank, name: 'Fireball' } }));
    const box = el.querySelector<HTMLInputElement>('.page-form__sheet input[aria-label="Name"][data-control-path="name"]')!;
    const note = () => el.querySelector('.page-form__sheet .page-edit-text__notes')?.textContent;
    expect(note()).toBe('"Fireball" is an SRD name: choose another');
    expect(box.getAttribute('aria-describedby')).toBe(el.querySelector('.page-edit-text__notes')!.id);
    box.value = 'Emberfall';
    await act(() => void box.dispatchEvent(new Event('input', { bubbles: true })));
    expect(note()).toBeUndefined();
    box.value = 'Waterdeep Wand';
    await act(() => void box.dispatchEvent(new Event('input', { bubbles: true })));
    expect(note()).toMatch(/"Waterdeep" can't be used/);
  });
});
