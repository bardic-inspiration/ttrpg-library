// @vitest-environment happy-dom
// The background page form (docs/site/create.md#the-background-form) and StartingEquipmentCard:
// blank draft, ability/skill caps, origin-first feat picker, tool choose toggle, starting equipment
// round-trip over every library background, and controlOf routing.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { h, render, type ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { contextFromBundle } from '#lib/check/bundle.ts';
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { BackgroundStats } from '#rulesets/dnd-5e-2024/types.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { draftProblems } from '#site/lib/create/problems.ts';
import type { Entry } from '#site/lib/data/library.ts';
import backgroundForm, { controlOf } from '#site/rulesets/dnd-5e-2024/forms/background.ts';
import type { Draft, DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle, read, RULESET, offeredBy, pickOption } from './helpers.ts';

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
  type: 'background',
  id: 'lantern-keeper',
  author: 'tester',
  meta: { createdAt: '2026-12-19', source: { kind: 'user' } },
};

const LIBRARY = [
  { type: 'feat', id: 'alert', name: 'Alert', facets: { 'stats.category': 'origin' } },
  { type: 'feat', id: 'grappler', name: 'Grappler', facets: { 'stats.category': 'general' } },
  { type: 'feat', id: 'magic-initiate', name: 'Magic Initiate', facets: { 'stats.category': 'origin' } },
  { type: 'equipment', id: 'calligraphers-supplies', name: "Calligrapher's Supplies" },
  { type: 'equipment', id: 'gaming-set', name: 'Gaming Set' },
  { type: 'equipment', id: 'book', name: 'Book' },
  { type: 'equipment', id: 'robe', name: 'Robe' },
];

