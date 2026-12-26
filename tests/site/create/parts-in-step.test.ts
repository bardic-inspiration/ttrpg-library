// @vitest-environment happy-dom
// Parts that name each other stay right as they're added, renamed, and changed (docs/site/create.md).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { plural } from '#lib/wording/grammar.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { ClassStats, CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { blankRow, changeKind, GRANT_TABLE, MODIFIER_TABLE } from '#site/components/create/page/rules-fields.ts';
import { costText } from '#site/components/create/page/OptionCostField.tsx';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { problemText } from '#site/components/create/problem-text.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { assignIds } from '#site/lib/create/components.ts';
import { draftProblems } from '#site/lib/create/problems.ts';
import { partsOf, takePart } from '#site/lib/create/tools.ts';
import { rulesetModule, type Entry } from '#site/lib/data/library.ts';
import { blankFeature, type ClassFeatureDraft } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import { blankOption, type ClassOptionDraft } from '#site/rulesets/dnd-5e-2024/forms/class-option.ts';
import classForm, { blankClass } from '#site/rulesets/dnd-5e-2024/forms/class.ts';
import { pluralOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import type { Draft, DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
const load = (type: string, id: string) => JSON.parse(readFileSync(join(process.cwd(), 'content', RULESET, type, `${id}.json`), 'utf8')) as Entry;
const META: DraftMeta = { ruleset: RULESET, type: 'class', id: 'weaver', author: 'tester', meta: { createdAt: '2026-12-20', source: { kind: 'manual' } } };

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (!root) return;
  render(null, root);
  root.remove();
  root = undefined;
});

function harness(initial: Draft) {
  const state = { latest: initial };
  function Harness() {
    const [draft, setDraft] = useState(initial);
    return h(PageForm, {
      form: classForm,
      type: 'class',
      draft,
      data: {},
      id: 'weaver',
      derived: ruleset.derive('class', classForm.toEntry(draft, META).stats) as Record<string, unknown>,
      onChange: (next) => {
        state.latest = next;
        setDraft(next);
      },
      author: 'tester',
      onAuthorChange: () => {},
      problems: [],
      phone: false,
    });
  }
  root = document.createElement('div');
  document.body.appendChild(root);
  render(h(Harness, null), root);
  return { el: root, state };
}

const build = (draft: Draft) => {
  const meta = { ...META };
  return assignIds(classForm.toEntry(draft, meta), (classForm.components ?? []).flatMap((spec) => spec.toEntries(draft.components?.[spec.type] ?? [], meta)));
};
const type = async (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await flush();
};
const input = (el: HTMLElement, path: string) => el.querySelector<HTMLInputElement>(`[data-control-path="${path}"]`)!;
const features = (draft: Draft) => draft.components!['class-feature'] as ClassFeatureDraft[];
const options = (draft: Draft) => draft.components!['class-option'] as ClassOptionDraft[];

function weaver(): Draft {
  const blank = classForm.blank!();
  return {
    ...blank,
    name: 'Weaver',
    stats: {
      ...blankClass(),
      columns: [{ name: 'Knot', values: Array(20).fill('2') }],
      optionLists: [
        { name: 'Knot', text: 'x', options: [] as { ref: string }[] },
        { name: 'Knot Charms', text: 'y', options: [] },
      ].map((list, i) => ({ ...list, options: [{ ref: `class-option/o${i}` }] })),
      grants: { start: [{ kind: 'options', list: 'Knot', column: 'Knot' }] },
    } as ClassStats,
    components: {
      'class-feature': [{ ...blankFeature(2), name: 'Rites', stats: { levels: [2], text: 'x', grants: [{ kind: 'choice', options: [{ name: 'a', grants: [{ kind: 'options', list: 'Knot Charms', byLevel: { '1': 1 } }] }] }] } } as ClassFeatureDraft],
      'class-option': [
        { ...blankOption(), name: 'Bind', stats: { text: 'x', cost: '2 Knots' } },
        { ...blankOption(), name: 'Glow', stats: { text: 'x' } },
      ],
    },
  };
}

