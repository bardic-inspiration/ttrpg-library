// @vitest-environment happy-dom
// Slots (docs/site/create.md#slots): each kind writes text its entry type can hold, a filled slot leads to the next, and the validator
// refuses one left open.
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { contextFromBundle } from '#lib/check/bundle.ts';
import { checkEntry } from '#lib/check/index.ts';
import type { Registry } from '#lib/registry.ts';
import { openSlots, parseSlot, SLOT_KINDS } from '#lib/slots.ts';
import { ruleset, tables } from '#rulesets/dnd-5e-2024/index.ts';
import { findTokens } from '#rulesets/dnd-5e-2024/tokens.ts';
import { EditorEnvContext, type EditorEnv } from '#site/components/create/editor-env.ts';
import RulesField from '#site/components/create/RulesField.tsx';
import { mentionFinder, refChoices, refNames, textRefs } from '#site/lib/create/editor-support.ts';
import { snippetsFor, type Skeleton } from '#site/lib/create/skeletons.ts';
import { areaText, slotSpecs, spellHasArea, type SlotSpec } from '#site/lib/create/slots.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { renderInlineMarkdown } from '#site/lib/entries/markdown.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';
import { checkBundle, read, RULESET } from './helpers.ts';

const rules = lookupEntries(loadRules().filter((r) => r.ruleset === RULESET));
const skeletons = read('rulesets', RULESET, 'skeletons.json') as Skeleton[];
const context = contextFromBundle(checkBundle(), ruleset, read('config/types.json') as Registry, new Set());
const keys = new Set(rules.map((rule) => rule.key));

/** Every text a slot of this spec writes from its list, or from its fields as they start. */
const written = (spec: SlotSpec): string[] => (spec.control === 'pick' ? spec.options.map((o) => o.text) : spec.control === 'form' ? [spec.text(spec.start)] : []);

describe('what each kind of slot writes', () => {
  it.each(['spell', 'item', 'creature', 'feat'])('is text a %s’s prose can hold', (type) => {
    const specs = slotSpecs({ type, rules });
    expect(Object.keys(specs).sort()).toEqual([...SLOT_KINDS].sort());
    for (const kind of SLOT_KINDS) {
      for (const text of written(specs[kind])) {
        const tokens = findTokens(text, tables);
        // Only a creature's prose reads the ruleset's tokens.
        if (type === 'creature') expect(tokens.filter((t) => t.error), `${kind}: ${text}`).toEqual([]);
        else expect(tokens, `${kind}: ${text}`).toEqual([]);
        for (const [, key] of text.matchAll(/\{ref:([^{}]+)\}/g)) expect(keys.has(key!), `${kind}: ${key}`).toBe(true);
      }
    }
  });

  it('gives a creature’s damage as a token its sheet derives, and a spell’s as words', () => {
    const damage = (type: string) => slotSpecs({ type, rules }).damage as Extract<SlotSpec, { control: 'form' }>;
    expect(damage('creature').text({ dice: '2d6', ability: 'str', type: 'slashing' })).toBe('{dmg:2d6+str:slashing}');
    expect(damage('spell').text({ dice: '8d6', type: 'fire' })).toBe('8d6 Fire damage');
  });

  it('starts a spell’s damage at its level’s area dice where the Range line or the effect has an area', () => {
    const dice = (stats: Partial<SpellStats>) => {
      const damage = slotSpecs({ type: 'spell', rules, level: 5, area: spellHasArea(stats) }).damage as Extract<SlotSpec, { control: 'form' }>;
      return damage.start.dice;
    };
    expect(dice({ effect: 'One creature takes the damage.' })).toBe('8d10');
    expect(dice({ range: { kind: 'self', area: { shape: 'cone', size: 60 } } })).toBe('8d8');
    expect(dice({ effect: 'Each creature in a 20-foot-radius {ref:glossary/sphere Sphere} burns.' })).toBe('8d8');
  });

  it('offers the library’s conditions beside the rules’ own, each once', () => {
    const library = [{ type: 'condition', id: 'fading', name: 'Fading' }, { type: 'condition', id: 'prone', name: 'Prone' }, { type: 'spell', id: 'fireball', name: 'Fireball' }];
    const own = slotSpecs({ type: 'creature', rules }).condition as Extract<SlotSpec, { control: 'pick' }>;
    const all = slotSpecs({ type: 'creature', rules, library }).condition as Extract<SlotSpec, { control: 'pick' }>;
    expect(all.options.map((o) => o.text).filter((text) => !own.options.some((o) => o.text === text))).toEqual(['{ref:condition/fading}']);
    expect(all.options).toHaveLength(own.options.length + 1);
  });

  it('words an area by its shape', () => {
    expect(areaText('sphere', 20, 0, 'Sphere')).toBe('a 20-foot-radius Sphere');
    expect(areaText('cone', 80, 0, 'Cone')).toBe('an 80-foot Cone');
    expect(areaText('line', 100, 5, 'Line')).toBe('a 100-foot-long, 5-foot-wide Line');
    expect(areaText('cylinder', 10, 40, 'Cylinder')).toBe('a 10-foot-radius, 40-foot-high Cylinder');
  });
});

