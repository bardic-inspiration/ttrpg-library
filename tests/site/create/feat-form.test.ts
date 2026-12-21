// @vitest-environment happy-dom
// The feat page form (docs/site/create.md#the-feat-form): blank draft, repeatable toggle and
// schema validation, prerequisite kinds (level, requires, text), and margin Rules data.
import { afterEach, describe, expect, it } from 'vitest';
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { FeatStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { draftProblems } from '#site/lib/create/problems.ts';
import featForm from '#site/rulesets/dnd-5e-2024/forms/feat.ts';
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
  type: 'feat',
  id: 'shield-expert',
  author: 'tester',
  meta: { createdAt: '2026-12-19', source: { kind: 'user' } },
};

describe('feat page form', () => {
  it('starts a blank draft with general category and empty text', () => {
    const blank = featForm.blank!();
    expect(blank.name).toBe('');
    expect(blank.summary).toBe('');
    expect(blank.stats).toEqual({ category: 'general', text: '' });
  });

  it('drops repeatable when toggled off and flags empty repeatable when toggled on until written', async () => {
    const registry = read('config/types.json') as Registry;
    const context = contextFromBundle(checkBundle(), ruleset, registry, new Set());
    const initial: Draft = {
      name: 'Shield Expert',
      summary: 'A general feat for shield mastery.',
      stats: {
        category: 'general',
        text: 'You gain a +1 bonus to AC while wielding a Shield.',
      } satisfies FeatStats,
      rest: {},
    };

    let latest: Draft = initial;
    function Harness() {
      const [draft, setDraft] = useState<Draft>(initial);
      const [author, setAuthor] = useState('tester');
      latest = draft;
      const liveProblems = draftProblems(featForm.toEntry(draft, META), context);
      return h(PageForm, {
        form: featForm,
        type: 'feat',
        draft,
        onChange: setDraft,
        author,
        onAuthorChange: setAuthor,
        problems: liveProblems,
        phone: false,
      });
    }

    const el = mount(h(Harness, {}));
    await flush();

    // Initially repeatable is off and absent from the entry.
    expect((featForm.toEntry(latest, META).stats as FeatStats).repeatable).toBeUndefined();

    // Toggle Repeatable on: entry keeps empty repeatable string and schema reports a problem.
    const toggle = el.querySelector<HTMLButtonElement>('[data-control-path="repeatable-toggle"]')!;
    expect(toggle).not.toBeNull();
    toggle.click();
    await flush();

    const onEntry = featForm.toEntry(latest, META);
    expect((onEntry.stats as FeatStats).repeatable).toBe('');
    const problemsOn = draftProblems(onEntry, context);
    const repProblem = problemsOn.find((issue) => issue.message.startsWith('stats.repeatable'));
    expect(repProblem).toBeDefined();
    expect(featForm.controlOf?.(repProblem!.message)).toBe('repeatable');

    // Toggle Repeatable off: repeatable is dropped from the entry and the problem clears.
    toggle.click();
    await flush();

    const offEntry = featForm.toEntry(latest, META);
    expect('repeatable' in (offEntry.stats as Record<string, unknown>)).toBe(false);
    expect(draftProblems(offEntry, context).find((issue) => issue.message.startsWith('stats.repeatable'))).toBeUndefined();
  });

  it('adds each prerequisite kind (level, ability requires, text) and cycles join with 2+ abilities', async () => {
    const initial: Draft = {
      name: 'Shield Expert',
      summary: 'A general feat for shield mastery.',
      stats: {
        category: 'general',
        text: 'You gain a +1 bonus to AC while wielding a Shield.',
      } satisfies FeatStats,
      rest: {},
    };

    let latest: Draft = initial;
    function Harness() {
      const [draft, setDraft] = useState<Draft>(initial);
      const [author, setAuthor] = useState('tester');
      latest = draft;
      return h(PageForm, {
        form: featForm,
        type: 'feat',
        draft,
        onChange: setDraft,
        author,
        onAuthorChange: setAuthor,
        problems: [],
        phone: false,
      });
    }

    const el = mount(h(Harness, {}));
    await flush();

    const clickGhost = (label: string) => {
      const btn = [...el.querySelectorAll<HTMLButtonElement>('.page-ghost-add')].find((b) => b.textContent?.trim() === `+ ${label}`);
      expect(btn, `GhostAdd "+ ${label}"`).toBeDefined();
      btn!.click();
    };

    // Add level prerequisite.
    clickGhost('Prerequisite');
    await flush();
    clickGhost('Level');
    await flush();
    expect((latest.stats as FeatStats).level).toBe(4);

    // Add ability prerequisite and open its card.
    clickGhost('Prerequisite');
    await flush();
    clickGhost('Ability');
    await flush();
    expect((latest.stats as FeatStats).requires).toEqual({ abilities: ['str'], min: 13 });
    expect(el.querySelector('[data-card-body="requires"]')).not.toBeNull();

    // Select a second ability (DEX) so the join cycle chip appears, then cycle "or" -> "and".
    const dexChip = [...el.querySelectorAll<HTMLButtonElement>('[data-control-path="requires.abilities"] button')].find(
      (b) => b.textContent?.trim() === 'DEX',
    );
    expect(dexChip).toBeDefined();
    dexChip!.click();
    await flush();
    expect((latest.stats as FeatStats).requires?.abilities).toEqual(['str', 'dex']);

    const joinChip = el.querySelector<HTMLButtonElement>('[data-control-path="requires.join"]');
    expect(joinChip).not.toBeNull();
    joinChip!.click();
    await flush();
    expect((latest.stats as FeatStats).requires?.join).toBe('and');

    // Add text prerequisite.
    clickGhost('Prerequisite');
    await flush();
    clickGhost('Text');
    await flush();
    expect((latest.stats as FeatStats).prerequisite).toBe('');
  });

  it('renders modifiers and grants in the margin Rules data panel', async () => {
    const initial: Draft = {
      name: 'Shield Expert',
      summary: 'A general feat.',
      stats: { category: 'general', text: 'You gain a bonus.' } satisfies FeatStats,
      rest: {},
    };

    function Harness() {
      const [draft, setDraft] = useState<Draft>(initial);
      const [author, setAuthor] = useState('tester');
      return h(PageForm, {
        form: featForm,
        type: 'feat',
        draft,
        onChange: setDraft,
        author,
        onAuthorChange: setAuthor,
        problems: [],
        phone: false,
      });
    }

    const el = mount(h(Harness, {}));
    await flush();
    expect(el.querySelector('[data-control-path="modifiers"]')).not.toBeNull();
    expect(el.querySelector('[data-control-path="grants"]')).not.toBeNull();
  });
});
