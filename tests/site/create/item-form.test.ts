// The item form (docs/site/create.md#the-item-form): every schema property has a control, a blank item is valid once
// written, and an edit reaches the preview's printed line.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { checkEntry } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { ItemStats } from '#rulesets/dnd-5e-2024/types.ts';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { entryNames, loadEntries, refPaths, rulesetModule } from '#site/lib/data/library.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import { ATTUNEMENT_FIELDS, CHARGES_FIELDS, ITEM_FIELDS, ITEM_SPELL_FIELDS, MODIFIER_FIELDS, VARIANT_FIELDS } from '#site/rulesets/dnd-5e-2024/forms/item.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import ItemForm from '#site/rulesets/dnd-5e-2024/forms/item-form.tsx';
import { checkBundle } from './helpers.ts';

const form = forms.item!;
const read = (path: string) => JSON.parse(readFileSync(join(process.cwd(), path), 'utf8'));
const schema = read('rulesets/dnd-5e-2024/schemas/item.schema.json') as { properties: Record<string, any> };
const entryOf = (id: string) => read(`content/dnd-5e-2024/item/${id}.json`);
const weapon = entryOf('weapon-1-2-or-3');
const meta = { ruleset: weapon.ruleset, type: weapon.type, id: weapon.id, author: weapon.author, meta: weapon.meta };

const rules = loadRules();
const all = loadEntries(rules);
const names = entryNames(all, rules);
const lookups = lookupsFrom(JSON.parse(JSON.stringify(lookupEntries(rules.filter((r) => r.ruleset === 'dnd-5e-2024')))));
const template = templateFor((registryJson as unknown as Registry)['dnd-5e-2024']!.types.item?.template) as StatBlockName;
const preview = (stats: ItemStats) => {
  const entry = form.toEntry({ ...form.toDraft(weapon), stats }, meta);
  const derived = ruleset.derive('item', entry.stats as never) as never;
  return renderToString(h(StatBlockView, { template, entry, derived, refs: { names, ruleset: 'dnd-5e-2024', paths: refPaths(rules, all) }, lookups, module: rulesetModule('dnd-5e-2024') }));
};

describe('the item form model', () => {
  it('lists every property of the schema and of its parts', () => {
    expect([...ITEM_FIELDS].sort()).toEqual(Object.keys(schema.properties).sort());
    expect([...ATTUNEMENT_FIELDS].sort()).toEqual(Object.keys(schema.properties.attunement.properties).sort());
    expect([...CHARGES_FIELDS].sort()).toEqual(Object.keys(schema.properties.charges.properties).sort());
    expect([...ITEM_SPELL_FIELDS].sort()).toEqual(Object.keys(schema.properties.spells.items.properties).sort());
    expect([...VARIANT_FIELDS].sort()).toEqual(Object.keys(schema.properties.rarityVariants.items.properties).sort());
    const common = read('rulesets/dnd-5e-2024/schemas/common.schema.json').$defs.ItemModifier.oneOf as { properties: object }[];
    expect([...MODIFIER_FIELDS].sort()).toEqual([...new Set(common.flatMap((m) => Object.keys(m.properties)))].sort());
  });

  it('opens a blank item that is valid once named and given an effect', () => {
    const blank = form.blank!();
    const draft = { ...blank, name: 'Test Charm', summary: 'A test item, for the form.', stats: { ...(blank.stats as object), effect: 'It hums.' } };
    const context = contextFromBundle(checkBundle(), ruleset, registryJson as unknown as Registry, new Set());
    expect(checkEntry(form.toEntry(draft, { ...meta, id: 'test-charm' }), context).filter((issue) => issue.level === 'error')).toEqual([]);
  });

  it('renders every section on an opened item', () => {
    for (const id of ['weapon-1-2-or-3', 'figurine-of-wondrous-power']) {
      const html = renderToString(h(ItemForm, { draft: form.toDraft(entryOf(id)), onChange: () => {}, library: [] }));
      for (const section of form.sections) expect(html, `${id} ${section.id}`).toContain(`id="create-${section.id}"`);
    }
  });
});

describe('on/off choices', () => {
  const html = (d: unknown) => renderToString(h(ItemForm, { draft: d as never, onChange: () => {}, library: [] }));
  const state = (out: string, label: string) => new RegExp(`role="switch"[^>]*aria-checked="(true|false)"[^>]*>(?:(?!</button>).)*${label}`, 's').exec(out)?.[1];

  it('shows the optional groups as switches that follow the draft', () => {
    const draft = form.toDraft(weapon);
    const plain = { ...draft, stats: { ...(draft.stats as ItemStats), charges: undefined, baseItem: undefined } };
    const charged = { ...draft, stats: { ...(draft.stats as ItemStats), charges: { max: 3 } } };
    expect(state(html(plain), 'Has charges')).toBe('false');
    expect(state(html(charged), 'Has charges')).toBe('true');
    expect(state(html(plain), 'Built on equipment')).toBe('false');
    expect(html(plain)).not.toContain('create-charges-on');
  });
});

describe('editing through the form', () => {
  it('shows the variants only for a varies rarity, and drops them for another', () => {
    const draft = form.toDraft(weapon);
    const html = (d: typeof draft) => renderToString(h(ItemForm, { draft: d, onChange: () => {}, library: [] }));
    expect(html(draft)).toContain('aria-label="Rarity variants"');
    const fixed = { ...draft, stats: { ...(draft.stats as ItemStats), rarity: 'rare' } };
    expect(html(fixed)).not.toContain('aria-label="Rarity variants"');
    expect(form.toEntry(fixed, meta).stats).not.toHaveProperty('rarityVariants');
  });

  it('changes the preview line when a variant is edited', () => {
    const stats = form.toDraft(weapon).stats as ItemStats;
    expect(preview(stats)).toContain('(+1)');
    const edited = { ...stats, rarityVariants: stats.rarityVariants!.map((v, i) => (i === 0 ? { ...v, variant: '+9' } : v)) };
    const html = preview(edited);
    expect(html).toContain('(+9)');
    expect(html).not.toContain('(+1)');
  });
});
