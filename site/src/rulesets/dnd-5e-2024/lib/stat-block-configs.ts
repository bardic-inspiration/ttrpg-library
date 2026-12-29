// The configs of the simple entry templates (docs/site/templates.md#templates): each names the stat block's
// label and type, its subtitle, and an ordered list of parts. `StatBlockView` renders the
// shared opening, then each part in order. A new simple type's sheet is one entry here; a new part
// is one entry in `StatBlockParts`' map.

import type {
  BackgroundStats,
  ConditionStats,
  CreatureStats,
  DerivedCreature,
  DerivedStatBlock,
  EquipmentStats,
  FeatStats,
  ItemStats,
  SpellStats,
  StatBlock,
} from '#rulesets/dnd-5e-2024/types.ts';
import { acLine, hpLine } from '#rulesets/dnd-5e-2024/lines.ts';
import { backgroundLines } from './background.ts';
import {
  abilityRows,
  actionBlock,
  crLine,
  defenseLines,
  gearLine,
  initiativeLine,
  languagesLine,
  legendaryIntro,
  sensesLine,
  sizeTypeLine,
  skillsLine,
  speedLine,
  spellcastingBlock,
  type ActionBlock,
} from './creature.ts';
import { genericLines } from '#site/lib/entries/generic.ts';
import { present, whenPresent } from '#site/lib/entries/display.ts';
import { FEAT_BENEFITS_INTRO, FEAT_REPEATABLE, featHeading } from './feat.ts';
import { chargesLine, effectLinksSpells, spellLine, subtitleMarkdown, withEquipmentNames } from './item.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import type { Lookups } from '#site/lib/rules/lookups.ts';
import { cantripUpgradeLabel, higherLevelsLabel, levelLine, spellLines } from './spell.ts';
import { abilityRows as blockAbilityRows, coreLines, detailLines, itemSections, LIST_TITLES } from './stat-block.ts';
import type { PropertyLine, TemplateMode, TemplateProps } from '#site/lib/entries/template.ts';

/** The parts a config can list; `StatBlockParts` maps each to its component. */
export type PartName =
  | 'facts'
  | 'paragraph'
  | 'rules-text'
  | 'ability-strip'
  | 'actions'
  | 'callout'
  | 'embedded-stat-block'
  | 'condition-effects'
  | 'equipment-body'
  | 'ref-list';

/** What a config's functions read: the template's props, with the refs its text renders through. */
export interface PartContext {
  entry: Entry;
  derived: Record<string, unknown>;
  names: Map<string, string>;
  paths?: Map<string, string>;
  refs: TextRefs;
  mode: TemplateMode;
  /** The entry name's heading level; section headings sit one below it. */
  level: number;
  /** The ruleset module that renders the entry's text tokens. */
  module?: TemplateProps['module'];
  /** The rules data's names, passed in so the browser can supply them from the served rules index. */
  lookups: Lookups;
}

/** One part of a sheet. `props` may return a list to render the part once per item. */
export interface PartSpec {
  part: PartName;
  props: (ctx: PartContext) => object | object[];
  /** The part displays only when this holds (docs/content-model.md#situational-fields). */
  when?: (ctx: PartContext) => boolean;
  /** Consecutive parts with the same group sit in one `.flow` wrapper. */
  group?: string;
}

export interface StatBlockConfig {
  /** The stat block's accessible name, the `type` it carries, and an item's rarity accent. */
  block: (ctx: PartContext) => { name: string; type: string; rarity?: string };
  subtitle: (ctx: PartContext) => unknown;
  parts: PartSpec[];
}

const stats = <T>(ctx: PartContext): T => ctx.entry.stats as T;

const background: StatBlockConfig = {
  block: ({ entry }) => ({ name: `${entry.name} background`, type: 'background' }),
  subtitle: () => 'Background',
  parts: [{ part: 'facts', props: (ctx) => ({ lines: backgroundLines(stats<BackgroundStats>(ctx), ctx.names), refs: ctx.refs }) }],
};

