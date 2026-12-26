// @vitest-environment happy-dom
// The parts every card shares (docs/site/create.md#page-forms): a set of chips keeps the list's order, a value an entry may leave out
// has one way in and out, printed rows move, and a card's labels are hidden from a screen reader.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import type { BackgroundStats, ClassStats, CreatureStats, ItemStats, EquipmentStats, FeatStats, SpeciesStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { fixtures, loadComponentsFor } from './helpers.ts';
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

describe('rows that print in their order', () => {
  const blank = () => forms.creature!.blank!().stats as CreatureStats;

  it('moves an action’s damage rolls, but never a conditional rider into first place', async () => {
    const damage = [{ dice: '1d6', type: 'slashing' }, { dice: '2d6', type: 'fire' }, { dice: '1d4', type: 'cold', condition: 'if Prone' }];
    const action = { name: 'Claw', kind: 'melee-attack', ability: 'str', reach: 5, damage };
    const form = sheet<CreatureStats>('creature', { stats: { ...blank(), actions: [action] } as never });
    const card = await openCard('actions.0');
    await press('Later: damage 1', card);
    expect(form.stats().actions![0]!.damage!.map((d) => d.type)).toEqual(['fire', 'slashing', 'cold']);
    await press('Earlier: damage 3', card);
    expect(form.stats().actions![0]!.damage!.map((d) => d.type)).toEqual(['fire', 'cold', 'slashing']);
    // The rider with a condition is second now, and the first roll can hold none.
    expect(card.querySelector<HTMLButtonElement>('[aria-label="Earlier: damage 2"]')!.disabled).toBe(true);
    expect(card.querySelector<HTMLButtonElement>('[aria-label="Later: damage 1"]')!.disabled).toBe(true);
  });

  it('moves a class table’s columns', async () => {
    const stats = { ...(forms.class!.blank!().stats as ClassStats), columns: [{ name: 'Rages', values: Array(20).fill('1') }, { name: 'Damage', values: Array(20).fill('2') }] };
    const form = sheet<ClassStats>('class', { stats: stats as never });
    await openCard('columns.0.heading');
    await press('Later: column 1');
    expect(form.stats().columns!.map((c) => c.name)).toEqual(['Damage', 'Rages']);
  });

  it('moves starting equipment options', async () => {
    const stats = { ...(forms.background!.blank!().stats as BackgroundStats), equipment: [{ gp: 1 }, { gp: 2 }] };
    const form = sheet<BackgroundStats>('background', { stats: stats as never });
    await openCard('equipment.1');
    await press('Earlier: equipment option B');
    expect(form.stats().equipment).toEqual([{ gp: 2 }, { gp: 1 }]);
  });

  it('moves equipment variants', async () => {
    const variants = [{ name: 'Arrow', cost: { amount: 1, unit: 'gp' } }, { name: 'Bolt', cost: { amount: 2, unit: 'gp' } }];
    const form = sheet<EquipmentStats>('equipment', { stats: { group: 'ammunition', variants } as never });
    await press('Later: variant 1');
    expect(form.stats().variants!.map((v) => v.name)).toEqual(['Bolt', 'Arrow']);
  });

  it('moves an item’s variants with the values its modifiers give them', async () => {
    const stats = {
      ...(forms.item!.blank!().stats as ItemStats),
      rarity: 'varies',
      rarityVariants: [{ rarity: 'uncommon', variant: '+1' }, { rarity: 'rare', variant: '+2' }],
      modifiers: [{ kind: 'attack-bonus', variantValues: [['+1', 1], ['+2', 2]] }],
    };
    const form = sheet<ItemStats>('item', { stats: stats as never });
    await press('Later: variant 1');
    expect(form.stats().rarityVariants!.map((v) => v.variant)).toEqual(['+2', '+1']);
    expect((form.stats().modifiers![0] as unknown as { variantValues: unknown }).variantValues).toEqual([['+2', 2], ['+1', 1]]);
  });
});

describe('the labels of a card', () => {
  /** A card's controls with two names of their own, and its printed labels a screen reader would read beside them. A native `<label>` is the name itself. */
  const faults = (card: HTMLElement): string[] => [
    ...[...card.querySelectorAll('.page-field__label, .page-margin__label, .create-field__label')]
      .filter((label) => !label.closest('label, [aria-hidden="true"]'))
      .map((label) => `read twice: ${label.textContent}`),
    ...[...card.querySelectorAll<HTMLInputElement>('input, select, textarea')]
      .filter((control) => control.hasAttribute('aria-label') && (control.labels?.length ?? 0) > 0)
      .map((control) => `two names: ${control.getAttribute('aria-label')}`),
    ...[...card.querySelectorAll('input, select, textarea, [role="spinbutton"], [role="textbox"]')]
      .filter((control) => !control.hasAttribute('aria-label') && !control.getAttribute('aria-labelledby') && !(control as HTMLInputElement).labels?.length)
      .map((control) => `no name: ${control.outerHTML.slice(0, 80)}`),
  ];

  it('are printed for the eye alone, and every control has one name', async () => {
    const found: string[] = [];
    let cards = 0;
    for (const { type, id, entry } of fixtures) {
      const form = forms[type] as PageFormModule | undefined;
      if (!form) continue;
      const draft = form.toDraft(entry);
      const components = loadComponentsFor(entry);
      draft.components = Object.fromEntries((form.components ?? []).map((spec) => [spec.type, spec.toDraft(components.filter((c) => c.type === spec.type))]));
      const { el } = sheet(type, draft);
      await flush();
      for (const line of [...el.querySelectorAll<HTMLElement>('[data-card-path]')]) {
        const path = line.dataset.cardPath!;
        line.querySelector<HTMLElement>(':scope > .page-line__trigger')?.click();
        await flush();
        const card = el.querySelector<HTMLElement>(`[data-card-body="${path}"]`) ?? document.querySelector<HTMLElement>(`[data-card-body="${path}"]`);
        if (!card) continue;
        cards++;
        found.push(...faults(card).map((fault) => `${type}/${id} ${path}: ${fault}`));
      }
      render(null, root!);
      root!.remove();
    }
    expect(cards).toBeGreaterThan(50);
    expect([...new Set(found)]).toEqual([]);
  }, 120_000);
});
