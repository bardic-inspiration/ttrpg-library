// @vitest-environment happy-dom
// What the class, species, background, and feat forms start from (docs/site/create.md): the rules and the entry give a value.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import type { Entry } from '#site/lib/data/library.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import background from '#site/rulesets/dnd-5e-2024/forms/background.ts';
import { blankFeature, type ClassFeatureDraft } from '#site/rulesets/dnd-5e-2024/forms/class-feature.ts';
import classForm from '#site/rulesets/dnd-5e-2024/forms/class.ts';
import feat from '#site/rulesets/dnd-5e-2024/forms/feat.ts';
import species from '#site/rulesets/dnd-5e-2024/forms/species.ts';
import type { Draft, PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import type { BackgroundStats, ClassStats, FeatStats, SpeciesStats } from '#rulesets/dnd-5e-2024/types.ts';
import { checkBundle, loadComponentsFor, offeredBy, pickOption, read, RULESET } from './helpers.ts';

const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
const dir = (type: string) => readdirSync(join(process.cwd(), 'content', RULESET, type)).map((file) => file.replace(/\.json$/, ''));
const load = (type: string, id: string) => read('content', RULESET, type, `${id}.json`) as Entry;
const srd = (type: string) => dir(type).map((id) => load(type, id)).filter((entry) => entry.source === 'SRD 5.2');

const rules = checkBundle().rules!.primitives;
const LIBRARY = [
  ...rules.filter((r) => r.type === 'equipment').map((r) => ({ type: 'equipment', id: r.id, name: r.name, root: 'gear' })),
  ...dir('feat').map((id) => ({ type: 'feat', id, name: load('feat', id).name })),
  { type: 'equipment', id: 'storm-cloak', name: 'Storm Cloak', facets: { 'derived.costGp': 12 } },
];

let root: HTMLDivElement | undefined;
afterEach(() => {
  if (!root) return;
  render(null, root);
  root.remove();
  root = undefined;
});

function open(form: PageFormModule, type: string, initial: Draft) {
  const seen = { draft: initial, changes: 0 };
  function Harness() {
    const [draft, setDraft] = useState(initial);
    seen.draft = draft;
    return h(PageForm, {
      form,
      type,
      draft,
      onChange: (next: Draft) => {
        seen.changes += 1;
        setDraft(next);
      },
      library: LIBRARY,
      rules,
      author: 'tester',
      onAuthorChange: () => {},
      problems: [],
      phone: false,
    });
  }
  root = document.createElement('div');
  document.body.appendChild(root);
  act(() => render(h(Harness, {}), root!));
  return { el: root, seen, stats: <T,>() => seen.draft.stats as T };
}

/** A library entry as the create page opens it, with its components' drafts. */
function copyOf(form: PageFormModule, entry: Entry): Draft {
  const draft = form.toDraft(entry);
  if (!form.components) return draft;
  const parts = loadComponentsFor(entry);
  return { ...draft, components: Object.fromEntries(form.components.map((spec) => [spec.type, spec.toDraft(parts.filter((c) => c.type === spec.type))])) };
}

const buttons = (el: ParentNode) => [...el.querySelectorAll<HTMLButtonElement>('button')];
const button = (el: ParentNode, name: string) => buttons(el).find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name);
const press = async (el: ParentNode, name: string) => {
  button(el, name)!.click();
  await flush();
};
const openCard = async (el: HTMLElement, path: string) => {
  el.querySelector<HTMLButtonElement>(`[data-card-path="${path}"] > .page-line__trigger`)!.click();
  await flush();
};
const card = (el: HTMLElement, path: string) => el.querySelector<HTMLElement>(`[data-card-body="${path}"]`)!;
const choose = async (el: ParentNode, label: string, option: string) => {
  const box = [...el.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[role="combobox"], select')].find((c) => c.getAttribute('aria-label') === label || c.labels?.[0]?.textContent?.startsWith(label))!;
  if (box instanceof HTMLSelectElement) {
    box.value = [...box.options].find((o) => o.textContent === option)!.value;
    box.dispatchEvent(new Event('change', { bubbles: true }));
  } else await pickOption(box, option);
  await flush();
};

const ADDS = ['+ Ability Score Improvement', '+ Epic Boon', '+ Ability Score Increase'];

describe('a class’s starts', () => {
  const at = (...levels: number[]) => levels.map((level) => ({ ...blankFeature(level), name: `Trick ${level}` }));
  const withFeatures = (features: ClassFeatureDraft[]) => ({ ...classForm.blank!(), name: 'Warden', components: { 'class-feature': features, 'class-option': [] } });
  const features = (draft: Draft) => draft.components!['class-feature'] as ClassFeatureDraft[];

  it('offers the Ability Score Improvement past level 4 and the Epic Boon past 16', async () => {
    const early = open(classForm, 'class', withFeatures(at(1, 4)));
    expect(button(early.el, '+ Ability Score Improvement')).toBeUndefined();
    afterEachNow();

    const page = open(classForm, 'class', withFeatures(at(1, 5, 17)));
    await press(page.el, '+ Ability Score Improvement');
    await press(page.el, '+ Epic Boon');
    expect(features(page.seen.draft).map((f) => [f.name, f.stats.levels])).toEqual([
      ['Trick 1', [1]],
      ['Ability Score Improvement', [4, 8, 12, 16]],
      ['Trick 5', [5]],
      ['Trick 17', [17]],
      ['Epic Boon', [19]],
    ]);
    const [, asi, , , boon] = features(page.seen.draft);
    expect(asi!.stats.text).toContain('{ref:feat/ability-score-improvement}');
    expect(boon!.stats.text).toContain('{ref:feat/');
    expect(asi!.stats.grants).toEqual([{ kind: 'feat', categories: ['origin', 'general'] }]);
    expect(boon!.stats.grants).toEqual([{ kind: 'feat', categories: ['epic-boon', 'origin', 'general'] }]);
    expect(button(page.el, '+ Ability Score Improvement')).toBeUndefined();
    expect(button(page.el, '+ Epic Boon')).toBeUndefined();
  });

  it('starts spellcasting from the primary ability when it casts', async () => {
    for (const [abilities, expected] of [[['str', 'cha'], 'cha'], [['wis'], 'wis'], [['dex'], 'int'], [[], 'int']] as const) {
      const blank = classForm.blank!();
      const page = open(classForm, 'class', { ...blank, stats: { ...(blank.stats as ClassStats), primaryAbility: { abilities: [...abilities] } } });
      await press(page.el, '+ Spellcasting');
      expect(page.stats<ClassStats>().spellcasting?.ability).toBe(expected);
      afterEachNow();
    }
  });
});

describe('a species’ starts', () => {
  const sized = (sizes: SpeciesStats['sizes']) => {
    const blank = species.blank!();
    return open(species, 'species', { ...blank, stats: { ...(blank.stats as SpeciesStats), sizes } });
  };

  it('moves a usual height with the size, and keeps the author’s', async () => {
    const usual = sized([{ size: 'medium', height: 'about 4–7 feet tall' }]);
    await choose(usual.el, 'Size', 'Large');
    expect(usual.stats<SpeciesStats>().sizes).toEqual([{ size: 'large', height: 'about 8–12 feet tall' }]);
    afterEachNow();
    for (const height of ['about 5–6 feet tall', '']) {
      const own = sized([{ size: 'medium', height }]);
      await choose(own.el, 'Size', 'Large');
      expect(own.stats<SpeciesStats>().sizes).toEqual([{ size: 'large', height }]);
      afterEachNow();
    }
  });

  it('offers neither size as the other', async () => {
    const two = sized([{ size: 'medium', height: '' }, { size: 'small', height: '' }]);
    const offered = async (label: string) => {
      const select = two.el.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`);
      if (select) return [...select.options].map((o) => o.textContent);
      const box = [...two.el.querySelectorAll<HTMLInputElement>('input[role="combobox"]')].find((c) => c.getAttribute('aria-label') === label || c.labels?.[0]?.textContent?.startsWith(label))!;
      return (await offeredBy(box)).options;
    };
    expect(await offered('Size 2')).not.toContain('Medium');
    expect(await offered('Size 1')).not.toContain('Small');
  });
});

describe('a background’s starts', () => {
  const draft = (stats: Partial<BackgroundStats>) => {
    const blank = background.blank!();
    return open(background, 'background', { ...blank, stats: { ...(blank.stats as BackgroundStats), ...stats } });
  };

  it('chooses one kind of a tool that comes in kinds', async () => {
    const page = draft({});
    await openCard(page.el, 'tool');
    const pick = (name: string) => pickOption(card(page.el, 'tool').querySelector<HTMLInputElement>('input[role="combobox"]')!, name).then(flush);
    await pick('Gaming Set');
    expect(page.stats<BackgroundStats>().tool).toEqual({ ref: 'equipment/gaming-set', choose: true });
    await pick('Smith’s Tools'.replace('’', "'"));
    expect(page.stats<BackgroundStats>().tool).toEqual({ ref: 'equipment/smiths-tools' });
  });

  it('says what each equipment option is worth, naming what has no price', () => {
    const page = draft({
      equipment: [
        { items: [{ ref: 'equipment/dagger', count: 2 }, { ref: 'equipment/storm-cloak' }, '{ref:equipment/clothes-travelers Traveler’s Clothes}'], gp: 8 },
        { items: [{ ref: 'equipment/spear' }, '20 Arrows', { ref: 'equipment/gaming-set' }], gp: 0.5 },
        { gp: 50 },
      ],
    });
    const line = (i: number) => page.el.querySelector(`[data-card-path="equipment.${i}"] .page-inline-note`)?.textContent;
    expect(line(0)).toBe('26 GP');
    expect(line(1)).toBe('1.5 GP, 20 Arrows, and a Gaming Set');
    expect(line(2)).toBeUndefined();
  });

  it('prints a text item in an option’s worth as typed', () => {
    const page = draft({ equipment: [{ items: ['a map\\_x of &#123;home&#125;', '*old map*'], gp: 5 }, { gp: 50 }] });
    expect(page.el.querySelector('[data-card-path="equipment.0"] .page-inline-note')?.textContent).toBe('5 GP, a map_x of {home}, and old map');
  });

  it('counts the sheets an item’s note names, as the SRD writes Parchment', () => {
    const page = draft({ equipment: [{ items: [{ ref: 'equipment/parchment', note: '10 sheets' }, { ref: 'equipment/book', note: 'prayers' }], gp: 8 }, { gp: 50 }] });
    expect(page.el.querySelector('[data-card-path="equipment.0"] .page-inline-note')?.textContent).toBe('34 GP');
  });
});

describe('a feat’s starts', () => {
  const draft = (stats: Partial<FeatStats>) => {
    const blank = feat.blank!();
    return open(feat, 'feat', { ...blank, stats: { ...(blank.stats as FeatStats), ...stats } });
  };
  const rest = (stats: FeatStats) => [stats.category, stats.level, stats.prerequisite];

  it('sets a category’s level and prerequisite while the author hasn’t', async () => {
    const page = draft({});
    const to = async (name: string) => {
      await choose(page.el, 'Category', `${name} Feat`);
      return rest(page.stats<FeatStats>());
    };
    expect(await to('Epic Boon')).toEqual(['epic-boon', 19, undefined]);
    expect(await to('Fighting Style')).toEqual(['fighting-style', undefined, 'Fighting Style Feature']);
    expect(await to('General')).toEqual(['general', 4, undefined]);
    expect(await to('Origin')).toEqual(['origin', undefined, undefined]);
    afterEachNow();

    const own = draft({ level: 8, prerequisite: 'Spellcasting Feature' });
    await choose(own.el, 'Category', 'Fighting Style Feat');
    expect(rest(own.stats<FeatStats>())).toEqual(['fighting-style', 8, 'Spellcasting Feature']);
  });

  it('writes an ability score increase and its Rules data together', async () => {
    for (const [category, max] of [['general', 20], ['epic-boon', 30]] as const) {
      const page = draft({ category, text: 'You keep watch.' });
      await press(page.el, '+ Ability Score Increase');
      const stats = page.stats<FeatStats>();
      expect(stats.text).toBeUndefined();
      expect(stats.benefits).toEqual([
        { name: 'Ability Score Increase', text: `Increase one ability score of your choice by 1, to a maximum of ${max}.` },
        { name: '', text: 'You keep watch.' },
      ]);
      expect(stats.modifiers).toEqual([{ kind: 'ability-bonus', total: 1, max }]);
      expect(button(page.el, '+ Ability Score Increase')).toBeUndefined();
      afterEachNow();
    }
    const blank = draft({});
    await press(blank.el, '+ Ability Score Increase');
    expect(blank.stats<FeatStats>().benefits).toHaveLength(1);
    afterEachNow();
    expect(button(draft({ category: 'origin' }).el, '+ Ability Score Increase')).toBeUndefined();
  });
});

describe('Rules data', () => {
  const NOTE = 'A character sheet reads these, not the text.';
  const notes = (el: Element) => el.textContent!.split(NOTE).length - 1;

  it('says once at its head that a character sheet reads it', async () => {
    const panel = open(feat, 'feat', feat.blank!());
    expect(notes(panel.el)).toBe(1);
    afterEachNow();
    for (const [form, type, id, path] of [[species, 'species', 'dwarf', 'traits.0'], [classForm, 'class', 'barbarian', 'features.0']] as const) {
      const page = open(form, type, copyOf(form, load(type, id)));
      const before = notes(page.el);
      await openCard(page.el, path);
      expect(notes(card(page.el, path))).toBe(1);
      expect(notes(page.el)).toBe(before + 1);
      afterEachNow();
    }
  });
});

describe('an SRD copy', () => {
  it.each([
    ['class', classForm],
    ['species', species],
    ['background', background],
    ['feat', feat],
  ] as const)('of a %s opens with nothing to add that it has, and no value changed', (type, form) => {
    for (const entry of srd(type)) {
      const page = open(form, type, copyOf(form, entry));
      expect(ADDS.filter((name) => button(page.el, name)), entry.id).toEqual([]);
      expect(page.seen.changes, entry.id).toBe(0);
      afterEachNow();
    }
  });
});

/** Takes down the page a test is done with, before it opens another. */
function afterEachNow() {
  render(null, root!);
  root!.remove();
  root = undefined;
}
