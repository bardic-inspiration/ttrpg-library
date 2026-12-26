// @vitest-environment happy-dom
// The other values in text (docs/site/create.md#slots): each form reads back what it writes, and opens again on what made it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { stringsIn } from '#lib/check/text.ts';
import { deriveCreature } from '#rulesets/dnd-5e-2024/derive.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import { parseToken, renderToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { CreatureStats, SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { EditorEnvContext, type EditorEnv } from '#site/components/create/editor-env.ts';
import RulesField from '#site/components/create/RulesField.tsx';
import { CREATURE_TOKENS, mentionFinder, refChoices, refNames, textRefs } from '#site/lib/create/editor-support.ts';
import { editableAreas, slotSpecs, targetsArea, type SlotSpec, type SlotValues } from '#site/lib/create/slots.ts';
import { loadEntries } from '#site/lib/data/library.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { checkEntry } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import { withShape } from '#site/rulesets/dnd-5e-2024/forms/spell-sheet.tsx';
import { formatRange } from '#site/rulesets/dnd-5e-2024/lib/spell.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

const rules = lookupEntries(loadRules().filter((r) => r.ruleset === RULESET));
const stats = (read('content', RULESET, 'creature', 'jackal.json') as { stats: CreatureStats }).stats;
const derived = deriveCreature(stats, tables);
const tokenText = (body: string) => {
  const { token } = parseToken(body, tables);
  return token && renderToken(token, derived);
};
type Form = Extract<SlotSpec, { control: 'form' }>;
const specs = slotSpecs({ type: 'creature', rules, tokenText, derived });
const form = (kind: 'attack-bonus' | 'save-dc' | 'modifier') => specs[kind] as Form;

const inLibrary = (pattern: RegExp) => loadEntries(loadRules()).flatMap(({ entry }) => [...stringsIn(entry, '')].flatMap(({ text }) => text.match(pattern) ?? []));

describe('reading what the DC, attack bonus, and modifier forms write', () => {
  const ADJUSTS = [0, 1, -2];

  it('gives back every ability and adjustment, and a fixed DC', () => {
    for (const ability of tables.abilities) {
      for (const adjust of ADJUSTS) {
        const dc: SlotValues = { ability, adjust, value: 15 };
        expect(form('save-dc').read!(form('save-dc').text(dc))).toEqual(dc);
        const atk: SlotValues = { ability, adjust };
        expect(form('attack-bonus').read!(form('attack-bonus').text(atk))).toEqual(atk);
      }
      expect(form('modifier').read!(form('modifier').text({ ability }))).toEqual({ ability });
    }
    const fixed: SlotValues = { ability: 'fixed', adjust: 0, value: 13 };
    expect(form('save-dc').text(fixed)).toBe('{dc=13}');
    expect(form('save-dc').read!('{dc=13}')).toEqual(fixed);
  });

  it('reads every one of these tokens in the library', () => {
    for (const [kind, pattern] of [['save-dc', /\{dc[:=][^{}]*\}/g], ['attack-bonus', /\{atk:[^{}]*\}/g], ['modifier', /\{mod:[^{}]*\}/g]] as const) {
      const found = inLibrary(pattern);
      for (const token of found) expect(form(kind).text(form(kind).read!(token)!), token).toBe(token);
      if (kind === 'save-dc') expect(found.length).toBeGreaterThan(0);
    }
  });

  it('offers each ability with the number it gives', () => {
    const [ability] = form('save-dc').fields;
    expect(ability).toMatchObject({ control: 'options' });
    expect((ability as unknown as { options: { label: string }[] }).options.map((o) => o.label)).toContain(`Constitution (${tokenText('dc:con')})`);
  });
});

