// The item form (docs/site/create.md#the-item-form): every schema property has a control, a blank item is valid once
// written, one-variant rarity collapses on save, and spell links in Stat blocks open the Spells card.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { checkEntry } from '#lib/check/index.ts';
import { contextFromBundle } from '#lib/check/bundle.ts';
import { ruleset } from '#rulesets/dnd-5e-2024/index.ts';
import type { ItemStats } from '#rulesets/dnd-5e-2024/types.ts';
import { EditorEnvContext, type EditorEnv } from '#site/components/create/editor-env.ts';
import PageForm from '#site/components/create/page/PageForm.tsx';
import { PageFormContext } from '#site/components/create/page/context.ts';
import StatBlockView from '#site/components/templates/StatBlockView.tsx';
import { entryNames, loadEntries, refPaths, rulesetModule } from '#site/lib/data/library.ts';
import { lookupEntries, lookupsFrom } from '#site/lib/rules/lookups.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { templateFor } from '#site/lib/entries/template.ts';
import type { StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import { ATTUNEMENT_FIELDS, CHARGES_FIELDS, ITEM_FIELDS, ITEM_SPELL_FIELDS, MODIFIER_FIELDS, VARIANT_FIELDS, controlOf, pickModifier } from '#site/rulesets/dnd-5e-2024/forms/item.ts';
import { forms } from '#site/rulesets/dnd-5e-2024/forms/index.ts';
import ItemSheet, { ItemModifiersMargin, ItemStatBlocksMargin } from '#site/rulesets/dnd-5e-2024/forms/item-sheet.tsx';
import type { PageFormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';
import { checkBundle } from './helpers.ts';

const form = forms.item! as PageFormModule;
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

const renderPage = (draft: ReturnType<typeof form.toDraft>) =>
  renderToString(
    h(PageForm, {
      form,
      type: 'item',
      draft,
      onChange: () => {},
      author: 'test',
      onAuthorChange: () => {},
      problems: [],
      phone: false,
      library: [],
    }),
  );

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

  it('renders the sheet and both margin panels on opened items', () => {
    for (const id of ['weapon-1-2-or-3', 'figurine-of-wondrous-power']) {
      const html = renderPage(form.toDraft(entryOf(id)));
      expect(html, id).toContain('class="page-form"');
      expect(html, id).toContain('Rules data');
      expect(html, id).toContain('Stat blocks');
    }
  });

  it('maps item problem messages to control paths', () => {
    expect(controlOf('stats.statBlocks[0].name: required')).toBe('statBlocks.0');
    expect(controlOf('stats.modifiers[1].value: must be number')).toBe('modifiers.1');
    expect(controlOf('stats.spells[0].spell: required')).toBe('spells.0');
    expect(controlOf('stats.rarityVariants: must have 2')).toBe('rarityVariants');
    expect(controlOf('stats.charges.max: required')).toBe('charges');
    expect(controlOf('stats.effect: required')).toBe('effect');
    expect(controlOf('name: required')).toBe('name');
  });
});

