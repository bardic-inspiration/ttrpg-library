// @vitest-environment happy-dom
// The values a form writes by itself (docs/site/create.md#page-forms): what a new part, a group, a level, or a turned-off part
// starts, keeps, and gives back.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import type { EquipmentStats, ItemStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import Scrub from '#site/components/create/page/Scrub.tsx';
import { slotSpecs, type SlotSpec } from '#site/lib/create/slots.ts';
import { changeGroup, blankEquipment, stepUp } from '#site/rulesets/dnd-5e-2024/forms/equipment.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Draft, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { pickDie, read, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
  root = undefined;
});

/** Opens a type's sheet on `stats` and follows its draft. */
function sheet<T>(type: string, stats: T) {
  const state = { latest: { name: 'Test', summary: '', stats, rest: {} } as Draft };
  const form = forms[type] as PageFormModule;
  function Harness() {
    const [draft, setDraft] = useState(state.latest);
    state.latest = draft;
    return h(PageForm, { form, type, draft, onChange: setDraft, author: 'tester', onAuthorChange: () => {}, problems: [], phone: false, library: [] });
  }
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(Harness, {}), root);
  return { el: root, stats: () => state.latest.stats as T };
}

const button = (name: string) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!;
const press = async (name: string) => {
  button(name).click();
  await flush();
};
const openCard = async (path: string) => {
  document.querySelector<HTMLElement>(`[data-card-path="${path}"] .page-line__trigger`)!.click();
  await flush();
};
const type = async (label: string, value: string) => {
  const spin = document.querySelector<HTMLElement>(`[role="spinbutton"][aria-label="${label}"]`)!;
  spin.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await flush();
  const input = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await flush();
};

const equipment = readdirSync(join(process.cwd(), 'rulesets', RULESET, 'rules', 'equipment')).map((file) => read('rulesets', RULESET, 'rules', 'equipment', file) as { id: string; stats: EquipmentStats });

const weaponOf = (dice: string): EquipmentStats => ({ group: 'martial-melee-weapons', cost: { amount: 1, unit: 'gp' }, weapon: { damage: { dice, type: 'slashing' }, mastery: { ref: 'mastery-property/vex' } } });

describe('adding variants to equipment', () => {
  const stats: EquipmentStats = { ...weaponOf('1d10'), cost: { amount: 25, unit: 'gp' }, weight: 6, weightNote: 'full' };

  it('moves the cost and weight into the first variant, and removing them gives these back', async () => {
    const form = sheet('equipment', stats);
    await press('+ Variant');
    expect(form.stats().variants).toEqual([{ name: '', cost: stats.cost, weight: 6 }, { name: '', cost: stats.cost }]);
    expect(form.stats()).not.toHaveProperty('cost');
    expect(form.stats()).not.toHaveProperty('weight');
    await press('Remove variants');
    expect(form.stats()).toEqual(stats);
  });

  it('gives them back when the last variant is removed by itself', async () => {
    const form = sheet('equipment', stats);
    await press('+ Variant');
    await press('Remove variant 2');
    await press('Remove variant 1');
    expect(form.stats()).toEqual(stats);
  });
});

describe('versatile damage', () => {
  const versatile = equipment.filter((e) => e.stats.weapon?.versatile !== undefined);

  it('starts one die up, as all seven SRD Versatile weapons have it', () => {
    expect(versatile).toHaveLength(7);
    for (const { stats } of versatile) expect(stepUp(stats.weapon!.damage.dice!)).toBe(stats.weapon!.versatile);
  });

  it('follows the damage until the author sets it', async () => {
    const form = sheet('equipment', weaponOf('1d10'));
    await openCard('weapon.properties');
    await press('Versatile');
    expect(form.stats().weapon!.versatile).toBe('1d12');
    const damage = (die: string) => pickDie(form.el, 'Damage: die', die);
    await damage('d6');
    expect(form.stats().weapon!.versatile).toBe('1d8');
    await pickDie(document.body, 'Versatile dice: die', 'd12');
    await damage('d4');
    expect(form.stats().weapon!.versatile).toBe('1d12');
  });
});

describe('changing an equipment group', () => {
  const armors = equipment.filter((e) => e.stats.armor && e.stats.group !== 'shields');

  it('gives each of the twelve SRD armors its group’s Dexterity rule', () => {
    expect(armors).toHaveLength(12);
    for (const { stats } of armors) {
      for (const from of ['light-armor', 'medium-armor', 'heavy-armor', 'shields']) {
        const { armor } = changeGroup(changeGroup(blankEquipment(), from), stats.group);
        expect([armor!.dex, armor!.dexMax], `${from} to ${stats.group}`).toEqual([stats.armor!.dex, stats.armor!.dexMax]);
      }
    }
  });

  it('starts Ammunition on a Ranged group, unless the weapon is Thrown, and drops it on a Melee one', () => {
    const ranged = changeGroup(weaponOf('1d8'), 'martial-ranged-weapons').weapon!;
    expect(ranged).toMatchObject({ properties: [{ ref: 'weapon-property/ammunition' }], ammunition: 'Arrow', range: { normal: 80, long: 320 } });
    const melee = changeGroup(changeGroup(weaponOf('1d8'), 'martial-ranged-weapons'), 'martial-melee-weapons').weapon!;
    expect(melee).not.toHaveProperty('properties');
    expect(melee).not.toHaveProperty('ammunition');
    expect(melee).not.toHaveProperty('range');
    const thrown = weaponOf('1d4');
    thrown.weapon = { ...thrown.weapon!, properties: [{ ref: 'weapon-property/thrown' }], range: { normal: 20, long: 60 } };
    expect(changeGroup(thrown, 'simple-ranged-weapons').weapon).toEqual(thrown.weapon);
  });
});

