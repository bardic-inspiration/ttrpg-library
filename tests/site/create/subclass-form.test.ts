// @vitest-environment happy-dom
// The subclass page form (docs/site/create.md#the-subclass-form): model, class-feature component sync, the class's
// subclass levels as problems that open the feature's card, the level track, and the feature card's levels.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Issue } from '#lib/check/index.ts';
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { ClassStats, SubclassStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { assignIds, draftFiles } from '#site/lib/create/components.ts';
import { draftProblems } from '#site/lib/create/problems.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { blankFeature, classFeatureComponent, type ClassFeatureDraft } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import subclassForm, { blankSubclass, componentAt, controlOf, links } from '#site/rulesets/dnd-5e-2024/forms/subclass.ts';
import type { Draft, DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
const CONTENT = join(process.cwd(), 'content', RULESET);
const load = (type: string, id: string) => JSON.parse(readFileSync(join(CONTENT, type, `${id}.json`), 'utf8')) as Entry;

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
  type: 'subclass',
  id: 'iron-sentinel',
  author: 'tester',
  meta: { createdAt: '2026-12-20', source: { kind: 'manual' } },
};

/** The fighter and its features, as the create page loads the class a subclass names. */
function fighterLinked(): Entry[] {
  const fighter = load('class', 'fighter');
  return [fighter, ...(fighter.stats as ClassStats).features.map(({ ref }) => load('class-feature', ref.split('/')[1]!))];
}

const feature = (name: string, levels: ClassFeatureDraft['stats']['levels'], text = `The ${name.toLowerCase()} works as described.`): ClassFeatureDraft => ({
  ...blankFeature(),
  name,
  stats: { levels, text },
});

function draftWith(features: ClassFeatureDraft[]): Draft {
  return {
    name: 'Iron Sentinel',
    summary: 'A Fighter subclass: plant yourself and hold.',
    stats: { class: { ref: 'class/fighter' }, tagline: 'Hold the Gate', text: 'Iron Sentinels hold ground no one else can.', features: [] },
    rest: {},
    components: { 'class-feature': features },
  };
}

function buildSet(draft: Draft, meta: DraftMeta = META) {
  const rawParent = subclassForm.toEntry(draft, meta);
  const rawComponents = classFeatureComponent.toEntries((draft.components?.['class-feature'] as ClassFeatureDraft[] | undefined) ?? [], meta);
  return assignIds(rawParent, rawComponents);
}

const context = () => contextFromBundle(checkBundle(), ruleset, read('config/types.json') as Registry, new Set());

const FIVE = [
  feature('Brace', [3]),
  feature('Iron Will', [7]),
  feature('Bulwark Step', [10]),
  feature('Unbroken', [15]),
  feature('Last Gate', [18]),
];

describe('subclass form model', () => {
  it('starts blank, with no class and no features', () => {
    const blank = subclassForm.blank!();
    expect(blank.stats).toEqual(blankSubclass());
    expect(blank.components?.['class-feature']).toEqual([]);
    expect(links(blank)).toEqual([]);
    expect(links(draftWith([]))).toEqual(['class/fighter']);
  });

  it('lists its features as refs that follow the parent id, and checks clean against its class', () => {
    const built = buildSet(draftWith(FIVE));
    expect((built.entry.stats as SubclassStats).features.map((f) => f.ref)).toEqual([
      'class-feature/iron-sentinel-brace',
      'class-feature/iron-sentinel-iron-will',
      'class-feature/iron-sentinel-bulwark-step',
      'class-feature/iron-sentinel-unbroken',
      'class-feature/iron-sentinel-last-gate',
    ]);
    expect(draftProblems(built.entry, context(), [], built.components, fighterLinked())).toEqual([]);
    expect(draftFiles(built.entry, built.components).map((f) => f.name)[1]).toBe('content/dnd-5e-2024/class-feature/iron-sentinel-brace.json');
  });

  it('gives a feature name repeated at a later level the -<level> id on save', () => {
    const built = buildSet(draftWith([...FIVE.slice(0, 2), feature('Brace', [10]), ...FIVE.slice(3)]));
    expect(built.components.map((c) => c.id)).toEqual([
      'iron-sentinel-brace',
      'iron-sentinel-iron-will',
      'iron-sentinel-brace-10',
      'iron-sentinel-unbroken',
      'iron-sentinel-last-gate',
    ]);
    expect((built.entry.stats as SubclassStats).features[2]).toEqual({ ref: 'class-feature/iron-sentinel-brace-10' });
  });

  it('saves a level note as { level, note } and a bare level as a number', () => {
    const built = buildSet(draftWith([feature('Brace', [3, { level: 7, note: 'two uses' }]), ...FIVE.slice(1)]));
    expect((built.components[0]!.stats as { levels: unknown[] }).levels).toEqual([3, { level: 7, note: 'two uses' }]);
  });

  it('routes parent and feature problems to their controls, and finds the open feature for Copy JSON', () => {
    expect(controlOf('stats.features[2]: class-feature/x is at level 4, not one of class/fighter\'s subclass levels (3, 7)')).toBe('features.2');
    expect(controlOf('stats.features: no feature at subclass level 18 of class/fighter')).toBe('features');
    expect(controlOf('stats.class.ref: must match pattern')).toBe('class');
    expect(controlOf('stats.tagline: must NOT have fewer than 1 characters')).toBe('tagline');
    expect(controlOf('name: must NOT have fewer than 1 characters')).toBe('name');
    expect(controlOf('Brace: stats.levels: levels 7, 3 must ascend')).toBe('feature:Brace.levels');
    expect(controlOf('Brace: stats.text: must NOT have fewer than 1 characters')).toBe('feature:Brace.text');
    expect(controlOf('Brace: name: must NOT have fewer than 1 characters')).toBe('feature:Brace.name');

    const champion = load('subclass', 'champion');
    const features = (champion.stats as SubclassStats).features.map(({ ref }) => load('class-feature', ref.split('/')[1]!));
    expect(componentAt('features.1', features)?.id).toBe(features[1]!.id);
    expect(componentAt('class', features)).toBeUndefined();
  });
});

describe('subclass levels', () => {
  it("flags a feature at a level the class doesn't give subclass features, and the problem opens its card", async () => {
    const draft = draftWith([FIVE[0]!, feature('Iron Will', [4]), ...FIVE.slice(2)]);
    const built = buildSet(draft);
    const problems = draftProblems(built.entry, context(), [], built.components, fighterLinked());
    expect(problems).toEqual([
      {
        level: 'error',
        message: "stats.features[1]: class-feature/iron-sentinel-iron-will is at level 4, not one of class/fighter's subclass levels (3, 7, 10, 15, 18)",
      },
      { level: 'error', message: 'stats.features: no feature at subclass level 7 of class/fighter' },
    ]);
    expect(controlOf(problems[0]!.message)).toBe('features.1');

    const el = mount(
      h(PageForm, {
        form: subclassForm,
        type: 'subclass',
        draft,
        onChange: () => {},
        author: 'tester',
        onAuthorChange: () => {},
        problems: problems as Issue[],
        phone: false,
      }),
    );
    await flush();
    expect(el.querySelector('[data-control-path="features.1.name"]')).toBeNull();
    const link = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.includes('from level 4'));
    link!.click();
    await flush();
    expect(el.querySelector<HTMLInputElement>('[data-control-path="features.1.name"]')?.value).toBe('Iron Will');
  });

  it("opens a feature's card from a problem reported against the feature by name", async () => {
    const draft = draftWith([FIVE[0]!, feature('Iron Will', [7], ''), ...FIVE.slice(2)]);
    const el = mount(
      h(PageForm, {
        form: subclassForm,
        type: 'subclass',
        draft,
        onChange: () => {},
        author: 'tester',
        onAuthorChange: () => {},
        problems: [{ level: 'error', message: 'Iron Will: stats.text: must NOT have fewer than 1 characters' }],
        phone: false,
      }),
    );
    await flush();
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Iron Will, text: fill this in')!.click();
    await flush();
    expect(el.querySelector<HTMLInputElement>('[data-control-path="features.1.name"]')?.value).toBe('Iron Will');
  });

  it('runs no link checks when the form reads no linked entries', () => {
    const built = buildSet(draftWith([feature('Brace', [4])]));
    const problems = draftProblems(built.entry, context(), [], built.components);
    expect(problems.some((p) => p.message.includes('subclass level'))).toBe(false);
  });
});