describe('one-variant rarity', () => {
  it('saves a varies draft with one Uncommon variant as uncommon with no rarityVariants and single modifier values', () => {
    const draft = form.toDraft(weapon);
    const stats = draft.stats as ItemStats;
    const single = {
      ...draft,
      stats: {
        ...stats,
        rarity: 'varies' as const,
        rarityVariants: [{ rarity: 'uncommon', variant: '+1' }],
        modifiers: [pickModifier({ kind: 'attack-bonus', byVariant: { '+1': 1, '+2': 2 } })],
      },
    };
    const saved = form.toEntry(single, meta).stats as Record<string, unknown>;
    expect(saved.rarity).toBe('uncommon');
    expect(saved).not.toHaveProperty('rarityVariants');
    expect(saved.modifiers).toEqual([{ kind: 'attack-bonus', value: 1 }]);

    const html = renderPage(single);
    expect(html).toContain('Uncommon when saved');
    expect(html).toContain('one variant: saved as Uncommon');
  });

  it('saves a varies draft with two variants as varies with both rarityVariants and byVariant values', () => {
    const draft = form.toDraft(weapon);
    const stats = draft.stats as ItemStats;
    const two = {
      ...draft,
      stats: {
        ...stats,
        rarity: 'varies' as const,
        rarityVariants: [
          { rarity: 'uncommon', variant: '+1' },
          { rarity: 'rare', variant: '+2' },
        ],
        modifiers: [pickModifier({ kind: 'attack-bonus', byVariant: { '+1': 1, '+2': 2 } })],
      },
    };
    const saved = form.toEntry(two, meta).stats as Record<string, unknown>;
    expect(saved.rarity).toBe('varies');
    expect(saved.rarityVariants).toEqual([
      { rarity: 'uncommon', variant: '+1' },
      { rarity: 'rare', variant: '+2' },
    ]);
    expect(saved.modifiers).toEqual([{ kind: 'attack-bonus', byVariant: { '+1': 1, '+2': 2 } }]);
  });

  it('drops rarityVariants when rarity is not varies', () => {
    const draft = form.toDraft(weapon);
    const fixed = { ...draft, stats: { ...(draft.stats as ItemStats), rarity: 'rare' as const } };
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

describe('spell links in the Stat blocks panel', () => {
  it('renders each item spell as a link that opens the Spells card on that spell', () => {
    const draft = {
      ...form.blank!(),
      name: 'Wand of Testing',
      summary: 'A wand.',
      stats: {
        ...(form.blank!().stats as ItemStats),
        spells: [
          { spell: { ref: 'spell/fireball' }, chargeCost: 3 },
          { spell: 'Light', chargeCost: 1 },
        ],
      },
    };
    const focus = vi.fn();
    const vnode = ItemStatBlocksMargin({
      draft,
      onChange: () => {},
      library: [{ type: 'spell', id: 'fireball', name: 'Fireball' }],
      focus,
      open: undefined,
    });
    const html = renderToString(vnode);
    expect(html).toContain('Fireball, 3 charges');
    expect(html).toContain('Light, 1 charge');

    // Find the rendered spell link buttons and invoke their onClick handlers.
    const findButtons = (node: any): any[] => {
      if (!node || typeof node !== 'object') return [];
      if (Array.isArray(node)) return node.flatMap(findButtons);
      const out = node.props?.variant === 'link' ? [node] : [];
      return [...out, ...findButtons(node.props?.children)];
    };
    const links = findButtons(vnode);
    expect(links).toHaveLength(2);
    links[0].props.onClick();
    links[1].props.onClick();
    expect(focus).toHaveBeenNthCalledWith(1, 'spells.0');
    expect(focus).toHaveBeenNthCalledWith(2, 'spells.1');

    // Verify ItemSheet renders spells.0 and spells.1 inside the open Spells card.
    const sheetHtml = renderToString(
      h(
        PageFormContext.Provider,
        { value: { open: 'spells', setOpen: () => {}, focus, phone: false, registerCard: () => () => {}, records: [] } },
        h(ItemSheet, { draft, onChange: () => {}, library: [{ type: 'spell', id: 'fireball', name: 'Fireball' }], focus, open: 'spells' }),
      ),
    );
    expect(sheetHtml).toContain('data-control-path="spells.0"');
    expect(sheetHtml).toContain('data-control-path="spells.1"');
  });

  it('renders modifiers in the Rules data margin', () => {
    const draft = form.toDraft(weapon);
    const html = renderToString(h(ItemModifiersMargin, { draft, onChange: () => {}, library: [], focus: () => {}, open: undefined }));
    expect(html).toContain('Attack roll bonus');
  });
});

describe('the base item line', () => {
  it('reads as the item’s page words it, with the rules data’s names', () => {
    const base = lookupsFrom(lookupEntries(loadRules().filter((r) => r.ruleset === 'dnd-5e-2024'))).base;
    const draft = form.toDraft(weapon);
    const html = renderToString(h(EditorEnvContext.Provider, { value: { baseItem: base } as EditorEnv }, h(form.Sheet, { draft, onChange: () => {}, focus: () => {}, open: undefined, library: [] })));
    const text = html.replace(/<[^>]*>/g, '');
    expect(text).toContain('Any Simple or Martial');
    expect(text).not.toMatch(/simple-weapons|martial-weapons/);
  });
});