const condition: StatBlockConfig = {
  block: ({ entry }) => ({ name: `${entry.name} condition`, type: 'condition' }),
  subtitle: () => 'Condition',
  parts: [{ part: 'condition-effects', props: (ctx) => ({ name: ctx.entry.name, stats: stats<ConditionStats>(ctx), refs: ctx.refs }) }],
};

const equipment: StatBlockConfig = {
  block: ({ entry }) => ({ name: `${entry.name} equipment`, type: 'equipment' }),
  subtitle: (ctx) => {
    const s = stats<EquipmentStats>(ctx);
    const group = ctx.lookups.equipmentGroup(s.group);
    const key = `equipment/${s.group}`;
    return [{ text: group?.name ?? s.group, ...(ctx.paths?.has(key) ? { href: ctx.paths.get(key) } : {}) }];
  },
  parts: [{ part: 'equipment-body', props: (ctx) => ({ stats: stats<EquipmentStats>(ctx), refs: ctx.refs }) }],
};

const generic: StatBlockConfig = {
  block: ({ entry }) => ({ name: entry.name, type: entry.type }),
  // A component has no summary of its own.
  subtitle: ({ entry }) => entry.summary ?? '',
  parts: [
    { part: 'rules-text', when: ({ entry }) => present(entry.description), props: ({ entry, refs }) => ({ text: entry.description, refs, class: 'generic__description' }) },
    {
      part: 'facts',
      props: ({ entry, derived, names, module, refs }) => {
        const renderTokens = module?.renderTokens;
        const tokens = (text: string) => renderTokens?.(entry.type, text, derived) ?? text;
        return { lines: [...genericLines(entry.stats, names, '', [], tokens), ...genericLines(derived, names)], refs };
      },
    },
  ],
};

const feat: StatBlockConfig = {
  block: ({ entry }) => ({ name: `${entry.name} feat`, type: 'feat' }),
  subtitle: (ctx) => ({ markdown: featHeading(stats<FeatStats>(ctx)), refs: ctx.refs }),
  parts: [
    { part: 'paragraph', group: 'benefits', when: (ctx) => Boolean(stats<FeatStats>(ctx).benefits), props: () => ({ text: FEAT_BENEFITS_INTRO }) },
    {
      part: 'rules-text',
      group: 'benefits',
      when: (ctx) => Boolean(stats<FeatStats>(ctx).benefits),
      props: (ctx) => stats<FeatStats>(ctx).benefits!.map((benefit) => ({ label: benefit.name, text: benefit.text, refs: ctx.refs })),
    },
    { part: 'rules-text', group: 'benefits', when: (ctx) => Boolean(stats<FeatStats>(ctx).text), props: (ctx) => ({ text: stats<FeatStats>(ctx).text, refs: ctx.refs }) },
    {
      part: 'rules-text',
      group: 'benefits',
      when: (ctx) => Boolean(stats<FeatStats>(ctx).repeatable),
      props: (ctx) => ({ label: FEAT_REPEATABLE, text: stats<FeatStats>(ctx).repeatable, refs: ctx.refs }),
    },
  ],
};

/** The stat blocks a spell or magic item prints, each beside its derived values. */
const embeddedBlocks: PartSpec = {
  part: 'embedded-stat-block',
  when: (ctx) => present(stats<{ statBlocks?: StatBlock[] }>(ctx).statBlocks),
  props: (ctx) => {
    const derived = (ctx.derived as { statBlocks?: DerivedStatBlock[] }).statBlocks ?? [];
    return stats<{ statBlocks: StatBlock[] }>(ctx).statBlocks.map((block, i) => ({
      block,
      derived: derived[i]!,
      level: ctx.level + 1,
      refs: ctx.refs,
      mode: ctx.mode,
    }));
  },
};

