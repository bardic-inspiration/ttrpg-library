// @vitest-environment happy-dom
// What the creature and item forms start from (docs/site/create.md): the rules and the entry give a value.
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CreatePage from '#site/components/create/CreatePage.tsx';
import { spellcastingShows } from '#rulesets/dnd-5e-2024/hints.ts';
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { withKind } from '#site/rulesets/dnd-5e-2024/forms/creature-action.tsx';
import { blankAction } from '#site/rulesets/dnd-5e-2024/forms/creature.ts';
import { checkBundle, pickOption, read, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 300));
let root: HTMLDivElement | undefined;

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
});

const spell = (id: string) => read('content', RULESET, 'spell', `${id}.json`) as { id: string; name: string; stats: SpellStats };

async function openPage(served: Record<string, unknown> = {}, type: 'creature' | 'item' = 'creature'): Promise<HTMLDivElement> {
  const spells = ['fire-bolt', 'fireball', 'mage-armor'].map(spell);
  const files: Record<string, unknown> = {
    'check.json': checkBundle(),
    'lookups.json': [],
    'library.json': spells.map(({ id, name }) => ({ ruleset: RULESET, type: 'spell', id, name })),
    ...Object.fromEntries(spells.map((entry) => [`${entry.id}.json`, entry])),
    ...served,
  };
  vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url.split('/').pop()!] ?? { rows: [] }), { status: 200 }));
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(CreatePage, { base: '/', ruleset: RULESET, type, form: type, template: type === 'item' ? 'item-card' : 'creature-stat-block', label: type }), root);
  for (let i = 0; i < 20 && !root.querySelector('.page-form'); i++) await flush();
  await flush();
  return root;
}

const button = (el: ParentNode, name: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
const press = async (el: ParentNode, name: string) => {
  button(el, name).click();
  await flush();
};
const pressed = (el: ParentNode, name: string) => button(el, name).getAttribute('aria-pressed') === 'true';
const cast = async (el: ParentNode, name: string) => {
  const boxes = el.querySelectorAll<HTMLInputElement>('[data-card-body="spellcasting"] input[role="combobox"]');
  await pickOption(boxes[boxes.length - 1]!, name);
  await flush();
};

describe('a creature’s starts', { timeout: 30_000 }, () => {
  it('shows the attack bonus and the save DC its spells call for', async () => {
    const of = (...ids: string[]) => spellcastingShows(ids.map((id) => spell(id).stats));
    expect(of()).toEqual({ save: true, attack: false });
    expect(of('mage-armor')).toEqual({ save: true, attack: false });
    expect(of('fire-bolt')).toEqual({ save: false, attack: true });
    expect(of('fire-bolt', 'fireball')).toEqual({ save: true, attack: true });

    const el = await openPage();
    await press(el, '+ Spellcasting');
    await cast(el, 'Fire Bolt');
    expect(pressed(el, 'Attack bonus')).toBe(true);
    expect(pressed(el, 'Save DC')).toBe(false);
    await cast(el, 'Fireball');
    expect(pressed(el, 'Save DC')).toBe(true);
    // One the author sets stays as they set it.
    await press(el, 'Attack bonus');
    await cast(el, 'Mage Armor');
    expect(pressed(el, 'Attack bonus')).toBe(false);
  });

  it('drops Hover when Fly goes', async () => {
    const el = await openPage();
    el.querySelector<HTMLButtonElement>('[data-card-path="speed"] > .page-line__trigger')!.click();
    await flush();
    const line = () => el.querySelector('[data-card-path="speed"] .page-line__content')!.textContent;
    const fly = async (key: 'ArrowUp' | 'ArrowDown') => {
      el.querySelector<HTMLElement>('[role="spinbutton"][aria-label="Fly (ft)"]')!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await flush();
    };
    await fly('ArrowUp');
    await press(el, 'Hover');
    expect(line()).toContain('hover');
    await fly('ArrowDown');
    await fly('ArrowUp');
    expect(line()).toContain('Fly');
    expect(line()).not.toContain('hover');
  });

  it('starts a saving throw at half damage on a success', () => {
    expect(blankAction('save').onSuccess).toBe('Half damage.');
    expect(withKind(blankAction('melee-attack'), 'save').onSuccess).toBe('Half damage.');
    expect(withKind(blankAction('save'), 'other')).toEqual(blankAction('other'));
  });
});

describe('an item’s starts', { timeout: 30_000 }, () => {
  it('starts a casting’s save DC and attack bonus from the spell’s level, then each from the other', async () => {
    const rows = ['fire-bolt', 'fireball'].map((id) => ({ id, name: spell(id).name, level: spell(id).stats.level }));
    const el = await openPage({ 'spell.json': { rows } }, 'item');
    await press(el, '+ Spells');
    const add = async (name: string) => {
      const boxes = el.querySelectorAll<HTMLInputElement>('[data-card-body="spells"] input[role="combobox"]');
      await pickOption(boxes[boxes.length - 1]!, name);
      await flush();
    };
    const value = (label: string, nth: number) => el.querySelectorAll<HTMLElement>(`[role="spinbutton"][aria-label="${label}"]`)[nth]!.getAttribute('aria-valuenow');
    const rowButton = async (nth: number, name: string) => {
      await press(el.querySelector(`[data-card-body="spells"] [role="group"][aria-label="Spell ${nth}"]`)!, name);
    };
    await add('Fireball');
    await add('Fire Bolt');
    await rowButton(1, '+ Save DC');
    expect(value('Save DC', 0)).toBe('15');
    await rowButton(2, '+ Attack bonus');
    expect(value('Spell attack bonus', 0)).toBe('5');
    await rowButton(1, '+ Attack bonus');
    expect(value('Spell attack bonus', 0)).toBe('7');
    await rowButton(2, '+ Save DC');
    expect(value('Save DC', 1)).toBe('13');
  });
});
