// @vitest-environment happy-dom
// The class page form, core (docs/site/create.md#the-class-form): the model and its feature components, option lists passing
// through, the table's derived slots, the subclass track, the table's columns, and problem links.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Issue } from '#lib/check/index.ts';
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { assignIds } from '#site/lib/create/components.ts';
import { draftProblems } from '#site/lib/create/problems.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { blankFeature, type ClassFeatureDraft } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import classForm, { blankClass, componentAt, controlOf, links } from '#site/rulesets/dnd-5e-2024/forms/class.ts';
import type { Draft, DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
const CONTENT = join(process.cwd(), 'content', RULESET);
const load = (type: string, id: string) => JSON.parse(readFileSync(join(CONTENT, type, `${id}.json`), 'utf8')) as Entry;

/** A class's listed components (features, then options), in the order its stats list them. */
const loadComponentsFor = (entry: Entry): Entry[] => {
  const s = entry.stats as ClassStats;
  return [...s.features, ...(s.optionLists ?? []).flatMap((list) => list.options)].map(({ ref }) => load(ref.split('/')[0]!, ref.split('/')[1]!));
};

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
  type: 'class',
  id: 'fenwarden',
  author: 'tester',
  meta: { createdAt: '2026-12-20', source: { kind: 'manual' } },
};

const context = () => contextFromBundle(checkBundle(), ruleset, read('config/types.json') as Registry, new Set());

/** A library class opened as the create page opens it, with its components' drafts. */
function open(id: string): Draft {
  const entry = load('class', id);
  const components = loadComponentsFor(entry);
  const draft = classForm.toDraft(entry);
  return {
    ...draft,
    components: Object.fromEntries((classForm.components ?? []).map((spec) => [spec.type, spec.toDraft(components.filter((c) => c.type === spec.type))])),
  };
}

/** The draft's saved set: its entry and components, ids assigned. */
function buildSet(draft: Draft, meta: DraftMeta = META) {
  const raw = classForm.toEntry(draft, meta);
  const components = (classForm.components ?? []).flatMap((spec) => spec.toEntries(draft.components?.[spec.type] ?? [], meta));
  return assignIds(raw, components);
}

/** The ruleset's derived values for the draft's entry, as the create page hands them to the sheet. */
const deriveFor = (draft: Draft) => ruleset.derive('class', classForm.toEntry(draft, META).stats) as Record<string, unknown>;

/** A page form over `initial` that keeps its own draft and derived values, as the create page does. */
function harness(initial: Draft, problems: Issue[] = []) {
  const state = { latest: initial };
  function Harness() {
    const [draft, setDraft] = useState(initial);
    return h(PageForm, {
      form: classForm,
      type: 'class',
      draft,
      derived: deriveFor(draft),
      onChange: (next) => {
        state.latest = next;
        setDraft(next);
      },
      author: 'tester',
      onAuthorChange: () => {},
      problems,
      phone: false,
    });
  }
  return { el: mount(h(Harness, null)), state };
}

const stats = (draft: Draft) => draft.stats as ClassStats;
const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button'));

