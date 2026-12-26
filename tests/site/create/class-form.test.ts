// @vitest-environment happy-dom
// The class page form (docs/site/create.md#the-class-form): the model and its feature and option components, the table's derived
// slots, the subclass track, the table's columns, the option lists, the spell list and a copy's spells, and problem links.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Issue } from '#lib/check/index.ts';
import type { Registry } from '#lib/registry.ts';
import { deriveClassLinked } from '#rulesets/dnd-5e-2024/classes.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import { linkedLibrary } from '#rulesets/module.ts';
import type { ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { assignIds } from '#site/lib/create/components.ts';
import { draftProblems } from '#site/lib/create/problems.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { blankFeature, type ClassFeatureDraft } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import { blankOption, type ClassOptionDraft } from '#site/rulesets/dnd-5e-2024/forms/class-option.ts';
import classForm, { blankClass, componentAt, controlOf, copy, links, runEnd, setFirstCantrips, setRun, SPELL_ROWS } from '#site/rulesets/dnd-5e-2024/forms/class.ts';
import { spellListTabsData, spellRowRecords } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import type { Draft, DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, read, RULESET, offeredBy, pickOption } from './helpers.ts';

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
const CONTENT = join(process.cwd(), 'content', RULESET);
const load = (type: string, id: string) => JSON.parse(readFileSync(join(CONTENT, type, `${id}.json`), 'utf8')) as Entry;
const loadAll = (type: string) => readdirSync(join(CONTENT, type)).filter((f) => f.endsWith('.json')).map((f) => load(type, f.replace(/\.json$/, '')));

/** Every library spell as `data/<ruleset>/spell-rows.json` holds it, built with the same helper. */
const spellRows = spellRowRecords(loadAll('spell'), RULESET);
const DATA = { [SPELL_ROWS]: spellRows };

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
function harness(initial: Draft, problems: Issue[] = [], id = 'fenwarden') {
  const state = { latest: initial };
  function Harness() {
    const [draft, setDraft] = useState(initial);
    return h(PageForm, {
      form: classForm,
      type: 'class',
      draft,
      data: DATA,
      id,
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
/** A spell level tab's printed label and its count. */
const count = (tab: HTMLElement) => Number(tab.querySelector('.count')!.textContent);
const label = (tab: HTMLElement) => tab.textContent!.replace(/^(Cantrip|Level) /, '').slice(0, -String(count(tab)).length);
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

  it('opens option lists with their class-option components, and saves them back unchanged', () => {
    const warlock = load('class', 'warlock');
    const draft = open('warlock');
    const options = draft.components!['class-option'] as ClassOptionDraft[];
    expect(options).toHaveLength(28);
    expect(Object.keys(options[0]!)).toEqual(['id', 'name', 'stats', 'rest']);
    const built = buildSet(draft, { ...META, id: 'warlock', author: warlock.author });
    expect((built.entry.stats as ClassStats).optionLists).toEqual((warlock.stats as ClassStats).optionLists);
    const originals = loadComponentsFor(warlock).filter((c) => c.type === 'class-option');
    expect(built.components.filter((c) => c.type === 'class-option').map((c) => [c.id, c.stats])).toEqual(originals.map((c) => [c.id, c.stats]));
  });

  it("lists each option list's options as refs that follow the parent id, and keeps a turned-on Repeatable while empty", () => {
    const draft: Draft = {
      ...classForm.blank!(),
      name: 'Fenwarden',
      stats: { ...blankClass(), optionLists: [{ name: 'Fen Rites', text: 'You learn two Fen Rites.', options: [{ ref: 'class-option/x' }, { ref: 'class-option/y' }] }, { name: 'Lantern Charms', text: 'Pick one.', options: [{ ref: 'class-option/z' }] }] },
      components: {
        'class-feature': [],
        'class-option': [
          { ...blankOption(), name: 'Willow Bind', stats: { prerequisite: 'Level 5+ Fenwarden', text: 'Vines hold a foe.' } },
          { ...blankOption(), name: 'Mire Step', stats: { cost: '1 Lantern', text: 'You glide over mud.', repeatable: '' } },
          { ...blankOption(), name: 'Glow', stats: { text: 'Your lantern brightens.' } },
        ],
      },
    };
    const built = buildSet(draft);
    expect((built.entry.stats as ClassStats).optionLists).toEqual([
      { name: 'Fen Rites', text: 'You learn two Fen Rites.', options: [{ ref: 'class-option/fenwarden-willow-bind' }, { ref: 'class-option/fenwarden-mire-step' }] },
      { name: 'Lantern Charms', text: 'Pick one.', options: [{ ref: 'class-option/fenwarden-glow' }] },
    ]);
    const options = built.components.filter((c) => c.type === 'class-option');
    expect(options.map((c) => c.id)).toEqual(['fenwarden-willow-bind', 'fenwarden-mire-step', 'fenwarden-glow']);
    expect(options[1]!.stats).toEqual({ cost: '1 Lantern', text: 'You glide over mud.', repeatable: '' });
    const problems = draftProblems(built.entry, context(), [], built.components, []);
    expect(problems.some((p) => p.message.startsWith('Mire Step: stats.repeatable'))).toBe(true);
    expect(controlOf(problems.find((p) => p.message.startsWith('Mire Step: stats.repeatable'))!.message)).toBe('option:Mire Step.repeatable');
  });

  it("writes each spell's row as the class page's spell list prints it", () => {
    const wizard = load('class', 'wizard');
    const spells = loadAll('spell');
    const linked = deriveClassLinked('wizard', wizard.stats as ClassStats, linkedLibrary([...spells, wizard]));
    const tabs = spellListTabsData(linked, { names: new Map(spells.map((e) => [`spell/${e.id}`, e.name])), ruleset: RULESET });
    const byId = new Map(spellRows.map((row) => [row.id, row]));
    expect(spellRows).toHaveLength(spells.length);
    for (const [i, { spells: listed }] of linked.spellList.entries()) {
      expect(tabs[i]!.spells).toEqual(listed.map((spell) => {
        const { id: _id, level: _level, classes: _classes, official: _official, ...row } = byId.get(spell.ref.slice('spell/'.length))!;
        return row;
      }));
    }
  });

  it('starts a copy of a caster with every spell that names the original, so it lists the same spells by level as its page', () => {
    for (const id of ['wizard', 'paladin', 'warlock']) {
      const original = load('class', id);
      const copied = copy(open(id), original, DATA);
      const library = linkedLibrary([...loadAll('spell'), original]);
      const byLevel = (list: ReturnType<typeof deriveClassLinked>['spellList']) => list.map(({ level, spells }) => [level, spells.map((s) => s.ref)]);
      const page = deriveClassLinked(id, original.stats as ClassStats, library).spellList;
      const copiedPage = deriveClassLinked(`${id}-copy`, stats(copied), library).spellList;
      expect(page.length).toBeGreaterThan(0);
      expect(byLevel(copiedPage)).toEqual(byLevel(page));
    }
    expect(copy(open('fighter'), load('class', 'fighter'), DATA).stats).toEqual(open('fighter').stats);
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
    expect(controlOf('stats.training.start: must NOT have fewer than 1 properties')).toBe('armor');
    expect(controlOf('stats.training.start.weapons[0].group: must be equal to one of the allowed values')).toBe('weapons');
    expect(controlOf('stats.training.multiclass: must NOT have fewer than 1 properties')).toBe('training.multiclass');
    expect(controlOf('stats.grants.multiclass[0]: must have required property kind')).toBe('grants.multiclass');
    expect(controlOf('stats.hitDie: must be equal to one of the allowed values')).toBe('hitDie');
    expect(controlOf('stats.armor: must NOT have fewer than 1 characters')).toBe('armor');
    expect(controlOf('Rage: stats.levels: levels 3, 1 must ascend')).toBe('feature:Rage.levels');
    expect(controlOf('stats.optionLists[1].name: must NOT have fewer than 1 characters')).toBe('optionLists.1.name');
    expect(controlOf('stats.optionLists[0].text: must NOT have fewer than 1 characters')).toBe('optionLists.0.text');
    expect(controlOf('stats.optionLists[0].options: must NOT have fewer than 1 items')).toBe('optionLists.0.options');
    expect(controlOf('stats.optionLists[0].options[2]: listed twice')).toBe('optionLists.0.options.2');
    expect(controlOf('stats.spells[3]: must match pattern')).toBe('spells');
    expect(controlOf('Agonizing Blast: stats.prerequisite: must NOT have fewer than 1 characters')).toBe('option:Agonizing Blast.prerequisite');
    expect(controlOf('Agonizing Blast: stats.text: must NOT have fewer than 1 characters')).toBe('feature:Agonizing Blast.text');

    const fighter = load('class', 'fighter');
    const components = loadComponentsFor(fighter);
    expect(componentAt('features.2', components)?.id).toBe(components[2]!.id);
    expect(componentAt('hitDie', components)).toBeUndefined();

    const sorcerer = load('class', 'sorcerer');
    const sorcererComponents = loadComponentsFor(sorcerer);
    const metamagic = sorcererComponents.filter((c) => c.type === 'class-option');
    expect(componentAt('optionLists.0.options.3', sorcererComponents, sorcerer)?.id).toBe(metamagic[3]!.id);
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

  it('changes the progression, which changes the derived slot column and never writes slots to the entry', async () => {
    const { el, state } = harness(open('wizard'));
    await flush();
    const slotsAt = (level: number) => el.querySelectorAll('.data-table tbody tr')[level - 1]!.querySelector('.class-sheet__derived')!.textContent;
    expect(slotsAt(5)).toBe('1st 4 · 2nd 3 · 3rd 2');
    const progress = async (value: string) => {
      const pick = el.querySelector<HTMLSelectElement>('[data-control-path="spellcasting.progression"]')!;
      pick.value = value;
      pick.dispatchEvent(new Event('change', { bubbles: true }));
      await flush();
    };
    await progress('half');
    expect(stats(state.latest).spellcasting!.progression).toBe('half');
    expect(slotsAt(5)).toBe('1st 4 · 2nd 2');
    await progress('pact');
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

  it('sets a value for the levels it lasts: from its own to the next that differs', () => {
    const cantrips = [2, 2, 2, 3, 3, 4];
    expect(setRun(cantrips, 1, runEnd(cantrips, 1), 5)).toEqual([2, 5, 5, 3, 3, 4]);
    expect(setRun(cantrips, 5, runEnd(cantrips, 5), 5)).toEqual([2, 2, 2, 3, 3, 5]);
  });

  it('adds a column of dashes, edits a cell for the levels after it, and removes the column from its heading card', async () => {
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
    const type = async (level: number, ...typed: string[]) => {
      for (const value of typed) {
        const cell = el.querySelector<HTMLInputElement>(`[data-control-path="columns.0.values.${level - 1}"]`)!;
        cell.value = value;
        cell.dispatchEvent(new Event('input', { bubbles: true }));
        await flush();
      }
    };
    await type(2, '1');
    expect(stats(state.latest).columns![0]!.name).toBe('Arcane Recovery');
    expect(stats(state.latest).columns![0]!.values.slice(0, 3)).toEqual(['—', '1', '1']);
    await type(4, '2');
    // A value typed through another run's value stops where its own run did.
    await type(2, '2', '2d6');
    expect(stats(state.latest).columns![0]!.values.slice(0, 5)).toEqual(['—', '2d6', '2d6', '2', '2']);
    buttons(el).find((b) => b.textContent === 'Remove')!.click();
    await flush();
    expect(stats(state.latest).columns).toBeUndefined();
  });

  it('adds spellcasting, then removes it', async () => {
    const { el, state } = harness(open('fighter'));
    await flush();
    buttons(el).find((b) => b.textContent === '+ Spellcasting')!.click();
    await flush();
    expect(stats(state.latest).spellcasting).toMatchObject({ ability: 'int', progression: 'full' });
    expect(el.querySelectorAll('[data-control-path^="spellcasting.prepared."]')).toHaveLength(20);
    el.querySelector<HTMLButtonElement>('[aria-label="Remove spellcasting"]')!.click();
    await flush();
    expect(stats(state.latest).spellcasting).toBeUndefined();
  });

  it('picks two primary abilities, which print joined by a choice of "or" and "and"', async () => {
    const { el, state } = harness(open('barbarian'));
    await flush();
    const group = el.querySelector<HTMLElement>('[data-control-path="primaryAbility"]')!;
    buttons(group).find((b) => b.textContent === 'DEX')!.click();
    await flush();
    expect(stats(state.latest).primaryAbility).toEqual({ abilities: ['str', 'dex'], join: 'or' });
    const join = el.querySelector<HTMLSelectElement>('[data-control-path="primaryAbility.join"]')!;
    expect(join.parentElement!.textContent).toMatch(/^Strength .* Dexterity$/);
    join.value = 'and';
    join.dispatchEvent(new Event('change', { bubbles: true }));
    await flush();
    expect(stats(state.latest).primaryAbility).toEqual({ abilities: ['str', 'dex'], join: 'and' });
  });

  /** Opens the card at `path` and presses its chips by name. */
  const pressIn = async (el: HTMLElement, path: string, ...names: string[]) => {
    if (!el.querySelector(`[data-card-body="${path}"]`)) el.querySelector<HTMLButtonElement>(`[data-card-path="${path}"] > .page-line__trigger`)!.click();
    await flush();
    for (const name of names) {
      buttons(el.querySelector<HTMLElement>(`[data-card-body="${path}"]`)!).find((b) => b.textContent === name)!.click();
      await flush();
    }
  };

  it('builds any mix of armor and weapons, as printed words and as data, and keeps words of the author’s own', async () => {
    const { el, state } = harness({ ...classForm.blank!(), name: 'Weaver' });
    await flush();
    expect(stats(state.latest).armor).toBe('None');
    await pressIn(el, 'armor', 'Shields', 'Medium armor');
    expect(stats(state.latest)).toMatchObject({ armor: 'Medium armor and Shields', training: { start: { armor: ['medium-armor', 'shields'] } } });
    await pressIn(el, 'weapons', 'Martial weapons');
    expect(stats(state.latest)).toMatchObject({ weapons: 'Martial weapons', training: { start: { weapons: [{ group: 'martial-weapons' }], armor: ['medium-armor', 'shields'] } } });

    const own = harness({ ...classForm.blank!(), stats: { ...blankClass(), armor: 'Light armor made of silk' } });
    await flush();
    await pressIn(own.el, 'armor', 'Light armor');
    expect(stats(own.state.latest)).toMatchObject({ armor: 'Light armor made of silk', training: { start: { armor: ['light-armor'] } } });
  });

  it('leaves the starting class’s training to the sheet, and takes each multiclass weapon group once', async () => {
    const { el, state } = harness({ ...classForm.blank!(), name: 'Weaver' });
    await flush();
    expect(el.querySelector('[data-control-path="training.start"]')).toBeNull();
    await pressIn(el, 'training.multiclass', 'Shields', 'Martial weapons', 'Simple weapons');
    const card = el.querySelector('[data-card-body="training.multiclass"]')!;
    expect(buttons(card as HTMLElement).filter((b) => b.textContent === 'Simple weapons')).toHaveLength(1);
    expect(buttons(card as HTMLElement).map((b) => b.textContent)).not.toContain('+ Weapon group');
    expect(stats(state.latest).training).toEqual({ start: {}, multiclass: { armor: ['shields'], weapons: [{ group: 'simple-weapons' }, { group: 'martial-weapons' }] } });
  });

  it('chooses tools by kind, and Remove all empties the skills to choose from', async () => {
    const { el, state } = harness({ ...classForm.blank!(), name: 'Weaver' });
    await flush();
    await pressIn(el, 'tools', 'Musical Instrument', "Artisan's Tools");
    expect(stats(state.latest).tools).toBe('Choose one type of {ref:equipment/artisans-tools} or {ref:equipment/musical-instrument}');
    await pressIn(el, 'tools', "Artisan's Tools", 'Musical Instrument');
    expect(stats(state.latest)).not.toHaveProperty('tools');
    await pressIn(el, 'skills.from', 'Stealth', 'Arcana');
    expect(stats(state.latest).skills).toEqual({ choose: 2, from: ['arcana', 'stealth'] });
    buttons(el).find((b) => b.textContent === 'Remove all')!.click();
    await flush();
    expect(stats(state.latest).skills).toEqual({ choose: 2 });
  });

  it('shows every subclass level in the table, and adds the class’s subclass feature at its place', async () => {
    const start = classForm.blank!();
    const at = (level: number): ClassFeatureDraft => ({ name: `Gift ${level}`, stats: { levels: [level], text: 'x' }, rest: {} });
    const { el, state } = harness({ ...start, name: 'Weaver', stats: { ...blankClass(), subclassLevels: [3, 4, 7] }, components: { ...start.components, 'class-feature': [at(1), at(5)] } });
    await flush();
    const marked = () => Array.from(el.querySelectorAll('.data-table tbody tr')).flatMap((row, i) => (row.textContent!.includes('Subclass feature') ? [i + 1] : []));
    expect(marked()).toEqual([3, 4, 7]);
    buttons(el).find((b) => b.textContent === '+ Weaver Subclass feature')!.click();
    await flush();
    expect((state.latest.components!['class-feature'] as ClassFeatureDraft[]).map((f) => f.name)).toEqual(['Gift 1', 'Weaver Subclass', 'Gift 5']);
    expect(marked()).toEqual([4, 7]);
    expect(buttons(el).some((b) => b.textContent === '+ Weaver Subclass feature')).toBe(false);
  });

  it('heads a feature gained again with each of its levels', async () => {
    const start = classForm.blank!();
    const { el } = harness({ ...start, components: { ...start.components, 'class-feature': [{ name: 'Weft', stats: { levels: [3, { level: 4, note: 'twice' }, 5], text: 'x' }, rest: {} }] } });
    await flush();
    expect(el.querySelector('.page-feature__heading')!.textContent).toBe('Levels 3, 4, 5: Weft');
  });

  it('costs an option a number of what the class’s columns count', async () => {
    const { el, state } = harness(open('monk'), [], 'monk');
    await flush();
    buttons(el).find((b) => b.textContent === '+ Option list')!.click();
    await flush();
    const cost = () => (state.latest.components!['class-option'] as ClassOptionDraft[])[0]!.stats.cost;
    expect(cost()).toBeUndefined();
    buttons(el).find((b) => b.textContent === '+ Cost')!.click();
    await flush();
    expect(cost()).toBe('1 Martial Art');
    const words = el.querySelector<HTMLInputElement>('[data-control-path="optionLists.0.options.0.cost.unit"]')!;
    words.click();
    await flush();
    expect(Array.from(document.querySelectorAll('.combobox__list .option-list__item')).map((o) => o.textContent)).toContain('Focus Point');
    words.value = 'Focus Point';
    words.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    el.querySelector<HTMLElement>('[data-control-path="optionLists.0.options.0.cost"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await flush();
    expect(cost()).toBe('2 Focus Points');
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
    buttons(el).find((b) => b.textContent?.includes(': move '))!.click();
    await flush();
    const index = Number(controlOf(order.message)!.split('.')[1]);
    expect(el.querySelector<HTMLInputElement>(`[data-control-path="features.${index}.name"]`)?.value).toBe(moved[index]!.name);
  });
  it('adds an option to a list in its card, and its ref and component follow', async () => {
    const { el, state } = harness(open('sorcerer'), [], 'sorcerer');
    await flush();
    const before = (open('sorcerer').components!['class-option'] as ClassOptionDraft[]).length;
    buttons(el).find((b) => b.textContent === '+ Option')!.click();
    await flush();
    const name = el.querySelector<HTMLInputElement>(`[data-control-path="optionLists.0.options.${before}.name"]`)!;
    name.value = 'Lingering Spell';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await flush();
    expect(stats(state.latest).optionLists![0]!.options).toHaveLength(before + 1);
    const saved = buildSet(state.latest, { ...META, id: 'sorcerer' }).entry.stats as ClassStats;
    expect(saved.optionLists![0]!.options.at(-1)).toEqual({ ref: 'class-option/sorcerer-lingering-spell' });
    expect((state.latest.components!['class-option'] as ClassOptionDraft[]).at(-1)!.name).toBe('Lingering Spell');
  });

  it('adds an option list with one option, and removes it', async () => {
    const { el, state } = harness(open('fighter'));
    await flush();
    buttons(el).find((b) => b.textContent === '+ Option list')!.click();
    await flush();
    expect((buildSet(state.latest, { ...META, id: 'fighter' }).entry.stats as ClassStats).optionLists).toEqual([{ name: '', text: '', options: [{ ref: 'class-option/fighter-untitled' }] }]);
    expect(state.latest.components!['class-option']).toHaveLength(1);
    expect(el.querySelector('[data-control-path="optionLists.0.options.0.name"]')).not.toBeNull();
    el.querySelector<HTMLButtonElement>('[aria-label="Remove option list"]')!.click();
    await flush();
    expect(stats(state.latest).optionLists).toBeUndefined();
    expect(state.latest.components!['class-option']).toEqual([]);
  });

  it("shows the spell list as level tabs; a tab's add list holds only that level's spells not listed, and an added spell can be removed", async () => {
    const draft = { ...open('wizard'), name: 'Fenwarden' };
    const { el, state } = harness(draft);
    await flush();
    const section = el.querySelector<HTMLElement>('[data-control-path="spells"]')!;
    const tabs = Array.from(section.querySelectorAll<HTMLButtonElement>('[role="group"] button'));
    expect(tabs.map(label)).toEqual(['C', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(tabs.map(count)).toEqual(Array.from({ length: 10 }, () => 0));
    tabs[3]!.click();
    await flush();
    const pick = () => section.querySelector<HTMLInputElement>('[data-control-path="spells.add"] input')!;
    const level3 = spellRows.filter((r) => r.level === 3).map((r) => r.name);
    expect((await offeredBy(pick())).options.sort()).toEqual([...level3].sort());
    await pickOption(pick(), 'Fireball');
    expect(stats(state.latest).spells).toEqual([{ ref: 'spell/fireball' }]);
    expect((await offeredBy(pick())).options).not.toContain('Fireball');
    const rows = Array.from(section.querySelectorAll('tbody tr'));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain('Fireball');
    expect(rows[0]!.textContent).toContain('Added');
    buttons(section).find((b) => b.getAttribute('aria-label') === 'Remove Fireball from the list')!.click();
    await flush();
    expect(stats(state.latest).spells).toBeUndefined();
  });

  it("lists a copy's spells by level, as the original's page does, each marked added", async () => {
    const original = load('class', 'ranger');
    const copied = copy(open('ranger'), original, DATA);
    const { el } = harness(copied, [], 'ranger-copy');
    await flush();
    const section = el.querySelector<HTMLElement>('[data-control-path="spells"]')!;
    const page = deriveClassLinked('ranger', original.stats as ClassStats, linkedLibrary([...loadAll('spell'), original])).spellList;
    const tabs = Array.from(section.querySelectorAll<HTMLButtonElement>('[role="group"] button'));
    expect(tabs.map(label)).toEqual(['1', '2', '3', '4', '5']);
    expect(tabs.map(count)).toEqual(page.map((l) => l.spells.length));
    const rows = Array.from(section.querySelectorAll('tbody tr'));
    expect(rows).toHaveLength(page[0]!.spells.length);
    expect(rows.every((row) => row.textContent?.includes('Added'))).toBe(true);
  });
});

describe('level 1 cantrips', () => {
  it('raise the later levels that had fewer, so the count never falls', () => {
    const cantrips = [2, 2, 3, 3, 5];
    expect(setFirstCantrips(cantrips, runEnd(cantrips, 0), 4)).toEqual([4, 4, 4, 4, 5]);
    expect(setFirstCantrips(cantrips, runEnd(cantrips, 0), 1)).toEqual([1, 1, 3, 3, 5]);
  });
});
