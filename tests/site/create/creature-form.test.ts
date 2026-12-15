// The creature form (docs/site/create.md#the-creature-form): every schema property has a control, and an edit reaches
// the preview's derived values and the entry it writes.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { CreatureStats, DerivedCreature } from '#rulesets/dnd-5e-2024/types.ts';
import { ACTION_FIELDS, CREATURE_FIELDS, blankAction, blankStats, prune } from '#site/rulesets/dnd-5e-2024/forms/creature.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import CreatureForm from '#site/rulesets/dnd-5e-2024/forms/creature-form.tsx';
import { checkEntry } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { checkBundle, fixtures } from './helpers.ts';

const form = forms.creature!;
const schema = JSON.parse(readFileSync(join(process.cwd(), 'rulesets/dnd-5e-2024/schemas/creature.schema.json'), 'utf8')) as {
  properties: Record<string, unknown>;
  $defs: { Action: { properties: Record<string, unknown> } };
};
const jackal = fixtures.find((f) => f.type === 'creature' && f.id === 'jackal')!.entry;
const meta = { ruleset: jackal.ruleset, type: jackal.type, id: jackal.id, author: jackal.author, meta: jackal.meta };
const derive = (stats: CreatureStats) => ruleset.derive('creature', stats) as unknown as DerivedCreature;

describe('the creature form model', () => {
  it('lists every property of the schema and of its action', () => {
    expect([...CREATURE_FIELDS].sort()).toEqual(Object.keys(schema.properties).sort());
    expect([...ACTION_FIELDS].sort()).toEqual(Object.keys(schema.$defs.Action.properties).sort());
  });

  it('opens a blank creature that is valid once named', () => {
    const draft = { ...form.blank!(), name: 'Test Wolf', summary: 'A test creature.' };
    expect(draft.stats).toEqual(blankStats());
    const entry = form.toEntry(draft, { ...meta, id: 'test-wolf' });
    const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());
    expect(checkEntry(entry, context).filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('leaves out what the form left empty, and keeps an empty spoken list', () => {
    expect(prune({ a: '', b: [], c: { d: undefined }, languages: { spoken: [] } })).toEqual({ languages: { spoken: [] } });
  });
});

describe('editing through the form', () => {
  it('changes the derived attack bonus when an ability score changes', () => {
    const draft = form.toDraft(jackal);
    const before = derive(form.toEntry(draft, meta).stats as CreatureStats).actions[0]!.attackBonus;
    const stats = draft.stats as CreatureStats;
    const edited = form.toEntry({ ...draft, stats: { ...stats, abilities: { ...stats.abilities, str: stats.abilities.str + 6 } } }, meta);
    expect(derive(edited.stats as CreatureStats).actions[0]!.attackBonus).toBe(before! + 3);
  });

  it('writes a damage entry with a condition', () => {
    const draft = form.toDraft(jackal);
    const stats = draft.stats as CreatureStats;
    const [first] = stats.actions!;
    const damage = [...first!.damage!, { dice: '1d4', type: 'piercing' as const, condition: 'if the attack roll had Advantage' }];
    const entry = form.toEntry({ ...draft, stats: { ...stats, actions: [{ ...first!, damage }, ...stats.actions!.slice(1)] } }, meta);
    expect((entry.stats as CreatureStats).actions![0]!.damage!.at(-1)).toEqual({ dice: '1d4', type: 'piercing', condition: 'if the attack roll had Advantage' });
  });

  it('starts an action of each kind with the fields its kind requires', () => {
    const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());
    for (const kind of ['melee-attack', 'ranged-attack', 'melee-or-ranged-attack', 'save', 'other'] as const) {
      const action = { ...blankAction(kind), name: 'Test', ...(kind === 'other' && { text: 'Does a thing.' }) };
      const entry = form.toEntry({ ...form.blank!(), name: 'Test', summary: 'A test creature, for the form.', stats: { ...blankStats(), actions: [action] } }, { ...meta, id: 'test' });
      expect(checkEntry(entry, context).filter((issue) => issue.level === 'error'), kind).toEqual([]);
    }
  });

  it('renders every section on an opened creature', () => {
    const nightlord = fixtures.find((f) => f.id === 'elder-nightlord')?.entry ?? jackal;
    const draft = form.toDraft(nightlord);
    const html = renderToString(h(CreatureForm, { draft, onChange: () => {}, derived: derive(draft.stats as CreatureStats) as unknown as Record<string, unknown>, library: [] }));
    for (const section of form.sections) expect(html, section.id).toContain(`id="create-${section.id}"`);
  });
});
