// @vitest-environment happy-dom
// The parts every card shares (docs/site/create.md#page-forms): a set of chips keeps the list's order, a value an entry may leave out
// has one way in and out, printed rows move, and a card's labels are hidden from a screen reader.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import type { BackgroundStats, CreatureStats, EquipmentStats, FeatStats, SpeciesStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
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

describe('a value an entry may leave out', () => {
  const gone = async (card: ParentNode, add: string, remove: string, held: () => unknown) => {
    expect(held()).toBeUndefined();
    await press(add, card);
    expect(held()).toBeDefined();
    await press(remove);
    expect(held()).toBeUndefined();
  };

  it('is a creature’s long range: an add, then the number and ×', async () => {
    const action = { name: 'Sling', kind: 'ranged-attack', ability: 'dex', range: { normal: 30 }, damage: [{ dice: '1d4', type: 'bludgeoning' }] };
    const blank = forms.creature!.blank!();
    const form = sheet<CreatureStats>('creature', { stats: { ...(blank.stats as CreatureStats), actions: [action] } as never });
    const card = await openCard('actions.0');
    await gone(card, '+ Long range', 'Remove long range', () => form.stats().actions![0]!.range!.long);
  });

  it('is a spell’s area', async () => {
    const form = sheet<SpellStats>('spell');
    await gone(form.el, '+ Area', 'Remove area', () => form.stats().range.area);
  });

  it('is a creature’s second size', async () => {
    const form = sheet<CreatureStats>('creature');
    const card = await openCard('type');
    await gone(card, '+ Second size', 'Remove second size', () => form.stats().size![1]);
  });

  it('is a species’ second size', async () => {
    const form = sheet<SpeciesStats>('species');
    await gone(form.el, '+ Second size', 'Remove second size', () => form.stats().sizes[1]);
  });

  it('is a feat’s Repeatable', async () => {
    const form = sheet<FeatStats>('feat');
    await gone(form.el, '+ Repeatable', 'Remove repeatable', () => form.stats().repeatable);
  });

  it('is the most Dexterity an armor adds', async () => {
    const form = sheet<EquipmentStats>('equipment', { stats: { group: 'medium-armor', cost: { amount: 1, unit: 'gp' }, armor: { ac: 14, dex: true } } as never });
    await gone(form.el, '+ Max', 'Remove max', () => form.stats().armor!.dexMax);
  });
});
