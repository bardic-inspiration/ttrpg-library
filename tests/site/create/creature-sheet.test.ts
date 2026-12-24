// @vitest-environment happy-dom
// The creature create page (docs/site/create.md#the-creature-form): the stat block is the form, and the creature's tools work
// on it.
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CreatePage from '#site/components/create/CreatePage.tsx';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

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

async function openPage(query = '', served: Record<string, unknown> = {}): Promise<HTMLDivElement> {
  window.history.replaceState(null, '', `/${query}`);
  const files: Record<string, unknown> = {
    'check.json': checkBundle(),
    'library.json': [{ ruleset: RULESET, type: 'spell', id: 'fireball', name: 'Fireball' }],
    'lookups.json': [{ key: 'equipment/longsword', name: 'Longsword', group: false, path: `${RULESET}/rules/weapons/#equipment-longsword` }],
    'jackal.json': read('content', RULESET, 'creature', 'jackal.json'),
    ...served,
  };
  vi.stubGlobal('fetch', async (url: string) => new Response(JSON.stringify(files[url.split('/').pop()!] ?? { rows: [] }), { status: 200 }));
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(CreatePage, { base: '/', ruleset: RULESET, type: 'creature', form: 'creature', template: 'creature-stat-block', label: 'Creature' }), root);
  for (let i = 0; i < 20 && !root.querySelector('.page-form'); i++) await flush();
  await flush();
  return root;
}

const button = (el: ParentNode, name: string) => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
const press = async (el: ParentNode, name: string) => {
  button(el, name).click();
  await flush();
};
const spin = (el: ParentNode, label: string) => el.querySelector<HTMLElement>(`[role="spinbutton"][aria-label="${label}"]`)!;
const step = async (el: ParentNode, label: string) => {
  spin(el, label).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
  await flush();
};

