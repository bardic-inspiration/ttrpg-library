// @vitest-environment happy-dom
// The species page form (docs/site/create.md#the-species-form):
// model, species-trait component sync, sheet interactions, problem links, and zip export.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { SpeciesStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { assignIds, draftFiles, draftZip } from '#site/lib/create/components.ts';
import { draftProblems } from '#site/lib/create/problems.ts';
import type { Entry } from '#site/lib/data/library.ts';
import speciesForm, {
  blankSpecies,
  blankTrait,
  componentAt,
  controlOf,
  speciesTraitComponent,
  type SpeciesTraitDraft,
} from '#site/rulesets/dnd-5e-2024/forms/species.ts';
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
  type: 'species',
  id: 'mossfolk',
  author: 'tester',
  meta: { createdAt: '2026-12-19', source: { kind: 'manual' } },
};

function buildSet(draft: Draft, meta: DraftMeta = META) {
  const rawParent = speciesForm.toEntry(draft, meta);
  const rawComponents = speciesTraitComponent.toEntries(
    (draft.components?.['species-trait'] as SpeciesTraitDraft[] | undefined) ?? [],
    meta,
  );
  return assignIds(rawParent, rawComponents);
}

function makeCheckContext() {
  const registry = read('config/types.json') as Registry;
  return contextFromBundle(checkBundle(), ruleset, registry, new Set());
}

describe('species form model and component sync', () => {
  it('starts with a blank species draft and empty trait list', () => {
    const blank = speciesForm.blank!();
    expect(blank.stats).toEqual(blankSpecies());
    expect(blank.components?.['species-trait']).toEqual([]);
  });

  it('keeps parent refs and components in step when adding, renaming, moving, and removing traits, and checks clean', () => {
    const ctx = makeCheckContext();
    let draft: Draft = {
      name: 'Mossfolk',
      summary: 'Forest-dwelling humanoids with mossy hides and keen senses.',
      stats: {
        creatureType: 'humanoid',
        sizes: [{ size: 'medium', height: 'about 5–6 feet tall' }],
        speed: 30,
        traits: [],
      },
      rest: {},
      components: { 'species-trait': [] },
    };

    // Add two traits
    const traits: SpeciesTraitDraft[] = [
      { ...blankTrait(), name: 'Barkskin', stats: { text: 'Your skin is tough as bark.' } },
      { ...blankTrait(), name: 'Forest Step', stats: { text: 'You move through undergrowth with ease.' } },
    ];
    draft = { ...draft, components: { 'species-trait': traits } };
    let built = buildSet(draft);
    expect((built.entry.stats as SpeciesStats).traits).toEqual([
      { ref: 'species-trait/mossfolk-barkskin' },
      { ref: 'species-trait/mossfolk-forest-step' },
    ]);
    expect(built.components.map((c) => c.id)).toEqual(['mossfolk-barkskin', 'mossfolk-forest-step']);
    expect(draftProblems(built.entry, ctx, [], built.components)).toEqual([]);

    // Rename first trait
    traits[0] = { ...traits[0]!, name: 'Lichen Hide' };
    built = buildSet({ ...draft, components: { 'species-trait': [...traits] } });
    expect((built.entry.stats as SpeciesStats).traits).toEqual([
      { ref: 'species-trait/mossfolk-lichen-hide' },
      { ref: 'species-trait/mossfolk-forest-step' },
    ]);
    expect(built.components.map((c) => c.id)).toEqual(['mossfolk-lichen-hide', 'mossfolk-forest-step']);
    expect(draftProblems(built.entry, ctx, [], built.components)).toEqual([]);

    // Move second trait ahead of first
    const reordered = [traits[1]!, traits[0]!];
    built = buildSet({ ...draft, components: { 'species-trait': reordered } });
    expect((built.entry.stats as SpeciesStats).traits).toEqual([
      { ref: 'species-trait/mossfolk-forest-step' },
      { ref: 'species-trait/mossfolk-lichen-hide' },
    ]);
    expect(built.components.map((c) => c.id)).toEqual(['mossfolk-forest-step', 'mossfolk-lichen-hide']);
    expect(draftProblems(built.entry, ctx, [], built.components)).toEqual([]);

    // Remove second trait
    const trimmed = [reordered[0]!];
    built = buildSet({ ...draft, components: { 'species-trait': trimmed } });
    expect((built.entry.stats as SpeciesStats).traits).toEqual([
      { ref: 'species-trait/mossfolk-forest-step' },
    ]);
    expect(built.components.map((c) => c.id)).toEqual(['mossfolk-forest-step']);
    expect(draftProblems(built.entry, ctx, [], built.components)).toEqual([]);

    // Downloadable as a zip with parent + component
    const files = draftFiles(built.entry, built.components);
    expect(files.map((f) => f.name)).toEqual([
      'content/dnd-5e-2024/species/mossfolk.json',
      'content/dnd-5e-2024/species-trait/mossfolk-forest-step.json',
    ]);
    const archive = draftZip(built.entry, built.components);
    expect(archive.byteLength).toBeGreaterThan(0);
  });

  it('maps parent and trait problem messages via controlOf and resolves componentAt', () => {
    expect(controlOf('stats.creatureType: must be equal to one of the allowed values')).toBe('creatureType');
    expect(controlOf('stats.sizes[0].height: must NOT have fewer than 1 characters')).toBe('sizes.0.height');
    expect(controlOf('stats.speed: must be >= 5')).toBe('speed');
    expect(controlOf('stats.intro: must be string')).toBe('intro');
    expect(controlOf('stats.traits: must NOT have fewer than 1 items')).toBe('traits');
    expect(controlOf('Darkvision: stats.text: must NOT have fewer than 1 characters')).toBe('trait:Darkvision.text');
    expect(controlOf('Darkvision: name: must NOT have fewer than 1 characters')).toBe('trait:Darkvision.name');

    const dwarf = JSON.parse(readFileSync(join(process.cwd(), 'content/dnd-5e-2024/species/dwarf.json'), 'utf8')) as Entry;
    const traits = (dwarf.stats as SpeciesStats).traits.map((ref) => {
      const id = ref.ref.split('/')[1]!;
      return JSON.parse(readFileSync(join(process.cwd(), `content/dnd-5e-2024/species-trait/${id}.json`), 'utf8')) as Entry;
    });
    expect(componentAt('traits.1', traits)?.id).toBe('dwarf-dwarven-resilience');
    expect(componentAt('sizes.0', traits)).toBeUndefined();
  });
});

