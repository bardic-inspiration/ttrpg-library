// @vitest-environment happy-dom
// The condition page form (docs/site/create.md#the-condition-form): blank draft, schema validation
// of an effect name with a trailing period, and margin problem-link focus into the effect's card.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render, type ComponentChildren } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { ConditionStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { draftProblems } from '#site/lib/create/problems.ts';
import conditionForm from '#site/rulesets/dnd-5e-2024/forms/condition.ts';
import type { Draft, DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

let root: HTMLDivElement | undefined;
function mount(vnode: ComponentChildren) {
  root = document.createElement('div');
  document.body.appendChild(root);
  render(vnode, root);
  return root;
}

afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
    root = undefined;
  }
});

const META: DraftMeta = {
  ruleset: RULESET,
  type: 'condition',
  id: 'dazed',
  author: 'tester',
  meta: { createdAt: '2026-12-19', source: { kind: 'user' } },
};

describe('condition page form', () => {
  it('starts a blank draft with one empty effect', () => {
    const blank = conditionForm.blank!();
    expect(blank.name).toBe('');
    expect(blank.summary).toBe('');
    expect(blank.stats).toEqual({ effects: [{ name: '', text: '' }] });
  });

  it('flags a trailing period in an effect name and focuses that name from its problem link', async () => {
    const registry = read('config/types.json') as Registry;
    const context = contextFromBundle(checkBundle(), ruleset, registry, new Set());
    const initial: Draft = {
      name: 'Dazed',
      summary: 'Your focus slips and your footing wavers.',
      stats: {
        effects: [
          { name: 'Slowed Reflexes', text: 'You cannot take Reactions.' },
          { name: 'Trailing Period.', text: 'Your Speed is halved.' },
        ],
      } satisfies ConditionStats,
      rest: {},
    };

    const entry = conditionForm.toEntry(initial, META);
    const problems = draftProblems(entry, context);
    const periodProblem = problems.find((issue) => issue.message.startsWith('stats.effects[1].name:'));
    expect(periodProblem).toBeDefined();
    expect(conditionForm.controlOf?.(periodProblem!.message)).toBe('effects.1.name');

    function Harness() {
      const [draft, setDraft] = useState<Draft>(initial);
      const [author, setAuthor] = useState('tester');
      const liveProblems = draftProblems(conditionForm.toEntry(draft, META), context);
      return h(PageForm, {
        form: conditionForm,
        type: 'condition',
        draft,
        onChange: setDraft,
        author,
        onAuthorChange: setAuthor,
        problems: liveProblems,
        phone: false,
      });
    }

    // `act` runs the effects that register the card and move focus, which otherwise wait for the next frame.
    await act(() => void mount(h(Harness, {})));
    const el = root!;
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('.page-margin__problem')];
    const problemButton = buttons.find((btn) => btn.textContent?.startsWith('Effects 2 name:'));
    expect(problemButton).toBeDefined();

    await act(() => problemButton!.click());

    expect(el.querySelector('[data-card-body="effects.1"]')).not.toBeNull();
    const nameInput = el.querySelector<HTMLInputElement>('[data-control-path="effects.1.name"]');
    expect(nameInput).not.toBeNull();
    expect(document.activeElement).toBe(nameInput);
  });
});