describe('class form model', () => {
  it('starts blank, with the required properties, no features, and no links to load', () => {
    const blank = classForm.blank!();
    expect(blank.stats).toEqual(blankClass());
    expect(blank.components).toEqual({ 'class-feature': [], 'class-option': [] });
    expect(links()).toEqual([]);
    const entry = classForm.toEntry(blank, META);
    expect(Object.keys(entry.stats as object)).toEqual(['primaryAbility', 'hitDie', 'savingThrows', 'skills', 'weapons', 'armor', 'equipment', 'multiclass', 'features', 'subclassLevels', 'training']);
  });

  it('carries option lists and their class-option components through unchanged', () => {
    const warlock = load('class', 'warlock');
    const built = buildSet(open('warlock'), { ...META, id: 'warlock', author: warlock.author });
    expect((built.entry.stats as ClassStats).optionLists).toEqual((warlock.stats as ClassStats).optionLists);
    const options = loadComponentsFor(warlock).filter((c) => c.type === 'class-option');
    expect(options).toHaveLength(28);
    expect(built.components.filter((c) => c.type === 'class-option').map((c) => [c.id, c.stats])).toEqual(options.map((c) => [c.id, c.stats]));
  });

  it('lists its features as refs that follow the parent id, and the link checks name the level gaps', () => {
    const draft: Draft = {
      ...classForm.blank!(),
      name: 'Fenwarden',
      components: {
        'class-feature': [
          { ...blankFeature(1), name: 'Lantern Ward', stats: { levels: [1], text: 'You carry a warding lantern.' } },
          { ...blankFeature(3), name: 'Fenwarden Subclass', stats: { levels: [3], text: 'You choose a subclass.' } },
        ],
        'class-option': [],
      },
    };
    const built = buildSet(draft);
    expect((built.entry.stats as ClassStats).features).toEqual([
      { ref: 'class-feature/fenwarden-lantern-ward' },
      { ref: 'class-feature/fenwarden-fenwarden-subclass' },
    ]);
    const problems = draftProblems(built.entry, context(), [], built.components, []);
    expect(problems.some((p) => p.message.startsWith('stats.features: no feature or subclass level at level 2'))).toBe(true);
    expect(problems.some((p) => p.message.startsWith('stats.subclassLevels[0]'))).toBe(false);
  });

  it('keeps an emptied column cell in place, so later levels keep their values', () => {
    const draft = open('rogue');
    const columns = structuredClone(stats(draft).columns!);
    columns[0]!.values[2] = undefined as unknown as string;
    const saved = classForm.toEntry({ ...draft, stats: { ...stats(draft), columns } }, META).stats as ClassStats;
    expect(saved.columns![0]!.values).toHaveLength(20);
    expect(saved.columns![0]!.values[2]).toBe('');
    expect(saved.columns![0]!.values[3]).toBe((load('class', 'rogue').stats as ClassStats).columns![0]!.values[3]);
  });

  it('routes problems to their controls, and finds the open feature for Copy JSON', () => {
    expect(controlOf('stats.features[4]: class-feature/x at level 2 is listed after class-feature/y at level 3; features are in level order')).toBe('features.4');
    expect(controlOf('stats.subclassLevels[0]: no feature is described at level 3, the first subclass level')).toBe('subclassLevels');
    expect(controlOf('stats.columns[1].values[4]: must NOT have fewer than 1 characters')).toBe('columns.1.values.4');
    expect(controlOf('stats.columns[1].name: must NOT have fewer than 1 characters')).toBe('columns.1.name');
    expect(controlOf('stats.columns[1]: must have required property values')).toBe('columns.1.heading');
    expect(controlOf('stats.spellcasting.prepared[3]: must be >= 0')).toBe('spellcasting.prepared.3');
    expect(controlOf('stats.spellcasting.cantrips: must NOT have fewer than 20 items')).toBe('spellcasting.cantrips');
    expect(controlOf('stats.spellcasting.ability: must be equal to one of the allowed values')).toBe('spellcasting.ability');
    expect(controlOf('stats.primaryAbility: must have required property join')).toBe('primaryAbility');
    expect(controlOf('stats.skills.from: must NOT have fewer than 2 items')).toBe('skills.from');
    expect(controlOf('stats.skills.choose: must be >= 1')).toBe('skills.choose');
    expect(controlOf('stats.equipment[1].items[0].ref: must match pattern')).toBe('equipment.1.items.0.ref');
    expect(controlOf('stats.training.start: must NOT have fewer than 1 properties')).toBe('training.start');
    expect(controlOf('stats.grants.multiclass[0]: must have required property kind')).toBe('grants.multiclass');
    expect(controlOf('stats.hitDie: must be equal to one of the allowed values')).toBe('hitDie');
    expect(controlOf('stats.armor: must NOT have fewer than 1 characters')).toBe('armor');
    expect(controlOf('Rage: stats.levels: levels 3, 1 must ascend')).toBe('feature:Rage.levels');

    const fighter = load('class', 'fighter');
    const components = loadComponentsFor(fighter);
    expect(componentAt('features.2', components)?.id).toBe(components[2]!.id);
    expect(componentAt('hitDie', components)).toBeUndefined();
  });
});

