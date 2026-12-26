// @vitest-environment happy-dom
// What the creature and item forms start from (docs/site/create.md): the rules and the entry give a value.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CreatePage from '#site/components/create/CreatePage.tsx';
import { balance } from '#rulesets/dnd-5e-2024/balance.ts';
import { itemHints, spellcastingShows } from '#rulesets/dnd-5e-2024/hints.ts';
import { namedWeapon, weaponRows } from '#rulesets/dnd-5e-2024/weapons.ts';
import type { CreatureStats, EquipmentStats, ItemStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { chipText } from '#site/components/create/suggestion-text.ts';
import { attunementChips, levelChips, rarityChips } from '#site/lib/create/suggestions.ts';
import { weaponAttack, withKind } from '#site/rulesets/dnd-5e-2024/forms/creature-action.tsx';
import { blankAction, spellRefs } from '#site/rulesets/dnd-5e-2024/forms/creature.ts';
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
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(files[url.split('/').pop()!] ?? { rows: [] }), { status: 200 })));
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

  it('loads no spell until the author changes a caster’s spells, then follows the new ones', async () => {
    const mage = read('content', RULESET, 'creature', 'mage.json') as { stats: CreatureStats };
    const served = Object.fromEntries(spellRefs(mage.stats.spellcasting).map((ref) => ref.split('/')[1]!).map((id) => [`${id}.json`, spell(id)]));
    window.history.replaceState(null, '', '/?from=mage');
    const el = await openPage({ ...served, 'mage.json': mage });
    const asked = () => vi.mocked(fetch).mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/spell/'));
    expect(asked()).toEqual([]);

    el.querySelector<HTMLButtonElement>('[data-card-path="spellcasting"] > .page-line__trigger')!.click();
    await flush();
    // The Mage’s spells call for the save DC alone, which a spell attack adds the bonus to.
    expect(pressed(el, 'Attack bonus')).toBe(false);
    await cast(el, 'Fire Bolt');
    expect(pressed(el, 'Attack bonus')).toBe(true);
    expect(pressed(el, 'Save DC')).toBe(true);
    expect(asked()).not.toEqual([]);
  });

  it('links only a spell that has a ref', () => {
    const casting = { atWill: [{ ref: 'spell/fire-bolt' }, {}, 'Mage Hand'] } as unknown as CreatureStats['spellcasting'];
    expect(spellRefs(casting)).toEqual(['spell/fire-bolt']);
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
    // Only a creature that flies is offered Hover.
    expect(button(el, 'Hover')).toBeUndefined();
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

describe('an attack named for a weapon', { timeout: 30_000 }, () => {
  const folder = join(process.cwd(), 'rulesets', RULESET, 'rules', 'equipment');
  const primitives = readdirSync(folder).map((f) => JSON.parse(readFileSync(join(folder, f), 'utf8')) as { name: string; stats: EquipmentStats });
  const rows = weaponRows({ primitives } as never);
  const mods = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };

  it('takes the SRD’s numbers for each weapon the equipment rules list', () => {
    const listed = primitives.filter((p) => p.stats.weapon);
    expect(rows).toHaveLength(listed.length);
    for (const { name, stats } of listed) {
      const weapon = stats.weapon!;
      const has = (property: string) => weapon.properties?.some((p) => p.ref === `weapon-property/${property}`) ?? false;
      const ranged = stats.group.endsWith('ranged-weapons');
      const made = weaponAttack({ ...blankAction('melee-attack'), name }, namedWeapon(name, rows)!, mods);
      const [damage] = made.damage!;
      expect(made.kind, name).toBe(ranged ? 'ranged-attack' : weapon.range ? 'melee-or-ranged-attack' : 'melee-attack');
      expect(made.ability, name).toBe(ranged || has('finesse') ? 'dex' : 'str');
      expect(damage, name).toMatchObject({ ...(weapon.damage.dice ? { dice: weapon.damage.dice } : { amount: weapon.damage.flat }), type: weapon.damage.type, ability: made.ability });
      expect(made.reach, name).toBe(ranged ? undefined : has('reach') ? 10 : 5);
      expect(made.range, name).toEqual(weapon.range);
    }
  });

  it('keeps the number of dice, the longer reach, and a two-handed die', () => {
    const big = { ...blankAction('melee-attack'), name: 'longsword', reach: 10, damage: [{ dice: '2d10', ability: 'str' as const, type: 'fire' as const }, { dice: '1d6', type: 'fire' as const }] };
    const made = weaponAttack(big, namedWeapon(big.name, rows)!, mods);
    expect(made.reach).toBe(10);
    expect(made.damage).toEqual([{ dice: '2d10', ability: 'str', type: 'slashing' }, { dice: '1d6', type: 'fire' }]);
  });

  it('is offered in the card, adds the weapon to Gear, and undoes both', async () => {
    const el = await openPage({ 'creature.json': { rows: [], weapons: rows }, 'lookups.json': [{ key: 'equipment/longsword', name: 'Longsword', group: false, path: `${RULESET}/rules/weapons/#equipment-longsword` }] });
    await press(el, '+ Action');
    const name = el.querySelector<HTMLElement>('[data-card-body="actions.0"] [data-control-path="actions.0.name"]')!;
    const input = (name.matches('input, textarea') ? name : name.querySelector('input, textarea')) as HTMLInputElement;
    input.value = 'Longsword';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    await press(el, 'Use Longsword');
    const printed = (path: string) => el.querySelector(`[data-card-path="${path}"] .page-line__content`)!.textContent!;
    expect(printed('actions.0')).toContain('(1d8) Slashing');
    expect(printed('gear')).toMatch(/longsword/i);
    expect(button(el, 'Use Longsword')).toBeUndefined();
    await press(el, 'Undo');
    expect(el.querySelector('[data-card-path="gear"]')).toBeNull();
  });
});

describe('an item’s rarity chip', () => {
  const none = () => undefined;
  const item = (stats: Partial<ItemStats>): ItemStats => ({ category: 'wondrous-item', rarity: 'common', attunement: { required: false }, effect: '', ...stats });
  const chip = (stats: ItemStats) => rarityChips(stats, itemHints(stats), balance, none)[0];
  const bonus = (value: number, kind = 'attack-bonus') => [{ kind, value }] as ItemStats['modifiers'];
  const armor = (rarity: ItemStats['rarity'], rest: Partial<ItemStats> = {}) => item({ category: 'armor', rarity, baseItem: { any: [{ ref: 'equipment-group/heavy-armor' }] }, ...rest });

  it('reads the Rules data’s bonuses, then the text’s', () => {
    expect(chip(item({ modifiers: bonus(3) }))?.facts.estimate).toBe('very-rare');
    expect(chip(item({ modifiers: bonus(1), effect: 'You have a +3 bonus to AC.' }))).toBeUndefined();
    expect(chip(item({ effect: 'You have a +3 bonus to AC.' }))?.facts.estimate).toBe('very-rare');
  });

  it('puts armor’s bonus a rarity higher, and a shield’s where a weapon’s is', () => {
    const plate = armor('uncommon', { effect: 'You have a +2 bonus to AC while wearing this armor.' });
    expect(chip(plate)?.facts.estimate).toBe('very-rare');
    expect(chip({ ...plate, baseItem: { oneOf: [{ ref: 'equipment/shield' }] } })).toBeUndefined();
    expect(chip(armor('rare', { modifiers: bonus(1, 'ac-bonus') }))).toBeUndefined();
  });

  it('speaks at two steps off, not one', () => {
    expect(chip(item({ rarity: 'uncommon', modifiers: bonus(2) }))).toBeUndefined();
  });

  it('says beside attunement what the guideline asks of a strong item, whatever its rarity', () => {
    const attune = (stats: ItemStats, level?: number) => attunementChips(stats, itemHints(stats), () => level)[0];
    const fireballs = item({ category: 'wand', rarity: 'rare', spells: [{ spell: { ref: 'spell/fireball' } }] });
    expect(chipText(attune(item({ rarity: 'uncommon', modifiers: bonus(2) }))!).detail).toBe('An item with a +2 bonus usually requires attunement. Leave it off if you mean it.');
    expect(chipText(attune(fireballs, 3)!).detail).toContain('a level 3 spell');
    expect(attune(fireballs, 3)).toMatchObject({ field: 'attunement', id: 'item:attunement' });
    expect(attune(fireballs, 2)).toBeUndefined();
    expect(attune(item({ modifiers: bonus(1) }))).toBeUndefined();
    expect(attune(item({ modifiers: bonus(3), attunement: { required: true } }))).toBeUndefined();
    expect(attune(item({ category: 'potion', modifiers: bonus(3) }))).toBeUndefined();
    // The rarity chip keeps to rarity.
    expect(chipText(chip(item({ modifiers: bonus(3) }))!).detail).not.toContain('attunement');
  });

  it('says in a spell chip’s reason what the guideline asks of repeating damage', () => {
    const hints = { dice: '8d6', repeating: true };
    expect(chipText(levelChips(9, hints, balance)[0]!).detail).toContain('Concentration');
    expect(chipText(levelChips(9, hints, balance, true)[0]!).detail).not.toContain('Concentration');
  });
});