describe('linking a new part', () => {
  it('gives a new part an id a link can name, and keeps the link through a rename', () => {
    const first = { ...blankOption(), name: 'Bind' };
    const second = { ...blankOption(), name: 'Glow' };
    expect(first.id).toBeTruthy();
    expect(second.id).not.toBe(first.id);
    const linked = { ...second, stats: { text: `After {ref:class-option/${first.id}}.` } };
    const draft = { ...weaver(), components: { 'class-feature': [], 'class-option': [first, linked] } };
    for (const name of ['Bind', 'Tangle']) {
      const built = build({ ...draft, components: { ...draft.components, 'class-option': [{ ...first, name }, linked] } });
      const id = `weaver-${name.toLowerCase()}`;
      expect(built.components.map((c) => c.id)).toContain(id);
      expect((built.components[1]!.stats as { text: string }).text).toBe(`After {ref:class-option/${id}}.`);
    }
  });

  it('reports a link to a part that was removed, which no later part takes over', () => {
    const removed = blankOption();
    const linked = { ...blankOption(), name: 'Glow', stats: { text: `After {ref:class-option/${removed.id}}.` } };
    const later = { ...blankOption(), name: 'Bind' };
    const built = build({ ...weaver(), components: { 'class-feature': [], 'class-option': [linked, later] } });
    expect((built.components[0]!.stats as { text: string }).text).toBe(`After {ref:class-option/${removed.id}}.`);
    const context = contextFromBundle(checkBundle(), rulesetModule(RULESET), registryJson as unknown as Registry, new Set());
    const found = draftProblems(built.entry, context, [], built.components, [], { full: true }).filter((issue) => /links removed part/.test(issue.message));
    expect(found.map((issue) => [issue.level, issue.message])).toEqual([['error', 'Glow: stats.text: links removed part']]);
    expect(problemText(found[0]!.message)).not.toContain('links removed part');
    expect(removed.id).not.toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe('renaming a list', () => {
  const grants = (draft: Draft) => (draft.stats as ClassStats).grants!.start!;
  const nested = (draft: Draft) => (features(draft)[0]!.stats.grants![0] as unknown as { options: { grants: { list: string }[] }[] }).options[0]!.grants[0]!.list;

  it('renames an option list in every grant that names it, letter by letter past another list’s name', async () => {
    const { el, state } = harness(weaver());
    await flush();
    const name = input(el, 'optionLists.1.name');
    for (const value of ['Knot Charm', 'Knot', 'Kno', 'Threads']) await type(name, value);
    expect(nested(state.latest)).toBe('Threads');
    expect(grants(state.latest)[0]).toMatchObject({ list: 'Knot', column: 'Knot' });
    await type(input(el, 'optionLists.0.name'), 'Loops');
    expect(grants(state.latest)[0]).toMatchObject({ list: 'Loops', column: 'Knot' });
  });

  it('renames a table column in every grant and option cost that names it', async () => {
    const { el, state } = harness(weaver());
    await flush();
    el.querySelector<HTMLButtonElement>('[data-card-path="columns.0.heading"] > .page-line__trigger')!.click();
    await flush();
    const name = input(el, 'columns.0.name');
    for (const value of ['', 'Thread']) await type(name, value);
    expect(grants(state.latest)[0]).toMatchObject({ list: 'Knot', column: 'Thread' });
    expect(options(state.latest)[0]!.stats.cost).toBe('2 Threads');
  });
});

describe('changing a grant’s kind', () => {
  it('keeps only fields that mean the same in both', () => {
    const skills = { ...blankRow(GRANT_TABLE, 'skills'), count: 2 };
    expect(changeKind(GRANT_TABLE, skills, 'spells')).toEqual({ kind: 'spells', cantrips: 1 });
    expect(changeKind(GRANT_TABLE, skills, 'expertise')).toEqual({ kind: 'expertise', count: 2 });
    const attack = { ...blankRow(MODIFIER_TABLE, 'attack-ability'), abilities: ['cha'] };
    expect(changeKind(MODIFIER_TABLE, attack, 'ac-formula')).toEqual({ kind: 'ac-formula', base: 10 });
  });
});

describe('level order', () => {
  const names = (draft: Draft) => features(draft).map((f) => f.name);
  const at = (name: string, level: number): ClassFeatureDraft => ({ ...blankFeature(level), name, stats: { levels: [level], text: 'x' } });
  const start = (...list: ClassFeatureDraft[]): Draft => ({ ...classForm.blank!(), name: 'Weaver', components: { 'class-feature': list, 'class-option': [] } });
  const openCard = async (el: HTMLElement, path: string) => {
    el.querySelector<HTMLButtonElement>(`[data-card-path="${path}"] > .page-line__trigger`)!.click();
    await flush();
  };
  const setLevel = async (el: HTMLElement, path: string, value: string) => {
    const spin = input(el, path);
    spin.focus();
    spin.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }));
    await flush();
    input(el, path).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await flush();
  };

  it('moves a feature whose level changes to its place, with its card still open on it', async () => {
    const { el, state } = harness(start(at('One', 1), at('Two', 2), at('Three', 5), at('Four', 9)));
    await flush();
    await openCard(el, 'features.1');
    await setLevel(el, 'features.1.levels.0', '7');
    // Focus follows once the moved card has been drawn.
    await expect.poll(() => document.activeElement?.getAttribute('data-control-path')).toBe('features.2.levels.0');
    expect(names(state.latest)).toEqual(['One', 'Three', 'Two', 'Four']);
    expect(input(el, 'features.2.name').value).toBe('Two');
  });

  it('leaves features at one level in the author’s order', async () => {
    const { el, state } = harness(start(at('One', 3), at('Two', 3)));
    await flush();
    await openCard(el, 'features.0');
    await setLevel(el, 'features.0.levels.0', '3');
    expect(names(state.latest)).toEqual(['One', 'Two']);
  });

  it('adds a new feature at its place, with its card open', async () => {
    // Every level up to 20 but 2 is taken by the last feature's repeats, so the new one is level 2's.
    const late = { ...at('Late', 3), stats: { levels: [3, ...Array.from({ length: 17 }, (_, i) => i + 4)], text: 'x' } };
    const { el, state } = harness(start(at('One', 1), late));
    await flush();
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent === '+ Feature')!.click();
    await flush();
    expect(features(state.latest).map((f) => f.stats.levels[0])).toEqual([1, 2, 3]);
    expect(el.querySelector('[data-card-body="features.1"]')).toBeTruthy();
  });
});