describe('areas in words', () => {
  const area = specs.area as Form;

  it('gives back every shape and size, linked or plain', () => {
    for (const shape of ['cone', 'cube', 'cylinder', 'emanation', 'line', 'sphere']) {
      for (const size of [5, 8, 30, 120]) {
        const values: SlotValues = { size, shape, width: shape === 'line' ? 10 : 5, height: shape === 'cylinder' ? 25 : 40 };
        expect(area.read!(area.text(values))).toMatchObject(values);
        const plain = targetsArea('').spec;
        expect(plain.read!(plain.text({ ...values, article: 'A' }))).toMatchObject(values);
      }
    }
    expect(area.read!('a 20-foot-radius Cube')).toBeUndefined();
  });

  it('reads every area in the library it marks', () => {
    let count = 0;
    for (const { entry } of loadEntries(loadRules())) {
      for (const { text } of stringsIn(entry, '')) {
        for (const { from, to } of editableAreas(text)) {
          const words = text.slice(from, to);
          expect(area.text(area.read!(words)!)).toBe(words);
          count++;
        }
      }
    }
    expect(count).toBeGreaterThan(100);
  });

  it('adds an area to whom a save targets, and changes the one there', () => {
    const added = targetsArea('');
    expect(added.put(added.spec.text(added.spec.start))).toBe('each creature in a 15-foot Cone');
    const found = targetsArea('each creature in an 80-foot Cone it can see');
    expect(found.put(found.spec.text({ ...found.values!, size: 30 }))).toBe('each creature in a 30-foot Cone it can see');
  });
});

