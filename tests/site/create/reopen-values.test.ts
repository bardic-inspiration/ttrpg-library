// @vitest-environment happy-dom
// The other values in text (docs/site/create.md#slots): each form reads back what it writes, and opens again on what made it.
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
import { CREATURE_TOKENS, mentionFinder, refChoices, refNames, textRefs } from '#site/lib/create/editor-support.ts';
import { slotSpecs, type SlotSpec, type SlotValues } from '#site/lib/create/slots.ts';
import { loadEntries } from '#site/lib/data/library.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { read, RULESET } from './helpers.ts';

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
      snippets: [],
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
