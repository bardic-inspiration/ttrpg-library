// @vitest-environment happy-dom
// The editor inside a form field (docs/site/create.md#the-editor-in-the-forms): the validator's message under the field, Convert to token, a
// mention link by click, and a skeleton's slots.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { termMatcher } from '#lib/text.ts';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import { parseToken, renderToken } from '#rulesets/dnd-5e-2024/tokens.ts';
import type { CreatureStats, DerivedCreature } from '#rulesets/dnd-5e-2024/types.ts';
import { EditorEnvContext, type EditorEnv } from '#site/components/create/editor-env.ts';
import EditText from '#site/components/create/page/EditText.tsx';
import { CREATURE_TOKENS, mentionFinder, mentionTerms, pickRecords, refChoices, refNames, textRefs } from '#site/lib/create/editor-support.ts';
import type { TextKind } from '#site/lib/create/skeletons.ts';
import { docFrom, nextSlot, slotsIn, textFrom } from '#site/lib/create/rules-text-schema.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { fixtures, RULESET } from './helpers.ts';

const rules = lookupEntries(loadRules().filter((r) => r.ruleset === RULESET));
const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const derived = ruleset.derive('creature', troll.stats as unknown as CreatureStats) as unknown as DerivedCreature;
const env: EditorEnv = {
  type: 'creature',
  tables,
  derived,
  tokenText: (body) => {
    const { token } = parseToken(body, tables);
    return token ? renderToken(token, derived) : undefined;
  },
  tokens: CREATURE_TOKENS,
  refs: (q) => refChoices(q, [], rules),
  refLabel: refNames([], rules),
  textRefs: textRefs([], rules, 'dnd-5e-2024'),
  mentions: mentionFinder(mentionTerms(rules)),
  snippets: () => [],
  blocklist: termMatcher(['Waterdeep']),
};

const host = document.createElement('div');
document.body.append(host);
afterEach(() => act(() => render(null, host)));

function mount(initial: string, props: { kind?: TextKind } = {}) {
  const values: (string | undefined)[] = [];
  const Field = ({ value }: { value: string }) => h(EditorEnvContext.Provider, { value: env }, h(EditText, { label: 'Text', prose: props.kind ?? 'rules', value, onChange: (v) => values.push(v) }));
  return act(() => render(h(Field, { value: initial }), host)).then(() => values);
}

describe('a prose field', () => {
  it('is the rules-text editor, never a text area', async () => {
    await mount('Plain.');
    expect(host.querySelector('textarea')).toBeNull();
    expect(host.querySelector('.rte__content')).toBeTruthy();
  });

  it('shows the validator\'s message for a blocklisted word', async () => {
    await mount('A road to Waterdeep.');
    expect(host.querySelector('.create-field__notes')?.textContent).toMatch(/"Waterdeep" is on the blocklist/);
  });

  it('offers to convert "DC 15" to a token', async () => {
    const values = await mount('Make a DC 15 saving throw.');
    expect(host.querySelector('.create-field__notes')?.textContent).toMatch(/"DC 15" is typed by hand/);
    await act(() => (host.querySelector('.create-field__notes button') as HTMLElement).click());
    expect(values[values.length - 1]).toMatch(/^Make a \{dc[:=]\w+\} saving throw\.$/);
  });

  it('does not check literal numbers in lore', async () => {
    await mount('Make a DC 15 saving throw.', { kind: 'lore' });
    expect(host.querySelector('.create-field__notes')).toBeNull();
  });

  it('underlines "Poisoned" and links it on a click', async () => {
    const values = await mount('The target has the Poisoned condition.');
    const mention = host.querySelector<HTMLElement>('.rte-mention');
    expect(mention?.textContent).toBe('Poisoned');
    await act(() => void mention!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(values[values.length - 1]).toBe('The target has the {ref:condition/poisoned} condition.');
  });
});

describe('slots', () => {
  it('finds the next slot from the caret, and the first again after the last', () => {
    const doc = docFrom('Make a {slot:ability:Ability} save, taking {slot:damage:Damage}.');
    const [first, second] = slotsIn(doc);
    expect(nextSlot(doc, 0)).toBe(first);
    expect(nextSlot(doc, first! + 1)).toBe(second);
    expect(nextSlot(doc, second! + 1)).toBe(first);
    expect(nextSlot(docFrom('No slots.'), 0)).toBeUndefined();
  });

  it('is kept as written, and one from before slots had kinds is read as words to type', () => {
    const text = '***{slot:text:Name}.*** Make a {slot:ability:Ability} save.';
    expect(textFrom(docFrom(text))).toBe(text);
    expect(textFrom(docFrom('Make a ‹Ability› save.'))).toBe('Make a {slot:text:Ability} save.');
  });
});

describe('what a page form’s pickers offer', () => {
  it('is the library’s entries and the rules data’s equipment and groups, each once', () => {
    const own = { type: 'equipment', id: 'thieves-tools', name: 'Fine Thieves’ Tools' };
    const offered = pickRecords([own], rules).filter((r) => r.type === 'equipment');
    expect(offered.filter((r) => r.id === 'thieves-tools')).toEqual([own]);
    expect(offered.map((r) => r.name)).toEqual(expect.arrayContaining(['Longsword', 'Holy Symbol']));
  });
});