const spell: StatBlockConfig = {
  block: ({ entry }) => ({ name: `${entry.name} spell`, type: 'spell' }),
  subtitle: (ctx) => ({ markdown: levelLine(stats<SpellStats>(ctx)), refs: ctx.refs }),
  parts: [
    { part: 'facts', props: (ctx) => ({ lines: spellLines(stats<SpellStats>(ctx)), refs: ctx.refs }) },
    { part: 'rules-text', group: 'text', props: (ctx) => ({ text: stats<SpellStats>(ctx).effect, refs: ctx.refs }) },
    {
      part: 'callout',
      group: 'text',
      when: (ctx) => present(stats<SpellStats>(ctx).higherLevels),
      props: (ctx) => ({ title: higherLevelsLabel(), text: stats<SpellStats>(ctx).higherLevels, refs: ctx.refs }),
    },
    {
      part: 'callout',
      group: 'text',
      when: (ctx) => present(stats<SpellStats>(ctx).cantripUpgrade),
      props: (ctx) => ({ title: cantripUpgradeLabel(), text: stats<SpellStats>(ctx).cantripUpgrade, refs: ctx.refs }),
    },
    embeddedBlocks,
  ],
};

const item: StatBlockConfig = {
  block: (ctx) => ({ name: `${ctx.entry.name} magic item`, type: 'item', rarity: stats<ItemStats>(ctx).rarity }),
  // The base item's targets link to their anchors on the equipment pages.
  subtitle: (ctx) => ({ markdown: subtitleMarkdown(stats<ItemStats>(ctx), withEquipmentNames(ctx.lookups.base, ctx.names)), refs: ctx.refs }),
  parts: [
    {
      part: 'facts',
      props: (ctx) => {
        const s = stats<ItemStats>(ctx);
        const charges = chargesLine(s);
        const lines: PropertyLine[] = [
          ...(present(charges) ? [{ label: 'Charges', value: charges }] : []),
          ...(present(s.cursed) ? [{ label: 'Cursed', value: 'Yes' }] : []),
        ];
        return { lines };
      },
      when: (ctx) => {
        const s = stats<ItemStats>(ctx);
        return present(chargesLine(s)) || present(s.cursed);
      },
    },
    { part: 'rules-text', props: (ctx) => ({ text: stats<ItemStats>(ctx).effect, refs: ctx.refs }) },
    {
      part: 'rules-text',
      when: (ctx) => present(stats<ItemStats>(ctx).charges?.depletion),
      props: (ctx) => ({ text: stats<ItemStats>(ctx).charges!.depletion, refs: ctx.refs }),
    },
    {
      part: 'ref-list',
      when: (ctx) => present(stats<ItemStats>(ctx).spells),
      props: (ctx) => ({
        title: 'Spells',
        collapsible: ctx.mode === 'screen' && effectLinksSpells(stats<ItemStats>(ctx)),
        level: ctx.level + 1,
        refs: ctx.refs,
        items: stats<ItemStats>(ctx).spells!.map((entry) => spellLine(entry, ctx.names)),
      }),
    },
    embeddedBlocks,
  ],
};

/** A creature's sections, each shown only when it has items; Actions also holds Spellcasting. */
const creatureSections = (ctx: PartContext): { title: string; items: ActionBlock[] }[] => {
  const s = stats<CreatureStats>(ctx);
  const d = ctx.derived as unknown as DerivedCreature;
  const blocks = (list: 'traits' | 'actions' | 'bonusActions' | 'reactions'): ActionBlock[] | undefined =>
    whenPresent(s[list], (actions) => actions.map((action, i) => actionBlock(action, d[list][i], d)));
  const spellcasting = spellcastingBlock(s, d, ctx.names, ctx.entry.name, true);
  // Actions gathers two optional sources, so an empty result means no section.
  const whenNonEmpty = (items: ActionBlock[]): ActionBlock[] | undefined => (items.length > 0 ? items : undefined);
  return [
    { title: LIST_TITLES.traits, items: blocks('traits') },
    { title: LIST_TITLES.actions, items: whenNonEmpty([...(blocks('actions') ?? []), ...(present(spellcasting) ? [spellcasting] : [])]) },
    { title: LIST_TITLES.bonusActions, items: blocks('bonusActions') },
    { title: LIST_TITLES.reactions, items: blocks('reactions') },
  ].filter((section): section is { title: string; items: ActionBlock[] } => present(section.items));
};

