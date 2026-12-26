// @vitest-environment happy-dom
// The damage form (docs/site/create.md#damage): it reads back what it writes, and opens again on a token's chip, on damage written in
// words, and on a phrase typed in full.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { stringsIn } from '#lib/check/text.ts';
import { deriveCreature } from '#rulesets/dnd-5e-2024/derive.ts';
import { tables } from '#rulesets/dnd-5e-2024/index.ts';
import { parseToken, renderToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { EditorEnvContext, type EditorEnv } from '#site/components/create/editor-env.ts';
import RulesField from '#site/components/create/RulesField.tsx';
import { CREATURE_TOKENS, mentionFinder, refChoices, refNames, textRefs, typedDamage } from '#site/lib/create/editor-support.ts';
import { rankItems, snippetsFor, type Skeleton } from '#site/lib/create/skeletons.ts';
import { editableRolls, slotSpecs, type SlotSpec, type SlotValues } from '#site/lib/create/slots.ts';
import { loadEntries } from '#site/lib/data/library.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { read, RULESET } from './helpers.ts';

const rules = lookupEntries(loadRules().filter((r) => r.ruleset === RULESET));
type Form = Extract<SlotSpec, { control: 'form' }>;
const form = (type: string, kind: 'damage' | 'dice') => slotSpecs({ type, rules })[kind] as Form;

const DICE = ['1d4', '2d6', '3d8', '4d10', '5d12', '1d20', '12d100'];
const ABILITIES = ['', ...tables.abilities];
const TYPES = tables.damageTypes;

describe('reading what the form writes', () => {
  it('gives back every die, ability, and type of a creature’s damage', () => {
    const spec = form('creature', 'damage');
    for (const dice of DICE) {
      for (const ability of ABILITIES) {
        for (const type of ['', ...TYPES]) {
          const values: SlotValues = { dice, ability, type };
          expect(spec.read!(spec.text(values))).toEqual(values);
        }
      }
    }
  });

  it('gives back every die, bonus, and type written in words', () => {
    const spec = form('spell', 'damage');
    for (const die of DICE) {
      for (const dice of [die, `${die} + 3`]) {
        for (const type of TYPES) {
          const values: SlotValues = { dice, ability: '', type };
          expect(spec.read!(spec.text(values))).toEqual(values);
        }
      }
    }
    const bare = form('item', 'dice');
    expect(bare.read!(bare.text({ dice: '1d6 + 1' }))).toEqual({ dice: '1d6 + 1' });
    expect(spec.read!('1d4 − 1 Fire damage')).toBeUndefined();
    expect(spec.read!('some Fire damage')).toBeUndefined();
  });

  it('reads every damage token in the library', () => {
    const spec = form('creature', 'damage');
    const tokens = loadEntries(loadRules()).flatMap(({ entry }) => [...stringsIn(entry, '')].flatMap(({ text }) => text.match(/\{dmg:[^{}]*\}/g) ?? []));
    expect(tokens.length).toBeGreaterThan(100);
    for (const token of tokens) expect(spec.text(spec.read!(token)!), token).toBe(token);
  });

  it('marks damage of one type whole, and otherwise the dice alone', () => {
    const marked = (text: string) => editableRolls(text).map((r) => [r.kind, text.slice(r.from, r.to)]);
    expect(marked('8d6 Fire damage, or 1d8 Acid, Cold, or Fire damage, for 1d4 hours; {dmg:1d4}')).toEqual([
      ['damage', '8d6 Fire damage'],
      ['dice', '1d8'],
      ['dice', '1d4'],
    ]);
  });
});

const stats = (read('content', RULESET, 'creature', 'jackal.json') as { stats: CreatureStats }).stats;
const derived = deriveCreature({ ...stats, abilities: { ...stats.abilities, str: 14 } }, tables);

describe('damage typed as the books print it', () => {
  it('is a token where an ability or nothing gives its numbers', () => {
    expect(typedDamage('3 (1d6) Fire damage', derived, tables)).toBe('dmg:1d6:fire');
    expect(typedDamage('9 (2d6 + 2) Cold damage', derived, tables)).toBe('dmg:2d6+str:cold');
    expect(typedDamage('9 (1d6) Fire damage', derived, tables)).toBeUndefined();
    expect(typedDamage('3 (1d6) Magic damage', derived, tables)).toBeUndefined();
  });
});

describe('in the editor', () => {
  let root: HTMLDivElement | undefined;
  afterEach(() => {
    if (root) render(null, root);
    root?.remove();
    root = undefined;
  });

  async function mount(type: string, start: string) {
    const tokenText = (body: string) => {
      const { token } = parseToken(body, tables);
      return token && renderToken(token, derived);
    };
    const env: EditorEnv = {
      type,
      tables,
      derived,
      tokenText,
      tokens: CREATURE_TOKENS,
      refs: (q) => refChoices(q, [], rules),
      refLabel: refNames([], rules),
      textRefs: textRefs([], rules, RULESET),
      mentions: mentionFinder([]),
      snippets: () => [],
      slots: slotSpecs({ type, rules, tokenText }),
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
    const choose = (label: string, value: string) => {
      const select = panel()!.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const update = async () => {
      await vi.waitFor(() => expect(panel()!.querySelector('button.button--primary, .slot-editor__foot button')?.textContent).toBe('Update'));
      panel()!.querySelector<HTMLFormElement>('form')!.requestSubmit();
    };
    return { el, panel, choose, update, stored: () => latest };
  }

  it('opens the form on a damage chip, with no code on screen, and updates the token', async () => {
    const editor = await mount('creature', 'Takes {dmg:2d6+str:slashing}.');
    const words = editor.el.querySelector<HTMLElement>('.rte-chip__words')!;
    expect(words.title).not.toContain('{');
    words.click();
    await vi.waitFor(() => expect(editor.panel()?.querySelector('.slot-editor')).not.toBeNull());
    expect(editor.el.textContent).not.toContain('{');
    expect(editor.el.querySelector('.slot-editor__words')!.textContent!.trim()).toBe('9 (2d6 + 2) Slashing damage: 2d6 + 2, 9 on average');
    editor.choose('Type', 'fire');
    await editor.update();
    await vi.waitFor(() => expect(editor.stored()).toBe('Takes {dmg:2d6+str:fire}.'));
  });

  it('offers a creature’s “Damage roll” above the plain words that match as well', () => {
    const items = [...snippetsFor(read('rulesets', RULESET, 'skeletons.json') as Skeleton[], 'creature', 'rules'), ...CREATURE_TOKENS];
    for (const query of ['damage', 'fire']) {
      const found = rankItems(items, query).map((item) => item.label);
      expect(found.indexOf('Damage roll'), query).toBeLessThan(found.indexOf('Damage type'));
    }
  });

  it('puts “Damage roll” from / in as a form to fill, not a fixed roll', async () => {
    const editor = await mount('creature', 'Takes {slot:damage:Damage}.');
    editor.el.querySelector<HTMLElement>('.rte-chip--slot .rte-chip__words')!.click();
    await vi.waitFor(() => expect(editor.panel()?.querySelector('.slot-editor')).not.toBeNull());
    expect(CREATURE_TOKENS.find((t) => t.id === 'dmg')!.opens).toEqual({ kind: 'damage', label: 'Damage' });
    editor.panel()!.querySelector<HTMLFormElement>('form')!.requestSubmit();
    await vi.waitFor(() => expect(editor.stored()).toBe('Takes {dmg:2d6:fire}.'));
  });

  it('marks damage in words, and Update puts the new words in their place', async () => {
    const editor = await mount('spell', 'It takes 8d6 Fire damage at once.');
    const value = () => editor.el.querySelector<HTMLElement>('.rte-value')!;
    await vi.waitFor(() => expect(value().textContent).toBe('8d6 Fire damage'));
    value().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await vi.waitFor(() => expect(editor.panel()?.querySelector('.slot-editor')).not.toBeNull());
    expect(editor.el.querySelector('.slot-editor__words')!.textContent!.trim()).toBe('28 (8d6) Fire damage: 8d6, 28 on average');
    editor.choose('Type', 'cold');
    await editor.update();
    await vi.waitFor(() => expect(editor.stored()).toBe('It takes 8d6 Cold damage at once.'));
    expect(editor.panel()).toBeNull();
  });
});