describe('in the editor', () => {
  let root: HTMLDivElement | undefined;
  afterEach(() => {
    if (root) render(null, root);
    root?.remove();
    root = undefined;
  });

  async function mount(start: string) {
    const env: EditorEnv = {
      type: 'creature',
      tables,
      derived,
      tokenText,
      tokens: CREATURE_TOKENS,
      refs: (q) => refChoices(q, [], rules),
      refLabel: refNames([], rules),
      textRefs: textRefs([], rules, RULESET),
      mentions: mentionFinder([]),
      snippets: () => [],
      slots: specs,
    };
    let latest = start;
    function Harness() {
      const [value, setValue] = useState(start);
      latest = value;
      return h(EditorEnvContext.Provider, { value: env }, h(RulesField, { label: 'Text', value, onChange: (next) => setValue(next ?? '') }));
    }
    root = document.createElement('div');
    document.body.append(root);
    render(h(Harness, {}), root);
    const el = root;
    await vi.waitFor(() => expect(el.querySelector('.ProseMirror')).not.toBeNull());
    const panel = () => el.querySelector<HTMLElement>('.rte-menu--chip');
    const open = async () => {
      el.querySelector<HTMLElement>('.rte-chip__words')!.click();
      await vi.waitFor(() => expect(panel()).not.toBeNull());
    };
    const choose = async (label: string, value: string) => {
      const select = panel()!.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const submit = async () => {
      await new Promise((done) => setTimeout(done));
      panel()!.querySelector<HTMLFormElement>('form')!.requestSubmit();
    };
    return { el, panel, open, choose, submit, stored: () => latest };
  }

  it.each([
    ['{dc:con}', 'str', '{dc:str}'],
    ['{atk:str}', 'dex', '{atk:dex}'],
    ['{mod:str}', 'wis', '{mod:wis}'],
    ['{dc=15}', 'con', '{dc:con}'],
  ])('opens a form on %s and updates it', async (token, ability, expected) => {
    const editor = await mount(`A ${token} here.`);
    await editor.open();
    expect(editor.panel()!.querySelector('input[aria-label="Value"]')).toBeNull();
    expect(editor.panel()!.textContent).not.toContain('{');
    await editor.choose('Ability', ability);
    await editor.submit();
    await vi.waitFor(() => expect(editor.stored()).toBe(`A ${expected} here.`));
  });

  it('opens a focused number on Enter, and puts the value in on Enter in its box', async () => {
    const editor = await mount('A {dc=15} here.');
    await editor.open();
    const enter = (at: string) => editor.panel()!.querySelector(at)!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    enter('[role="spinbutton"][aria-label="DC"]');
    await vi.waitFor(() => expect(editor.panel()?.querySelector('input[aria-label="DC"]')).toBeTruthy());
    expect(editor.stored()).toBe('A {dc=15} here.');
    const input = editor.panel()!.querySelector<HTMLInputElement>('input[aria-label="DC"]')!;
    input.value = '17';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    enter('input[aria-label="DC"]');
    await vi.waitFor(() => expect(editor.stored()).toBe('A {dc=17} here.'));
  });

  it('opens the list of conditions on a link to one', async () => {
    const editor = await mount('It is {ref:condition/prone}.');
    await editor.open();
    const options = [...editor.panel()!.querySelectorAll('[role="option"]')];
    expect(options.length).toBe(15);
  });

  it('opens the area form on the words of an area, and updates them', async () => {
    const editor = await mount('Fire fills a 20-foot-radius {ref:glossary/sphere} here.');
    await vi.waitFor(() => expect(editor.el.querySelector('.rte-value')).not.toBeNull());
    editor.el.querySelector<HTMLElement>('.rte-value')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await vi.waitFor(() => expect(editor.panel()?.querySelector('.slot-editor')).not.toBeNull());
    await editor.choose('Shape', 'cube');
    await editor.submit();
    await vi.waitFor(() => expect(editor.stored()).toBe('Fire fills a 20-foot {ref:glossary/cube} here.'));
  });

  it('gives the proficiency bonus nothing but its ×', async () => {
    const editor = await mount('Adds {pb} here.');
    const words = editor.el.querySelector<HTMLElement>('.rte-chip__words')!;
    expect(words.getAttribute('role')).toBeNull();
    words.click();
    await new Promise((done) => setTimeout(done, 10));
    expect(editor.panel()).toBeNull();
    expect(editor.el.querySelector('.rte-chip__remove')).not.toBeNull();
  });
});

describe('a spell’s Range line', () => {
  const range = (area: Record<string, unknown>) => ({ kind: 'distance', feet: 120, area }) as SpellStats['range'];

  it('prints a Line’s width and a Cylinder’s height when given', () => {
    expect(formatRange(range({ shape: 'line', size: 60, width: 5 }))).toBe('120 feet (60-foot Line, 5 feet wide)');
    expect(formatRange(range({ shape: 'cylinder', size: 20, height: 40 }))).toBe('120 feet (20-foot Cylinder, 40 feet high)');
    expect(formatRange(range({ shape: 'line', size: 60 }))).toBe('120 feet (60-foot Line)');
  });

  it('takes a width only on a Line and a height only on a Cylinder', () => {
    const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());
    const spell = read('content', RULESET, 'spell', 'fire-bolt.json') as { stats: SpellStats } & Record<string, unknown>;
    const problems = (area: Record<string, unknown>) => checkEntry({ ...spell, stats: { ...spell.stats, range: range(area) } }, context).filter((i) => /range\.area/.test(i.message));
    expect(problems({ shape: 'line', size: 60, width: 10 })).toEqual([]);
    expect(problems({ shape: 'cylinder', size: 20, height: 40 })).toEqual([]);
    expect(problems({ shape: 'cone', size: 15, width: 5 })).not.toEqual([]);
    expect(problems({ shape: 'line', size: 60, height: 5 })).not.toEqual([]);
    expect(problems({ shape: 'line', size: 60, width: 0 })).not.toEqual([]);
  });

  it('keeps a width and a height with their own shape alone', () => {
    expect(withShape({ shape: 'line', size: 60, width: 10 }, 'cone')).toEqual({ shape: 'cone', size: 60 });
    expect(withShape({ shape: 'line', size: 60, width: 10 }, 'line')).toEqual({ shape: 'line', size: 60, width: 10 });
  });
});