const creature: StatBlockConfig = {
  block: ({ entry }) => ({ name: `${entry.name} stat block`, type: 'creature' }),
  subtitle: (ctx) => sizeTypeLine(stats<CreatureStats>(ctx)),
  parts: [
    {
      part: 'facts',
      props: (ctx) => {
        const s = stats<CreatureStats>(ctx);
        const d = ctx.derived as unknown as DerivedCreature;
        const lines: PropertyLine[] = [
          { label: 'AC', value: acLine(s) },
          { label: 'Initiative', value: initiativeLine(d) },
          { label: 'HP', value: hpLine(d) },
          { label: 'Speed', value: speedLine(s) },
        ];
        return { lines, refs: ctx.refs };
      },
    },
    { part: 'ability-strip', props: (ctx) => ({ rows: abilityRows(stats<CreatureStats>(ctx), ctx.derived as unknown as DerivedCreature), mode: ctx.mode }) },
    {
      part: 'facts',
      props: (ctx) => {
        const s = stats<CreatureStats>(ctx);
        const d = ctx.derived as unknown as DerivedCreature;
        const skills = skillsLine(s, d);
        const gear = gearLine(s, ctx.names);
        const lines: PropertyLine[] = [
          ...(present(skills) ? [{ label: 'Skills', value: skills }] : []),
          ...defenseLines(s),
          ...(gear ? [gear] : []),
          { label: 'Senses', value: sensesLine(s, d) },
          { label: 'Languages', value: languagesLine(s) },
          { label: 'CR', value: crLine(s, d) },
        ];
        return { lines, refs: ctx.refs };
      },
    },
    { part: 'actions', props: (ctx) => creatureSections(ctx).map((section) => ({ ...section, level: ctx.level + 1, refs: ctx.refs })) },
    {
      part: 'actions',
      when: (ctx) => Boolean(stats<CreatureStats>(ctx).legendaryActions),
      props: (ctx) => {
        const s = stats<CreatureStats>(ctx);
        const d = ctx.derived as unknown as DerivedCreature;
        const legendary = s.legendaryActions!;
        return {
          title: 'Legendary Actions',
          items: (legendary.items ?? []).map((action, i) => actionBlock(action, d.legendaryActions.items[i], d)),
          level: ctx.level + 1,
          refs: ctx.refs,
          intro: legendaryIntro(legendary, d),
        };
      },
    },
  ],
};

/**
 * The parts of a stat block printed inside a spell or magic item, which reuse the creature's part
 * names one level down (docs/rulesets/dnd-5e-2024.md#embedded-stat-blocks). Its lines are authored as printed;
 * only the ability modifiers and saves are derived.
 */
export const embeddedParts = (block: StatBlock, derived: DerivedStatBlock, level: number, refs: TextRefs | undefined, mode: TemplateMode): { part: PartName; props: object }[] => {
  const core = coreLines(block);
  const details = detailLines(block);
  return [
    ...(core.length > 0 ? [{ part: 'facts' as const, props: { lines: core } }] : []),
    { part: 'ability-strip' as const, props: { rows: blockAbilityRows(block, derived), mode } },
    ...(details.length > 0 ? [{ part: 'facts' as const, props: { lines: details } }] : []),
    ...itemSections(block).map((section) => ({ part: 'actions' as const, props: { ...section, level: level + 1, refs, nested: true } })),
  ];
};

/** The config of each simple template, by the registry's `template` name (config/types.json). */
export const STAT_BLOCK_CONFIGS = {
  'background-card': background,
  'condition-card': condition,
  'creature-stat-block': creature,
  'equipment-card': equipment,
  'feat-card': feat,
  'item-card': item,
  'spell-card': spell,
  generic,
} satisfies Record<string, StatBlockConfig>;

/** A simple template's name: a key of STAT_BLOCK_CONFIGS. */
export type StatBlockName = keyof typeof STAT_BLOCK_CONFIGS;
