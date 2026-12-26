// @vitest-environment happy-dom
// The page forms' composed values (docs/site/create.md#page-forms): dice with a flat number among them, a least and a most as one range, an
// item's recharge and a feat's prerequisite in the words the library stores, and a problem in the form's words.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { FeatStats, ItemStats } from '#rulesets/dnd-5e-2024/types.ts';
import DiceField, { readDice, writeDice } from '#site/components/create/page/DiceField.tsx';
import PageForm from '#site/components/create/page/PageForm.tsx';
import RangeField from '#site/components/create/page/RangeField.tsx';
import { GRANT_TABLE, MODIFIER_TABLE, type RuleRow } from '#site/components/create/page/rules-fields.ts';
import { ruleLine } from '#site/components/create/page/rules-line.ts';
import { locate, pathWords, problemText } from '#site/components/create/problem-text.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Draft, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { pickDie, pickOption, read, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
let root: HTMLDivElement | undefined;
function mount(vnode: ComponentChildren) {
  root = document.createElement('div');
  document.body.appendChild(root);
  render(vnode, root);
  return root;
}
afterEach(() => {
  if (root) render(null, root);
  root?.remove();
  root = undefined;
});

/** Opens a type's sheet on `stats` and follows its draft. */
function sheet(type: string, stats: unknown) {
  const state = { latest: { name: 'Test', summary: '', stats, rest: {} } as Draft };
  const form = forms[type] as PageFormModule;
  function Harness() {
    const [draft, setDraft] = useState(state.latest);
    state.latest = draft;
    return h(PageForm, { form, type, draft, onChange: setDraft, author: 'tester', onAuthorChange: () => {}, problems: [], phone: false, library: [] });
  }
  return { el: mount(h(Harness, {})), state };
}
const choose = async (el: HTMLElement, label: string, value: string) => {
  const select = el.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  await flush();
};
const ofType = (type: string) => readdirSync(join(process.cwd(), 'content', RULESET, type)).map((file) => read('content', RULESET, type, file) as { id: string; stats: Record<string, any> });

describe('dice', () => {
  it('reads and writes every roll the library holds as it is stored', () => {
    const rolls = [
      ...ofType('item').map((e) => e.stats.charges?.max),
      ...[...ofType('equipment')].flatMap((e) => [e.stats.weapon?.damage.dice, e.stats.weapon?.versatile]),
    ].filter((roll) => roll !== undefined);
    expect(rolls.length).toBeGreaterThan(50);
    for (const roll of rolls) expect(writeDice(readDice(roll)!)).toBe(roll);
    expect(readDice('a handful')).toBeUndefined();
  });

  it('is a flat number or a roll in one control', async () => {
    let latest: string | number = 7;
    function Harness() {
      const [value, setValue] = useState<string | number>(latest);
      latest = value;
      return h(DiceField, { label: 'Charges', value, flat: true, bonus: true, onChange: setValue });
    }
    const el = mount(h(Harness, {}));
    await pickDie(el, 'Charges: die', 'd6');
    expect(latest).toBe('7d6');
    const box = el.querySelector('input')!;
    box.value = '1d8 + 1';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    expect(latest).toBe('1d8 + 1');
    await pickDie(el, 'Charges: die', 'Fixed amount, no roll');
    expect(latest).toBe(1);
  });
});

describe('a least and a most', () => {
  it('is one number until the most rises above it', async () => {
    let latest: [number, number | undefined] = [1, undefined];
    function Harness() {
      const [value, setValue] = useState(latest);
      latest = value;
      return h(RangeField, { label: 'Charges', least: value[0], most: value[1], min: 1, max: 9, onChange: (least, most) => setValue([least, most]) });
    }
    const el = mount(h(Harness, {}));
    const step = async (part: string, key: string) => {
      el.querySelector<HTMLElement>(`[aria-label="Charges: ${part}"]`)!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await flush();
    };
    await step('least', 'ArrowUp');
    expect(latest).toEqual([2, undefined]);
    await step('most', 'ArrowUp');
    expect(latest).toEqual([2, 3]);
    await step('least', 'ArrowUp');
    expect(latest).toEqual([3, undefined]);
  });
});