describe('plurals', () => {
  it('adds “es” after s, x, z, ch, and sh', () => {
    expect(['Pouch', 'Glass', 'Box', 'Waltz', 'Dish', 'Stomach Knife', 'day'].map((n) => plural(n))).toEqual(['Pouches', 'Glasses', 'Boxes', 'Waltzes', 'Dishes', 'Stomach Knifes', 'days']);
  });
});

describe('counted nouns', () => {
  it('leaves equipment named in the plural as it is, and reads an “es” plural back to its singular', () => {
    expect([pluralOf('Caltrops'), pluralOf("Thieves' Tools")]).toEqual(['Caltrops', "Thieves' Tools"]);
    expect([costText(1, 'Pouches'), costText(2, 'Pouches'), costText(1, 'Uses')]).toEqual(['1 Pouch', '2 Pouches', '1 Use']);
  });
});

describe('taking a part', () => {
  const troll = load('creature', 'troll');
  const taken = (name: string) => {
    const part = partsOf(troll).find((p) => p.name === 'Regeneration')!;
    return (takePart({ ...forms.creature!.blank!(), name }, 'creature', part).stats as CreatureStats).traits![0] as { text: string };
  };

  it('calls the creature by the draft’s short name, or “the creature” while it has none', () => {
    const original = (partsOf(troll).find((p) => p.name === 'Regeneration')!.value as { text: string }).text;
    expect(original).toMatch(/\btroll\b/);
    expect(taken('Marsh Ogre').text).toBe(original.replace(/\btroll\b/g, 'ogre'));
    expect(taken('').text).toBe(original.replace(/\btroll\b/g, 'creature'));
  });
});