describe('a slot left open', () => {
  const spell = read('content', RULESET, 'spell', 'silverflare.json') as Entry;
  it('is a problem in any entry', () => {
    const open = { ...spell, stats: { ...(spell.stats as object), effect: 'Make a {slot:ability:Ability} save.' } };
    expect(checkEntry(spell, context).filter((i) => i.level === 'error')).toEqual([]);
    expect(checkEntry(open, context).map((i) => i.message)).toEqual(['stats.effect: the "Ability" slot is still to fill']);
  });

  it('is named by its label, whatever its kind', () => {
    expect(openSlots('A {slot:area:Area} and {slot:nonsense:Thing}, not {ref:condition/prone}.')).toEqual(['Area', 'Thing']);
    expect(parseSlot('slot:nonsense:Thing')).toBeUndefined();
  });

  it('prints as its label on a line of the sheet', () => {
    expect(renderInlineMarkdown('Make a {slot:ability:Ability} save.')).toBe('Make a <span class="text-slot">‹Ability›</span> save.');
  });
});

describe('filling slots', () => {
  let root: HTMLDivElement | undefined;
  afterEach(() => {
    if (root) render(null, root);
    root?.remove();
    root = undefined;
  });

  it('opens the first slot’s own control, and each filled slot opens the next', async () => {
    const env: EditorEnv = {
      type: 'spell',
      tokens: [],
      refs: (q) => refChoices(q, [], rules),
      refLabel: refNames([], rules),
      textRefs: textRefs([], rules, RULESET),
      mentions: mentionFinder([]),
      snippets: (kind) => snippetsFor(skeletons, 'spell', kind),
      slots: slotSpecs({ type: 'spell', rules }),
    };
    let latest = 'A target must make {slot:ability:Ability} save or have the {slot:condition:Condition} condition, taking {slot:damage:Damage}.';
    function Harness() {
      const [value, setValue] = useState(latest);
      latest = value;
      return h(EditorEnvContext.Provider, { value: env }, h(RulesField, { label: 'Effect', value, onChange: (next) => setValue(next ?? '') }));
    }
    root = document.createElement('div');
    document.body.append(root);
    render(h(Harness, {}), root);
    const el = root;
    // The editor is made in an effect, after the next frame, so each step waits for what it needs.
    await vi.waitFor(() => expect(el.querySelector('.rte__slots')?.textContent).toBe('3 to fill'));
    el.querySelector<HTMLElement>('.rte-chip--slot .rte-chip__words')!.click();

    const box = () => el.querySelector<HTMLInputElement>('.rte-menu--chip input')!;
    const type = (text: string) => {
      box().value = text;
      box().dispatchEvent(new Event('input', { bubbles: true }));
    };
    const enter = () => box().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    // Enter picks the first option listed, so it waits for the typed text to narrow the list.
    const listed = (name: string) => vi.waitFor(() => expect(el.querySelector('.rte-menu--chip [role="option"]')?.textContent).toContain(name));
    await vi.waitFor(() => {
      expect(box().getAttribute('aria-label')).toBe('Ability');
      expect(document.activeElement).toBe(box());
    });
    type('dex');
    await listed('Dexterity');
    enter();
    await vi.waitFor(() => expect(latest).toContain('make Dexterity save'));

    await vi.waitFor(() => expect(box().getAttribute('aria-label')).toBe('Condition'));
    type('poi');
    await listed('Poisoned');
    enter();
    await vi.waitFor(() => expect(latest).toContain('the {ref:condition/poisoned} condition'));

    // A whole roll typed into the first box sets the die too.
    await vi.waitFor(() => expect(box().getAttribute('aria-label')).toBe('Dice: number of dice'));
    type('10d10');
    await vi.waitFor(() => expect(el.querySelector('.slot-editor__words')?.textContent).toContain('10d10'));
    el.querySelector<HTMLFormElement>('.slot-editor')!.requestSubmit();
    await vi.waitFor(() => {
      expect(latest).toBe('A target must make Dexterity save or have the {ref:condition/poisoned} condition, taking 10d10 Fire damage.');
      expect(el.querySelector('.rte-menu--chip')).toBeNull();
      expect(el.querySelector('.rte__slots')).toBeNull();
    });
  });
});