const spell = (level: number, extra: Partial<SpellStats> = {}): SpellStats => ({ ...(forms.spell!.blank!().stats as SpellStats), level, ...extra });

describe('a spell that changes level', () => {
  it('keeps the text a cantrip doesn’t use in a box that can move or remove it', async () => {
    const form = sheet('spell', spell(0, { higherLevels: 'More damage.' }));
    expect(form.el.textContent).toContain('Not used by a cantrip');
    expect(form.el.querySelector('[data-control-path="higherLevels"]')).toBeTruthy();
    await press('Move to Cantrip Upgrade');
    expect(form.stats().cantripUpgrade).toBe('More damage.');
    expect(form.stats().higherLevels).toBeUndefined();
  });

  it('does the same for a leveled spell, and removes it', async () => {
    const form = sheet('spell', spell(1, { cantripUpgrade: 'Old.' }));
    expect(form.el.textContent).toContain('Not used by a leveled spell');
    await press('Remove Cantrip Upgrade');
    expect(form.stats().cantripUpgrade).toBeUndefined();
    expect(form.el.textContent).not.toContain('Not used');
  });
});

describe('a whole number', () => {
  it('is rounded to its step, unless the control takes a fraction', async () => {
    let latest = { whole: 10, feet: 30, part: 1 };
    function Harness() {
      const [value, setValue] = useState(latest);
      latest = value;
      return h('div', {},
        h(Scrub<number>, { label: 'Whole', value: value.whole, onChange: (whole) => setValue({ ...value, whole }) }),
        h(Scrub<number>, { label: 'Feet', value: value.feet, step: 5, onChange: (feet) => setValue({ ...value, feet }) }),
        h(Scrub<number>, { label: 'Part', value: value.part, step: 0.25, decimal: true, onChange: (part) => setValue({ ...value, part }) }));
    }
    root = document.createElement('div');
    document.body.appendChild(root);
    render(h(Harness, {}), root);
    await type('Whole', '2.7');
    await type('Feet', '32');
    await type('Part', '0.1');
    expect(latest).toEqual({ whole: 3, feet: 30, part: 0.1 });
  });
});

describe('turning a part off and on again', () => {
  it('gives back a spell’s material and its cost', async () => {
    const m = { text: 'a ruby', costGp: 300, consumed: true as const };
    const form = sheet('spell', spell(1, { components: { v: true, s: true, m } }));
    await press('Remove cost');
    await press('+ Cost');
    expect(form.stats().components.m).toEqual(m);
    await press('M');
    await press('M');
    expect(form.stats().components.m).toEqual(m);
  });

  it('gives back who may attune', async () => {
    const attunement = { required: true, requirement: 'by a Wizard' };
    const form = sheet<ItemStats>('item', { ...(forms.item!.blank!().stats as ItemStats), attunement });
    await press('Requires attunement');
    await press('Requires attunement');
    expect(form.stats().attunement).toEqual(attunement);
  });

  it('gives back a class’s cantrips', async () => {
    const warlock = read('content', RULESET, 'class', 'warlock.json');
    const cantrips = [1, 1, 1, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6];
    const stats = forms.class!.toDraft(warlock as never).stats as { spellcasting: { cantrips: number[] } };
    const form = sheet('class', { ...stats, spellcasting: { ...stats.spellcasting, cantrips } });
    await press('Cantrips');
    await press('Cantrips');
    expect((form.stats() as typeof stats).spellcasting.cantrips).toEqual(cantrips);
  });
});

describe('+ Spells on an item', () => {
  it('opens the card with its search focused, and adds no empty row', async () => {
    const form = sheet<ItemStats>('item', forms.item!.blank!().stats as ItemStats);
    await press('+ Spells');
    expect(form.stats().spells).toBeUndefined();
    await vi.waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Add a spell from the library'));
    await press('Done');
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('+ Spells'));
  });
});

describe('damage in a new spell', () => {
  const dice = (type: string, level?: number) => (slotSpecs({ type, rules: [], ...(level !== undefined && { level }) }).damage as Extract<SlotSpec, { control: 'form' }>).start.dice;

  it('starts at the spell’s own level', () => {
    expect(dice('spell', 0)).toBe('1d10');
    expect(dice('spell', 1)).toBe('3d8');
    expect(dice('spell', 3)).toBe('5d10');
  });
});