describe('background page form', () => {
  it('starts a blank draft with empty picks and two equipment options', () => {
    const blank = backgroundForm.blank!();
    expect(blank.name).toBe('');
    expect(blank.summary).toBe('');
    expect(blank.stats).toEqual({
      abilities: [],
      feat: { ref: '' },
      skills: [],
      tool: { ref: '' },
      equipment: [{ items: [] }, { gp: 50 }],
    });
  });

  it('caps abilities at 3 and skills at 2, lists origin feats first, and toggles tool.choose', async () => {
    let latest: Draft = backgroundForm.blank!();

    function Harness() {
      const [draft, setDraft] = useState<Draft>(latest);
      return h(PageForm, {
        form: backgroundForm,
        type: 'background',
        draft,
        library: LIBRARY,
        onChange: (next) => {
          latest = next;
          setDraft(next);
        },
        author: 'tester',
        onAuthorChange: () => {},
        problems: [],
        phone: false,
      });
    }

    const el = mount(h(Harness, null));
    await flush();

    // Pick 4 abilities: only the first 3 stick.
    const abilityGroup = el.querySelector<HTMLElement>('[data-control-path="abilities"]')!;
    const abilityBtns = Array.from(abilityGroup.querySelectorAll<HTMLButtonElement>('button'));
    for (const btn of abilityBtns.slice(0, 4)) {
      btn.click();
      await flush();
    }
    expect((latest.stats as BackgroundStats).abilities).toEqual(['str', 'dex', 'con']);

    // Open Feat card: origin feats appear before other feats.
    el.querySelector<HTMLButtonElement>('[data-control-path="feat"]')!.click();
    await flush();
    const featBox = el.querySelector<HTMLInputElement>('[data-control-path="feat.ref"]')!;
    expect(await offeredBy(featBox)).toEqual({ options: ['Alert', 'Magic Initiate', 'Grappler'], groups: ['Origin Feats', 'Other Feats'] });
    await pickOption(featBox, 'Alert');
    expect((latest.stats as BackgroundStats).feat).toEqual({ ref: 'feat/alert' });

    // Open Skills card and click 3 skills: only 2 stick.
    el.querySelector<HTMLButtonElement>('[data-control-path="skills"]')!.click();
    await flush();
    const skillCard = el.querySelector<HTMLElement>('[data-card-body="skills"]')!;
    const skillBtns = Array.from(skillCard.querySelectorAll<HTMLButtonElement>('[role="group"] button'));
    for (const btn of skillBtns.slice(0, 3)) {
      btn.click();
      await flush();
    }
    expect((latest.stats as BackgroundStats).skills).toEqual(['acrobatics', 'animal-handling']);

    // Open Tool card, pick a tool, and toggle "Choose one kind" on then off.
    el.querySelector<HTMLButtonElement>('[data-control-path="tool"]')!.click();
    await flush();
    await pickOption(el.querySelector<HTMLInputElement>('[data-control-path="tool.ref"]')!, 'Gaming Set');
    const chooseBtn = el.querySelector<HTMLButtonElement>('[data-control-path="tool.choose"]')!;
    chooseBtn.click();
    await flush();
    expect((latest.stats as BackgroundStats).tool).toEqual({ ref: 'equipment/gaming-set', choose: true });
    chooseBtn.click();
    await flush();
    expect((latest.stats as BackgroundStats).tool).toEqual({ ref: 'equipment/gaming-set' });
  });

  it('StartingEquipmentCard writes every library background equipment back unchanged', async () => {
    const dir = join(process.cwd(), 'content', 'dnd-5e-2024', 'background');
    const entries = readdirSync(dir)
      .filter((file) => file.endsWith('.json'))
      .map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')) as Entry);

    for (const entry of entries) {
      let latest = backgroundForm.toDraft(entry);

      function Harness() {
        const [draft, setDraft] = useState<Draft>(latest);
        return h(PageForm, {
          form: backgroundForm,
          type: 'background',
          draft,
          library: LIBRARY,
          onChange: (next) => {
            latest = next;
            setDraft(next);
          },
          author: entry.author,
          onAuthorChange: () => {},
          problems: [],
          phone: false,
        });
      }

      const el = mount(h(Harness, null));
      await flush();

      // Open and close each option card without editing.
      const options = ((entry.stats as BackgroundStats).equipment ?? []);
      for (let i = 0; i < options.length; i++) {
        el.querySelector<HTMLButtonElement>(`[data-control-path="equipment.${i}"]`)!.click();
        await flush();
        const doneBtn = Array.from(el.querySelectorAll<HTMLButtonElement>(`[data-card-body="equipment.${i}"] button`)).find(
          (b) => b.textContent?.trim() === 'Done',
        );
        doneBtn?.click();
        await flush();
      }

      const meta = { ruleset: entry.ruleset, type: entry.type, id: entry.id, author: entry.author, meta: entry.meta };
      const back = backgroundForm.toEntry(latest, meta);
      expect((back.stats as BackgroundStats).equipment).toEqual((entry.stats as BackgroundStats).equipment);

      render(null, el);
      el.remove();
      root = undefined;
    }
  });

  it('prints a typed equipment line as typed, with its marks, braces, and italics', async () => {
    const draft = backgroundForm.blank!();
    (draft.stats as BackgroundStats).equipment = [
      { items: ['a \\*b\\* &#123;c&#125; snake\\_case', '*old map*', { ref: 'equipment/robe', note: 'a_b *c*' }] },
    ];
    const el = mount(h(backgroundForm.Sheet, { draft, onChange: () => {}, focus: () => {}, open: undefined, library: LIBRARY }));
    await flush();
    const line = el.querySelector('[data-card-path="equipment.0"] .page-line__content')!;
    expect(line.textContent).toContain('a *b* {c} snake_case, old map, and Robe (a_b *c*)');
    expect(line.querySelector('em')?.textContent).toBe('old map');
  });

  it('names a link in a typed equipment line, whatever its type', async () => {
    const draft = backgroundForm.blank!();
    (draft.stats as BackgroundStats).equipment = [{ items: ['a note on {ref:feat/magic-initiate}', 'a {ref:spell/lost-song}'], gp: 5 }];
    const el = mount(h(backgroundForm.Sheet, { draft, onChange: () => {}, focus: () => {}, open: undefined, library: LIBRARY }));
    await flush();
    const row = el.querySelector('[data-card-path="equipment.0"]')!;
    expect(row.querySelector('.page-line__content')?.textContent).toContain('a note on Magic Initiate, a Lost Song, and 5 GP');
    expect(row.querySelector('.page-inline-note')?.textContent).toBe('5 GP, a note on Magic Initiate, and a Lost Song');
  });

  it('saves a completed blank background with zero schema problems', () => {
    const registry = read('config/types.json') as Registry;
    const context = contextFromBundle(checkBundle(), ruleset, registry, new Set());
    const draft: Draft = {
      name: 'Lantern Keeper',
      summary: 'A keeper of harbor beacons: Perception, Survival, and the Alert feat.',
      description: 'You tended the signal fires along a rocky coast.',
      stats: {
        abilities: ['dex', 'con', 'wis'],
        feat: { ref: 'feat/alert' },
        skills: ['perception', 'survival'],
        tool: { ref: 'equipment/calligraphers-supplies' },
        equipment: [
          { items: [{ ref: 'equipment/book' }, { ref: 'equipment/robe' }], gp: 10 },
          { gp: 50 },
        ],
      } satisfies BackgroundStats,
      rest: {},
    };
    const entry = backgroundForm.toEntry(draft, META);
    expect(draftProblems(entry, context)).toEqual([]);
  });

  it('routes schema problems to their control paths via controlOf', () => {
    expect(controlOf('stats.abilities must NOT have fewer than 3 items')).toBe('abilities');
    expect(controlOf('stats.feat.ref must match pattern')).toBe('feat.ref');
    expect(controlOf('stats.skills must NOT have fewer than 2 items')).toBe('skills');
    expect(controlOf('stats.tool.choose must be equal to constant')).toBe('tool.choose');
    expect(controlOf('stats.equipment[0].items[1].ref must match pattern')).toBe('equipment.0.items.1.ref');
    expect(controlOf('stats.equipment[1].gp must be integer')).toBe('equipment.1.gp');
    expect(controlOf('name must NOT have fewer than 1 characters')).toBe('name');
  });
});
