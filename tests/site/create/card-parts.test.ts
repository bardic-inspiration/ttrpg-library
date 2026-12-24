// @vitest-environment happy-dom
// The parts every card shares (docs/site/create.md#page-forms): a set of chips keeps the list's order, a value an entry may leave out
// has one way in and out, printed rows move, and a card's labels are hidden from a screen reader.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import type { BackgroundStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Draft, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
  root = undefined;
});

/** Opens a type's sheet and follows its draft. */
function sheet<T>(type: string, start: Partial<Draft> = {}) {
  const form = forms[type] as PageFormModule;
  const state = { latest: { ...form.blank!(), ...start } as Draft };
  function Harness() {
    const [draft, setDraft] = useState(state.latest);
    state.latest = draft;
    return h(PageForm, { form, type, draft, onChange: setDraft, author: 'tester', onAuthorChange: () => {}, problems: [], phone: false, library: [] });
  }
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(Harness, {}), root);
  return { el: root, draft: () => state.latest, stats: () => state.latest.stats as T };
}

const openCard = async (path: string) => {
  document.querySelector<HTMLElement>(`[data-card-path="${path}"] > .page-line__trigger`)!.click();
  await flush();
  return document.querySelector<HTMLElement>(`[data-card-body="${path}"]`)!;
};
const press = async (name: string, within: ParentNode = document) => {
  const found = [...within.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name);
  expect(found, name).toBeDefined();
  found!.click();
  await flush();
};

describe('a set of chips', () => {
  it('gives its picks in the list’s order, whatever the order pressed, up to its most', async () => {
    const form = sheet<BackgroundStats>('background');
    const card = await openCard('skills');
    for (const name of ['Survival', 'Arcana', 'History']) await press(name, card);
    expect(form.stats().skills).toEqual(['arcana', 'survival']);
    await press('Survival', card);
    await press('History', card);
    expect(form.stats().skills).toEqual(['arcana', 'history']);
  });
});