describe('subclass sheet', () => {
  it("offers the author's own saved classes beside the library's, and names a draft it can't take yet", async () => {
    const own = (id: string, name: string, saved: boolean) => ({ type: 'class', id, name, saved });
    const el = mount(
      h(PageForm, {
        form: subclassForm,
        type: 'subclass',
        draft: draftWith([]),
        onChange: () => {},
        library: [{ type: 'class', id: 'fighter', name: 'Fighter' }],
        mine: [own('weaver', 'Weaver', true), own('knotter', 'Knotter', false), { type: 'feat', id: 'snare', name: 'Snare', saved: true }],
        author: 'tester',
        onAuthorChange: () => {},
        problems: [],
        phone: false,
      }),
    );
    await flush();
    const groups = Array.from(el.querySelectorAll<HTMLOptGroupElement>('[data-control-path="class"] optgroup'));
    expect(groups.map((group) => [group.label, Array.from(group.querySelectorAll('option')).map((o) => [o.value, o.disabled])])).toEqual([
      ['Your library', [['class/knotter', true], ['class/weaver', false]]],
      ['Library', [['class/fighter', false]]],
    ]);
  });

  it('opens the card of a feature with no name from its problem', async () => {
    const draft = draftWith([FIVE[0]!, feature('', [7])]);
    const built = buildSet(draft);
    const problem = draftProblems(built.entry, context(), [], built.components).find((p) => p.message.startsWith('Feature 2: name'))!;
    const el = mount(h(PageForm, { form: subclassForm, type: 'subclass', draft, onChange: () => {}, author: 'tester', onAuthorChange: () => {}, problems: [problem], phone: false }));
    await flush();
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === 'Feature 2, name: fill this in')!.click();
    await flush();
    expect(el.querySelector('[data-control-path="features.1.name"]')).not.toBeNull();
  });

  it("draws the class's level track, marks a stray feature, and opens a feature's card from its cell", async () => {
    const linked = new Map(fighterLinked().map((e) => [`${e.type}/${e.id}`, e]));
    const draft = draftWith([FIVE[0]!, feature('Iron Will', [4]), ...FIVE.slice(2)]);
    const el = mount(
      h(PageForm, {
        form: subclassForm,
        type: 'subclass',
        draft,
        onChange: () => {},
        linked,
        library: [{ type: 'class', id: 'fighter', name: 'Fighter' }],
        author: 'tester',
        onAuthorChange: () => {},
        problems: [],
        phone: false,
      }),
    );
    await flush();
    const cells = Array.from(el.querySelectorAll<HTMLElement>('.page-level-track .page-level-track__cell'));
    expect(cells).toHaveLength(20);
    expect(cells.filter((c) => c.classList.contains('page-level-track__cell--subclass')).map((c) => c.textContent)).toEqual(['3', '7', '10', '15', '18']);
    const stray = cells.find((c) => c.classList.contains('page-level-track__cell--stray'));
    expect(stray?.textContent).toBe('4');
    (stray as HTMLButtonElement).click();
    await flush();
    expect(el.querySelector<HTMLInputElement>('[data-control-path="features.1.name"]')?.value).toBe('Iron Will');
    expect(el.querySelector<HTMLSelectElement>('[data-control-path="class"]')?.value).toBe('class/fighter');
  });

  it('adds a feature at the next open subclass level, and adds and notes a repeat level in its card', async () => {
    const linked = new Map(fighterLinked().map((e) => [`${e.type}/${e.id}`, e]));
    const initial = draftWith([FIVE[0]!]);
    let latest = initial;
    function Harness() {
      const [draft, setDraft] = useState(initial);
      return h(PageForm, {
        form: subclassForm,
        type: 'subclass',
        draft,
        onChange: (next) => {
          latest = next;
          setDraft(next);
        },
        linked,
        author: 'tester',
        onAuthorChange: () => {},
        problems: [],
        phone: false,
      });
    }
    const el = mount(h(Harness, null));
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === '+ Feature')!.click();
    await flush();
    const features = () => latest.components!['class-feature'] as ClassFeatureDraft[];
    expect(features()).toHaveLength(2);
    expect(features()[1]!.stats.levels).toEqual([7]);

    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === '+ Level')!.click();
    await flush();
    expect(features()[1]!.stats.levels).toEqual([7, 10]);
    const note = el.querySelector<HTMLInputElement>('[data-control-path="features.1.levels.1.note"]')!;
    note.value = 'second use';
    note.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    expect(features()[1]!.stats.levels).toEqual([7, { level: 10, note: 'second use' }]);
    // A level moves among the class's own subclass levels.
    el.querySelector<HTMLElement>('[data-control-path="features.1.levels.1"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await flush();
    expect(features()[1]!.stats.levels).toEqual([7, { level: 15, note: 'second use' }]);
    expect((latest.stats as SubclassStats).features).toHaveLength(2);
  });
});