describe('an item’s recharge', () => {
  const item = (recharge: string) => ({ category: 'wand', rarity: 'rare', attunement: { required: false }, effect: 'x', charges: { max: 7, recharge } });
  const recharge = (state: { latest: Draft }) => (state.latest.stats as ItemStats).charges!.recharge;

  it('is dice and a time, in the library’s words', async () => {
    const { el, state } = sheet('item', item('1d6 + 1 daily at dawn'));
    el.querySelector<HTMLButtonElement>('[data-control-path="charges"]')!.click();
    await flush();
    // When comes first, then how much, as a creature's recharge reads.
    const card = el.querySelector('[data-control-path="charges.recharge"]')!;
    expect(el.querySelector('[aria-label="Recharge time"]')!.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await choose(el, 'Recharge time', 'daily at dusk');
    expect(recharge(state)).toBe('1d6 + 1 daily at dusk');
    await pickDie(el, 'Recharge: die', 'd4');
    expect(recharge(state)).toBe('1d4 + 1 daily at dusk');
  });

  it('keeps words it can’t read as dice', async () => {
    const { el, state } = sheet('item', item('1d2 expended charges daily at dawn'));
    el.querySelector<HTMLButtonElement>('[data-control-path="charges"]')!.click();
    await flush();
    expect(el.querySelector<HTMLTextAreaElement>('[data-control-path="charges.recharge"]')!.value).toBe('1d2 expended charges daily at dawn');
    expect(recharge(state)).toBe('1d2 expended charges daily at dawn');
  });
});

describe('an item’s spell', () => {
  it('is one from the library, or a name it doesn’t hold', async () => {
    const { el, state } = sheet('item', { category: 'wand', rarity: 'rare', attunement: { required: false }, effect: 'x', spells: [{ spell: { ref: '' } }] });
    el.querySelector<HTMLButtonElement>('[data-control-path="spells"]')!.click();
    await flush();
    await pickOption(el.querySelector<HTMLInputElement>('[data-control-path="spells.0.spell"]')!, 'Gloomlight');
    expect((state.latest.stats as ItemStats).spells).toEqual([{ spell: 'Gloomlight' }]);
  });
});

describe('a feat’s ability prerequisite', () => {
  it('prints as its data reads, until the author writes their own words', async () => {
    const { el, state } = sheet('feat', { category: 'general', text: 'x', requires: { abilities: ['str'], min: 13 }, prerequisite: 'Strength 13+' });
    const stats = () => state.latest.stats as FeatStats;
    el.querySelector<HTMLButtonElement>('[data-control-path="prerequisites"]')!.click();
    await flush();
    const chip = async (name: string) => {
      [...el.querySelectorAll<HTMLButtonElement>('[data-control-path="requires.abilities"] button')].find((b) => b.textContent === name)!.click();
      await flush();
    };
    await chip('DEX');
    expect(stats()).toMatchObject({ requires: { abilities: ['str', 'dex'], min: 13 }, prerequisite: 'Strength or Dexterity 13+' });

    const words = el.querySelector<HTMLInputElement>('[data-control-path="prerequisite"]')!;
    words.value = 'Strong or quick';
    words.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    await chip('CON');
    expect(stats()).toMatchObject({ requires: { abilities: ['str', 'dex', 'con'] }, prerequisite: 'Strong or quick' });
  });

  it('is worded as the library’s feats print theirs', () => {
    for (const { stats } of ofType('feat').filter((e) => e.stats.requires)) {
      const { el } = sheet('feat', stats);
      expect(el.querySelector('[data-control-path="prerequisites"]')!.textContent).toBe(`(Prerequisite: Level ${stats.level}+, ${stats.prerequisite})`);
      render(null, root!);
      root!.remove();
    }
  });
});

describe('a rule’s printed line', () => {
  it('names its kind and what it holds, for every library value', () => {
    const lines = ['feat', 'species-trait', 'class-feature'].flatMap((type) =>
      ofType(type).flatMap(({ stats }) =>
        ([[MODIFIER_TABLE, stats.modifiers], [GRANT_TABLE, stats.grants]] as const).flatMap(([table, rows]) =>
          ((rows ?? []) as RuleRow[]).map((row) => {
            const spec = table.find((s) => s.kind === row.kind)!;
            return { spec, line: ruleLine(spec, row) };
          }),
        ),
      ),
    );
    expect(lines.length).toBeGreaterThan(40);
    for (const { spec, line } of lines) {
      expect(line.startsWith(`${spec.label}: `), line).toBe(true);
      expect(line).not.toMatch(/undefined|\[object|NaN/);
    }
  });
});

describe('a problem’s words', () => {
  it('names the field and what it wants', () => {
    expect(problemText('author: must NOT have fewer than 1 characters')).toBe('Author: fill this in');
    expect(problemText('summary: must NOT have fewer than 10 characters')).toBe('Summary: write at least 10 characters');
    expect(problemText('stats.feat.ref: must match pattern "^feat/[a-z0-9]+(-[a-z0-9]+)*$"')).toBe('Feat: choose one from the library');
    expect(problemText('stats.level: a general feat has a prerequisite of level 4 or more')).toBe('Level: set it to 4 or more for a general feat');
    expect(problemText('Iron Will: stats.text: must NOT have fewer than 1 characters')).toBe('Iron Will, text: fill this in');
  });

  it('names a missing field, not what holds it', () => {
    expect(problemText('stats: missing required key "skills"')).toBe('Skills: fill this in');
    expect(problemText('Iron Will: stats: missing required key "levels"')).toBe('Iron Will, levels: fill this in');
    expect(forms.background!.controlOf!(locate('stats: missing required key "skills"'))).toBe('skills');
    expect(problemText('stats.baseItem: a weapon needs a baseItem: { "oneOf": [] }')).toBe('Base item: choose the equipment this weapon is made from');
  });

  it('leaves a message that names no field as it is', () => {
    expect(problemText('Two features share a name')).toBe('Two features share a name');
    expect(pathWords('stats.castingTime.trigger')).toBe('Casting time trigger');
  });
});