describe('class sheet', () => {
  it("fills the table's Class Features column from the features, and a feature there opens its card", async () => {
    const { el } = harness(open('fighter'));
    await flush();
    const rows = Array.from(el.querySelectorAll<HTMLElement>('.data-table tbody tr'));
    expect(rows).toHaveLength(20);
    expect(rows[0]!.textContent).toContain('Fighting Style');
    expect(rows[6]!.textContent).toContain('Subclass feature');
    buttons(rows[1]!).find((b) => b.textContent?.startsWith('Action Surge'))!.click();
    await flush();
    const index = (open('fighter').components!['class-feature'] as ClassFeatureDraft[]).findIndex((f) => f.name === 'Action Surge');
    expect(el.querySelector<HTMLInputElement>(`[data-control-path="features.${index}.name"]`)?.value).toBe('Action Surge');
  });

  it('cycles the progression, which changes the derived slot column and never writes slots to the entry', async () => {
    const { el, state } = harness(open('wizard'));
    await flush();
    const slotsAt = (level: number) => el.querySelectorAll('.data-table tbody tr')[level - 1]!.querySelector('.class-sheet__derived')!.textContent;
    expect(slotsAt(5)).toBe('1st 4 · 2nd 3 · 3rd 2');
    const chip = el.querySelector<HTMLButtonElement>('[data-control-path="spellcasting.progression"]')!;
    chip.click();
    await flush();
    expect(stats(state.latest).spellcasting!.progression).toBe('half');
    expect(slotsAt(5)).toBe('1st 4 · 2nd 2');
    el.querySelector<HTMLButtonElement>('[data-control-path="spellcasting.progression"]')!.click();
    await flush();
    expect(stats(state.latest).spellcasting!.progression).toBe('pact');
    expect(slotsAt(5)).toBe('2 (level 3)');
    const saved = classForm.toEntry(state.latest, META).stats as ClassStats;
    expect(Object.keys(saved.spellcasting!)).toEqual(['ability', 'progression', 'cantrips', 'prepared']);
    expect(JSON.stringify(saved)).not.toMatch(/"(spellSlots|pactSlots|slots)"/);
  });

  it('edits a per-level count where it prints', async () => {
    const { el, state } = harness(open('cleric'));
    await flush();
    const cell = el.querySelector<HTMLElement>('[data-control-path="spellcasting.prepared.0"]')!;
    cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await flush();
    expect(stats(state.latest).spellcasting!.prepared[0]).toBe((load('class', 'cleric').stats as ClassStats).spellcasting!.prepared[0]! + 1);
  });

  it('toggles a subclass track cell, keeping subclassLevels ascending without duplicates, and marks class-feature levels', async () => {
    const { el, state } = harness(open('fighter'));
    await flush();
    const cell = (level: number) => el.querySelectorAll<HTMLButtonElement>('.page-level-track .page-level-track__cell')[level - 1]!;
    expect(cell(3).getAttribute('aria-pressed')).toBe('true');
    expect(cell(1).classList.contains('page-level-track__cell--marked')).toBe(true);
    cell(5).click();
    await flush();
    expect(stats(state.latest).subclassLevels).toEqual([3, 5, 7, 10, 15, 18]);
    cell(1).click();
    await flush();
    expect(stats(state.latest).subclassLevels).toEqual([1, 3, 5, 7, 10, 15, 18]);
    cell(7).click();
    await flush();
    expect(stats(state.latest).subclassLevels).toEqual([1, 3, 5, 10, 15, 18]);
    expect(cell(7).getAttribute('aria-pressed')).toBe('false');
  });

  it('adds a column of dashes, edits a cell, and removes the column from its heading card', async () => {
    const { el, state } = harness(open('wizard'));
    await flush();
    expect(stats(state.latest).columns).toBeUndefined();
    buttons(el).find((b) => b.textContent === '+ Column')!.click();
    await flush();
    expect(stats(state.latest).columns).toEqual([{ name: '', values: Array.from({ length: 20 }, () => '—') }]);
    const name = el.querySelector<HTMLInputElement>('[data-control-path="columns.0.name"]')!;
    name.value = 'Arcane Recovery';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    const cell = el.querySelector<HTMLInputElement>('[data-control-path="columns.0.values.1"]')!;
    cell.value = '1';
    cell.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    expect(stats(state.latest).columns![0]!.name).toBe('Arcane Recovery');
    expect(stats(state.latest).columns![0]!.values.slice(0, 3)).toEqual(['—', '1', '—']);
    buttons(el).find((b) => b.textContent === 'Remove')!.click();
    await flush();
    expect(stats(state.latest).columns).toBeUndefined();
  });

  it('adds spellcasting, then removes it from its card', async () => {
    const { el, state } = harness(open('fighter'));
    await flush();
    buttons(el).find((b) => b.textContent === '+ Spellcasting')!.click();
    await flush();
    expect(stats(state.latest).spellcasting).toMatchObject({ ability: 'int', progression: 'full' });
    expect(el.querySelectorAll('[data-control-path^="spellcasting.prepared."]')).toHaveLength(20);
    el.querySelector<HTMLButtonElement>('[data-control-path="spellcasting.card"]')!.click();
    await flush();
    buttons(el).find((b) => b.textContent === 'Remove')!.click();
    await flush();
    expect(stats(state.latest).spellcasting).toBeUndefined();
  });

  it('picks two primary abilities and cycles their join', async () => {
    const { el, state } = harness(open('barbarian'));
    await flush();
    const group = el.querySelector<HTMLElement>('[data-control-path="primaryAbility"]')!;
    buttons(group).find((b) => b.textContent === 'DEX')!.click();
    await flush();
    expect(stats(state.latest).primaryAbility).toEqual({ abilities: ['str', 'dex'], join: 'or' });
    el.querySelector<HTMLButtonElement>('[data-control-path="primaryAbility.join"]')!.click();
    await flush();
    expect(stats(state.latest).primaryAbility).toEqual({ abilities: ['str', 'dex'], join: 'and' });
  });

  it('opens a feature card from a link-check problem in the margin', async () => {
    const draft = open('fighter');
    const features = draft.components!['class-feature'] as ClassFeatureDraft[];
    const moved = features.map((f, i) => (i === 1 ? { ...f, stats: { ...f.stats, levels: [4] } } : f));
    const withMoved: Draft = { ...draft, components: { ...draft.components, 'class-feature': moved } };
    const set = buildSet(withMoved, { ...META, id: 'fighter' });
    const problems = draftProblems(set.entry, context(), [], set.components, []);
    const order = problems.find((p) => /features are in level order/.test(p.message))!;
    expect(order).toBeDefined();
    const { el } = harness(withMoved, [order as Issue]);
    await flush();
    buttons(el).find((b) => b.textContent?.includes('features are in level order'))!.click();
    await flush();
    const index = Number(controlOf(order.message)!.split('.')[1]);
    expect(el.querySelector<HTMLInputElement>(`[data-control-path="features.${index}.name"]`)?.value).toBe(moved[index]!.name);
  });
});