describe('the creature page', () => {
  it('is its stat block beside the margin, with no rail or separate preview', async () => {
    const el = await openPage('?from=jackal');
    expect(el.querySelector('.page-form__sheet .statblock[data-type="creature"]')).toBeTruthy();
    expect(el.querySelector('.page-margin')).toBeTruthy();
    expect(el.querySelector('.create-rail, .create-preview, .create-bar')).toBeNull();
  });

  it('offers each of its tools', async () => {
    const el = await openPage();
    await press(el, 'More');
    for (const item of ['Download', 'Copy JSON', 'Parts', 'Fork', 'Compare', 'Rescale', 'Drafts']) expect(button(el, item), item).toBeTruthy();
  });

  it('edits a value where it prints, and undoes it', async () => {
    const el = await openPage('?from=jackal');
    const before = spin(el, 'Hit dice').textContent;
    await step(el, 'Hit dice');
    expect(spin(el, 'Hit dice').textContent).toBe(String(Number(before) + 1));
    await press(el, 'Undo');
    expect(spin(el, 'Hit dice').textContent).toBe(before);
  });

  it('offers the armor’s AC beside AC, adds the armor to Gear, and undoes both', async () => {
    const armor = [
      { key: 'equipment/plate-armor', name: 'Plate Armor', ac: 18 },
      { key: 'equipment/shield', name: 'Shield', ac: 2, shield: true },
    ];
    const el = await openPage('', { 'creature.json': { rows: [], armor }, 'lookups.json': armor.map((a) => ({ key: a.key, name: a.name, group: false, path: `${RULESET}/rules/armor/#${a.key.replace('/', '-')}` })) });
    const ac = () => spin(el, 'Armor Class').textContent;
    const before = ac();
    await pick(el, 'Armor', 'plate armor');
    await press(el, 'Shield');
    expect(printed(el, 'gear')).toMatch(/^plate[- ]armor, shield$/i);
    expect(ac()).toBe(before);
    await press(el, 'Plate armor and shield give 20');
    await press(document.body, 'Use 20');
    expect(ac()).toBe('20');
    expect(el.querySelector('.suggest[data-field="armor"]')).toBeNull();
    await press(el, 'Undo');
    expect(ac()).toBe(before);
    await press(el, 'Lock Armor Class');
    await press(el, 'Plate armor and shield give 20');
    expect(button(document.body, 'Use 20')).toBeUndefined();
    await press(el, 'Shield');
    expect(printed(el, 'gear')).toMatch(/^plate[- ]armor, shield$/i);
  });

  it('locks a field and an action', async () => {
    const el = await openPage('?from=jackal');
    await press(el, 'Lock Armor Class');
    expect(button(el, 'Unlock Armor Class').getAttribute('aria-pressed')).toBe('true');
    el.querySelector<HTMLButtonElement>('[data-card-path="actions.0"] > .page-line__trigger')!.click();
    await flush();
    await press(el, 'Lock action 1');
    expect(el.querySelector('[data-card-path="actions.0"] .page-line__content')!.textContent).toContain('Locked');
  });

  it('adds an optional line and spellcasting where they print, each with its card open', async () => {
    const el = await openPage();
    await press(el, '+ Resistances');
    expect(el.querySelector('[data-card-body="resistances"]')).toBeTruthy();
    await press(el, 'Fire');
    expect(el.querySelector('[data-card-path="resistances"] .page-line__content')!.textContent).toBe('Fire');
    await press(el, '+ Spellcasting');
    expect(el.querySelector('[data-card-body="spellcasting"]')).toBeTruthy();
  });

  const printed = (el: ParentNode, path: string) => el.querySelector(`[data-card-path="${path}"] .page-line__content`)!.textContent!.trim();
  const pick = async (el: ParentNode, label: string, value: string) => {
    const select = el.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
  };
  const find = async (el: ParentNode, query: string) => {
    const input = el.querySelector<HTMLInputElement>('.page-editor-card input[role="combobox"]')!;
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await flush();
  };
  const json = (el: ParentNode) => JSON.parse(el.querySelector('.create-json')!.textContent!) as { stats: CreatureStats };

  it('prints a new action, trait, and spellcasting in full from the moment each is added', async () => {
    const el = await openPage();
    await press(el, '+ Actions');
    expect(printed(el, 'actions.0')).toBe('Unnamed. Melee Attack Roll: +2, reach 5 ft. Hit: 3 (1d6) Slashing damage.');
    await press(el, '+ Traits');
    expect(printed(el, 'traits.0')).toContain('Describe what it does');
    await press(el, '+ Spellcasting');
    expect(printed(el, 'spellcasting')).toBe('Spellcasting. The creature casts one of the following spells, using Wisdom as the spellcasting ability (spell save DC 10):');
  });

  it('adds gear and spells from the library as links, and gives a spell any daily budget', async () => {
    const el = await openPage();
    await press(el, '+ Gear');
    await find(el, '@longsw');
    expect(json(el).stats.gear).toEqual([{ ref: 'equipment/longsword' }]);
    expect(el.querySelector('[data-card-path="gear"] .page-line__content a')!.getAttribute('href')).toContain('/rules/weapons/#equipment-longsword');
    await press(el, '+ Spellcasting');
    await find(el, 'fireb');
    expect(json(el).stats.spellcasting!.atWill).toEqual([{ ref: 'spell/fireball' }]);
    for (let i = 0; i < 5; i++) await step(el, 'Spell 1 uses per day, 0 for at will');
    expect(json(el).stats.spellcasting).toEqual({ ability: 'wis', perDay: { 5: [{ ref: 'spell/fireball' }] } });
    expect(printed(el, 'spellcasting')).toContain('5/Day: Fireball');
  });

  it('offers a trait only what a trait can be', async () => {
    const el = await openPage();
    await press(el, '+ Traits');
    expect([...el.querySelectorAll('select[aria-label="Kind"] option')].map((o) => (o as HTMLOptionElement).value)).toEqual(['other', 'save']);
  });

  it('picks armor, a shield, and alignment, and keeps armor the list lacks', async () => {
    const el = await openPage();
    await pick(el, 'Armor', 'chain mail');
    await press(el, 'Shield');
    await pick(el, 'Alignment', 'neutral evil');
    expect(json(el).stats).toMatchObject({ ac: { note: 'chain mail, shield' }, alignment: 'neutral evil' });
    await pick(el, 'Armor', 'other');
    const other = el.querySelector<HTMLInputElement>('input[aria-label="Other armor"]')!;
    other.value = 'bone plate';
    other.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    expect(json(el).stats.ac.note).toBe('bone plate, shield');
  });

  it('chooses the damage die, or a fixed amount in its place', async () => {
    const el = await openPage();
    await press(el, '+ Actions');
    const choose = async (name: string) => {
      el.querySelector<HTMLButtonElement>('.page-die-pick__trigger')!.click();
      await flush();
      await press(el, name);
    };
    await choose('d10');
    expect(json(el).stats.actions![0]!.damage).toEqual([{ dice: '1d10', ability: 'str', type: 'slashing' }]);
    await choose('Fixed amount, no roll');
    expect(json(el).stats.actions![0]!.damage).toEqual([{ amount: 1, type: 'slashing' }]);
    expect(printed(el, 'actions.0')).toContain('Hit: 1 Slashing damage.');
  });

  it('sets a recharge as a range of the d6, and uses as numbers', async () => {
    const el = await openPage();
    await press(el, '+ Actions');
    await pick(el, 'Recharge', 'roll');
    const low = spin(el, 'Recharges on this roll or higher');
    low.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true }));
    await flush();
    await step(el, 'Uses per day');
    await step(el, 'Uses per day in lair');
    expect(json(el).stats.actions![0]).toMatchObject({ recharge: '2-6', uses: '1/day, or 1/day in lair' });
    expect(printed(el, 'actions.0')).toContain('(Recharge 2–6; 1/Day, or 1/Day in Lair)');
  });

  it('stores typing over a derived number as an adjustment', async () => {
    const el = await openPage();
    await step(el, 'Initiative bonus');
    expect(json(el).stats.initiative).toEqual({ adjust: 1 });
  });

  it('still prints everything else when a saved draft holds dice it can’t read', async () => {
    const jackal = read('content', RULESET, 'creature', 'jackal.json') as { stats: CreatureStats };
    const broken = { ...jackal, stats: { ...jackal.stats, actions: [{ name: 'Bite', kind: 'melee-attack', ability: 'str', reach: 5, damage: [{ dice: '52', type: 'piercing' }] }] } };
    const el = await openPage('?from=jackal', { 'jackal.json': broken });
    expect(el.querySelectorAll('.creature-sheet__abilities [role="spinbutton"]')).toHaveLength(6);
    expect(printed(el, 'actions.0')).toContain('Melee Attack Roll:');
  });

  it('prints a blank still to fill as its label', async () => {
    const jackal = read('content', RULESET, 'creature', 'jackal.json') as { stats: CreatureStats };
    const blank = { ...jackal, stats: { ...jackal.stats, traits: [{ name: 'Hide', kind: 'other', text: 'Takes {slot:damage:Damage}.' }] } };
    const el = await openPage('?from=jackal', { 'jackal.json': blank });
    expect(printed(el, 'traits.0')).toContain('Takes ‹Damage›.');
  });
});
