// @vitest-environment happy-dom
// The read-mode prose on a page form's sheet (docs/site/create.md#page-forms) prints each `{ref:…}` as its target's name,
// as plain text: the lines sit inside their cards' trigger buttons.
import { h, render } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { termMatcher } from '#lib/text.ts';
import { EditorEnvContext, type EditorEnv } from '#site/components/create/editor-env.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { mentionFinder, textRefs } from '#site/lib/create/editor-support.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { blankFeature } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import { blankOption } from '#site/rulesets/dnd-5e-2024/forms/class-option.ts';
import { blankTrait } from '#site/rulesets/dnd-5e-2024/forms/species.ts';
import type { Draft, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { RULESET } from './helpers.ts';

const TEXT = 'Cast {ref:spell/detect-magic} after a {ref:glossary/long-rest}.';

const env: EditorEnv = {
  type: 'feat',
  tokens: [],
  refs: () => [],
  refLabel: () => undefined,
  textRefs: textRefs([{ type: 'spell', id: 'detect-magic', name: 'Detect Magic' }], [{ key: 'glossary/long-rest', name: 'Long Rest' } as never], RULESET),
  mentions: mentionFinder([]),
  snippets: [],
  blocklist: termMatcher([]),
};

const blank = (type: string): Draft => forms[type]!.blank!();

/** Each sheet's draft with a ref in every read-mode line, and how many lines print it. */
const DRAFTS: Record<string, [Draft, number]> = {
  condition: [{ ...blank('condition'), stats: { effects: [{ name: 'Sight', text: TEXT }] } }, 1],
  feat: [{ ...blank('feat'), stats: { category: 'general', benefits: [{ name: 'Sight', text: TEXT }] } }, 1],
  species: [{ ...blank('species'), components: { 'species-trait': [{ ...blankTrait(), name: 'Sight', stats: { text: TEXT } }] } }, 1],
  subclass: [{ ...blank('subclass'), components: { 'class-feature': [{ ...blankFeature(3), name: 'Sight', stats: { levels: [3], text: TEXT } }] } }, 1],
  class: [
    {
      ...blank('class'),
      stats: { ...(blank('class').stats as object), optionLists: [{ name: 'Gifts', text: '', options: [{ ref: 'class-option/x-sight' }] }] },
      components: {
        'class-feature': [{ ...blankFeature(1), name: 'Sight', stats: { levels: [1], text: TEXT } }],
        'class-option': [{ ...blankOption(), name: 'Sight', stats: { prerequisite: TEXT, cost: TEXT, text: TEXT, repeatable: TEXT } }],
      },
    },
    5,
  ],
};

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
});

describe('refs on a sheet’s read-mode lines', () => {
  it.each(Object.entries(DRAFTS))('%s: prints names, with no link inside a button', async (type, [draft, lines]) => {
    root = document.createElement('div');
    document.body.appendChild(root);
    const form = forms[type] as PageFormModule;
    render(
      h(EditorEnvContext.Provider, { value: env }, h(PageForm, { form, type, draft, onChange: () => {}, author: 'tester', onAuthorChange: () => {}, problems: [], phone: false, library: [] })),
      root,
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    const text = root.querySelector('.page-form__sheet')!.textContent!;
    expect(text.split('Detect Magic').length - 1).toBe(lines);
    expect(text.split('Long Rest').length - 1).toBe(lines);
    expect(text).not.toContain('detect-magic');
    expect(text).not.toContain('long-rest');
    expect(root.querySelectorAll('button a')).toHaveLength(0);
  });
});