describe('species sheet UI', () => {
  it('asks for a trait while it has none, and offers another as any optional part once it has one', async () => {
    function Harness() {
      const [draft, setDraft] = useState(speciesForm.blank!());
      return h(PageForm, { form: speciesForm, type: 'species', draft, onChange: setDraft, author: 'homebrew', onAuthorChange: () => {}, problems: [], phone: false });
    }
    const el = mount(h(Harness, null));
    const adds = () => [...el.querySelector('[role="group"][aria-label="Special traits"]')!.querySelectorAll<HTMLElement>(':scope > .page-ghost-add')];
    expect(adds().map((add) => add.classList.contains('page-ghost-add--required'))).toEqual([true]);
    adds()[0]!.click();
    await flush();
    expect(adds().map((add) => add.classList.contains('page-ghost-add--required'))).toEqual([false]);
  });

  it('adds and removes a second size (two at most) and opens a trait card from a trait problem', async () => {
    const initial: Draft = {
      name: 'Mossfolk',
      summary: 'Forest-dwelling humanoids.',
      stats: {
        creatureType: 'humanoid',
        sizes: [{ size: 'medium', height: 'about 5–6 feet tall' }],
        speed: 30,
        traits: [{ ref: 'species-trait/mossfolk-barkskin' }],
      },
      rest: {},
      components: {
        'species-trait': [
          { id: 'mossfolk-barkskin', name: 'Barkskin', stats: { text: '' }, rest: {} },
        ],
      },
    };

    let latest = initial;
    function Harness() {
      const [draft, setDraft] = useState(initial);
      return h(PageForm, {
        form: speciesForm,
        type: 'species',
        draft,
        onChange: (next) => {
          latest = next;
          setDraft(next);
        },
        author: 'homebrew',
        onAuthorChange: () => {},
        problems: [{ level: 'error', message: 'Barkskin: stats.text: must NOT have fewer than 1 characters' }],
        phone: false,
      });
    }

    const el = mount(h(Harness, null));

    // Add second size
    const secondSize = () => [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === '+ Second size');
    const addSizeBtn = secondSize();
    expect(addSizeBtn).toBeTruthy();
    addSizeBtn!.click();
    await flush();
    expect((latest.stats as SpeciesStats).sizes).toHaveLength(2);
    // Two at most: "+ Second size" is gone
    expect(secondSize()).toBeUndefined();

    // A height is a range, written as the SRD words it.
    const step = async (part: string, key: string) => {
      el.querySelector<HTMLElement>(`[aria-label="Height 1: ${part}"]`)!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await flush();
    };
    await step('most', 'ArrowUp');
    expect((latest.stats as SpeciesStats).sizes[0]!.height).toBe('about 5–7 feet tall');
    await step('most', 'ArrowDown');
    await step('most', 'ArrowDown');
    expect((latest.stats as SpeciesStats).sizes[0]!.height).toBe('about 5 feet tall');

    // Clicking the trait problem opens its editor card (with no id field)
    const problemBtn = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Barkskin, text'),
    );
    expect(problemBtn).toBeTruthy();
    problemBtn!.click();
    await flush();

    expect(el.querySelector('[data-control-path="traits.0.name"]')).toBeTruthy();
    expect(el.querySelector('[data-control-path="traits.0.text"]')).toBeTruthy();
    expect(el.querySelector('[data-control-path="traits.0.id"]')).toBeNull();
  });
});
