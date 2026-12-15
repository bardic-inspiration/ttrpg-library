// The embedded stat block editor (docs/site/create.md#the-stat-block-editor): every property of the schema's `StatBlock`
// has a control, and an edit shows in the preview's stat block.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { StatBlockEditor } from '#site/components/create/StatBlockEditor.tsx';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import { SPELL_FIELDS } from '#site/rulesets/dnd-5e-2024/forms/spell.ts';
import { STAT_BLOCK_FIELDS } from '#site/rulesets/dnd-5e-2024/forms/stat-block.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import { fixtures } from './helpers.ts';

const form = forms.spell!;
const schemaDir = join(process.cwd(), 'rulesets/dnd-5e-2024/schemas');
const read = (file: string) => JSON.parse(readFileSync(join(schemaDir, file), 'utf8')) as { properties?: Record<string, unknown>; $defs?: Record<string, { properties?: Record<string, unknown> }> };
const dragon = fixtures.find((f) => f.type === 'spell' && f.id === 'summon-dragon')!.entry;
const meta = { ruleset: dragon.ruleset, type: dragon.type, id: dragon.id, author: dragon.author, meta: dragon.meta };
const lookups = lookupsFrom(JSON.parse(JSON.stringify(lookupEntries(loadRules().filter((r) => r.ruleset === 'dnd-5e-2024')))));
const template = templateFor((registryJson as unknown as Registry)['dnd-5e-2024']!.types.spell?.template) as StatBlockName;
const preview = (entry: typeof dragon) =>
  renderToString(h(StatBlockView, { template, entry, derived: ruleset.derive('spell', entry.stats) as Record<string, unknown>, refs: { names: new Map(), ruleset: entry.ruleset }, lookups, module: ruleset }));

describe('the spell and stat block models', () => {
  it('list every property of their schemas', () => {
    expect([...SPELL_FIELDS].sort()).toEqual(Object.keys(read('spell.schema.json').properties!).sort());
    expect([...STAT_BLOCK_FIELDS].sort()).toEqual(Object.keys(read('common.schema.json').$defs!.StatBlock!.properties!).sort());
  });
});

describe('the stat block editor', () => {
  it('shows a control for each list and the scores of Summon Dragon’s stat block', () => {
    const block = (form.toDraft(dragon).stats as SpellStats).statBlocks![0]!;
    const html = renderToString(h(StatBlockEditor, { id: 't', block, onChange: () => {} }));
    for (const label of ['Name', 'Type line', 'AC', 'HP', 'Speed', 'Senses', 'CR', 'Traits', 'Actions', 'Bonus actions', 'Reactions', 'Ability scores']) expect(html, label).toContain(label);
    expect(html).toContain('Draconic Spirit');
  });

  it('adds an action that then shows in the preview', () => {
    const draft = form.toDraft(dragon);
    const stats = draft.stats as SpellStats;
    const block = stats.statBlocks![0]!;
    const edited = { ...block, actions: [...block.actions!, { name: 'Tail Lash', text: 'The spirit sweeps its tail.' }] };
    const entry = form.toEntry({ ...draft, stats: { ...stats, statBlocks: [edited] } }, meta);
    expect(preview(dragon)).not.toContain('Tail Lash');
    expect(preview(entry)).toContain('Tail Lash');
  });
});
