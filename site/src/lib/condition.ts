// Text and derived data for dnd-5e-2024 conditions (docs/rulesets.md#conditions,
// docs/site.md#rules-pages): opening sentence, included conditions, and caused-by / immunity links.

import type { Primitive } from '../../../lib/rules.ts';
import type { ConditionStats } from '../../../rulesets/dnd-5e-2024/types.ts';
import { escapeMarkdown, renderMarkdown, type TextRefs } from './markdown.ts';
import type { RulesContext } from './rules.ts';
import { nounFor, pluralOf, sayText, titleCase } from './wording.ts';

/** "While you have the Poisoned condition, you experience the following effect." */
export const conditionIntro = (name: string, s: ConditionStats): string =>
  sayText('condition.intro', { name, effects: nounFor(s.effects.length, 'effect') });

const HAVE_CONDITIONS = /\b[Yy]ou (?:also )?have the ((?:\{ref:condition\/[a-z0-9-]+\}(?:,\s*|\s+and\s+)?)+)\s+conditions?\b/g;
const CONDITION_REF = /\{ref:condition\/([a-z0-9-]+)\}/g;
const IMMUNITY_REF = '{ref:glossary/immunity}';

/**
 * Other condition ids a condition explicitly grants ("You have the Incapacitated condition"),
 * excluding immunity clauses ("You have Immunity to the Poisoned condition").
 */
export function conditionIncludes(stats: ConditionStats): string[] {
  const found = new Set<string>();
  for (const effect of stats.effects) {
    for (const sentence of effect.text.split(/(?<=[.!?])\s+/)) {
      if (sentence.includes(IMMUNITY_REF)) continue;
      for (const match of sentence.matchAll(HAVE_CONDITIONS)) {
        for (const ref of (match[1] ?? '').matchAll(CONDITION_REF)) {
          if (ref[1]) found.add(ref[1]);
        }
      }
    }
  }
  return [...found];
}

export interface CausedByEntry {
  key: string;
  name: string;
  path: string;
  type: string;
  official: boolean;
  keyLine?: string;
  sourceName?: string;
}

export interface CausedByBucket {
  label: string;
  type: string;
  entries: CausedByEntry[];
}

export interface ConditionCausedBy {
  buckets: CausedByBucket[];
  total: number;
  totalLabel: string;
  immuneCreatureCount: number;
  immuneUrl?: string;
  immuneLabel?: string;
}

interface BucketMeta {
  id: string;
  label: string;
  type: string;
  order: number;
}

const BUCKET_BY_TYPE: Record<string, BucketMeta> = {
  creature: { id: 'creature', label: 'Creatures', type: 'creature', order: 0 },
  spell: { id: 'spell', label: 'Spells', type: 'spell', order: 1 },
  item: { id: 'item', label: 'Items', type: 'item', order: 2 },
  'class-feature': { id: 'class-feature', label: 'Class features', type: 'class', order: 3 },
  'class-option': { id: 'class-feature', label: 'Class features', type: 'class', order: 3 },
  class: { id: 'class-feature', label: 'Class features', type: 'class', order: 3 },
  subclass: { id: 'class-feature', label: 'Class features', type: 'class', order: 3 },
  feat: { id: 'feat', label: 'Feats', type: 'feat', order: 4 },
  'species-trait': { id: 'species-trait', label: 'Species traits', type: 'species', order: 5 },
  species: { id: 'species-trait', label: 'Species traits', type: 'species', order: 5 },
  equipment: { id: 'equipment', label: 'Equipment', type: 'equipment', order: 6 },
  'mastery-property': { id: 'equipment', label: 'Equipment', type: 'equipment', order: 6 },
  'weapon-property': { id: 'equipment', label: 'Equipment', type: 'equipment', order: 6 },
  encounter: { id: 'encounter', label: 'Encounters', type: 'encounter', order: 7 },
  module: { id: 'module', label: 'Modules', type: 'module', order: 8 },
  map: { id: 'map', label: 'Maps', type: 'map', order: 9 },
  background: { id: 'background', label: 'Backgrounds', type: 'background', order: 10 },
  character: { id: 'character', label: 'Characters', type: 'character', order: 11 },
};

function bucketMeta(type: string): BucketMeta {
  return BUCKET_BY_TYPE[type] ?? { id: type, label: titleCase(pluralOf(type)), type, order: 99 };
}

/**
 * Aggregates back-references into a condition (`condition/<id>`), excluding condition-immunity paths
 * and rule-to-rule references (`condition/*`, `glossary/*`), deduplicated by entry key and grouped
 * by display category with official entries first.
 */
export function conditionCausedBy(id: string, ctx: Pick<RulesContext, 'data' | 'links' | 'targets'>): ConditionCausedBy {
  const links = ctx.links.get(`condition/${id}`)?.refBy ?? [];
  const immuneCreatures = new Set<string>();
  const seen = new Set<string>();
  const grouped = new Map<string, { meta: BucketMeta; entries: CausedByEntry[] }>();

  for (const link of links) {
    if (link.path.startsWith('stats.immunities.conditions')) {
      if (link.key.startsWith('creature/')) immuneCreatures.add(link.key);
      continue;
    }
    if (link.key.startsWith('condition/') || link.key.startsWith('glossary/')) continue;
    if (seen.has(link.key)) continue;
    seen.add(link.key);

    const target = ctx.targets.get(link.key);
    if (!target) continue;
    const meta = bucketMeta(target.type);
    let group = grouped.get(meta.id);
    if (!group) grouped.set(meta.id, (group = { meta, entries: [] }));
    group.entries.push({
      key: link.key,
      name: target.name,
      path: target.path,
      type: meta.type,
      official: target.official,
      ...(target.keyLine !== undefined && { keyLine: target.keyLine }),
      ...(target.sourceName !== undefined && { sourceName: target.sourceName }),
    });
  }

  const buckets: CausedByBucket[] = [...grouped.values()]
    .sort((a, b) => a.meta.order - b.meta.order || a.meta.label.localeCompare(b.meta.label))
    .map(({ meta, entries }) => ({
      label: meta.label,
      type: meta.type,
      entries: entries.sort((a, b) =>
        a.official !== b.official
          ? a.official
            ? -1
            : 1
          : a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.path.localeCompare(b.path),
      ),
    }));

  const total = buckets.reduce((sum, b) => sum + b.entries.length, 0);
  const immuneCreatureCount = immuneCreatures.size;
  return {
    buckets,
    total,
    totalLabel: sayText('condition.entryCount', { count: total.toLocaleString('en'), entries: nounFor(total, 'entry') }),
    immuneCreatureCount,
    ...(immuneCreatureCount > 0 && {
      immuneUrl: `${ctx.data.ruleset}/creature/?f.stats.immunities.conditions=condition/${id}`,
      immuneLabel: sayText('condition.immuneCreatures', {
        count: immuneCreatureCount.toLocaleString('en'),
        creatures: nounFor(immuneCreatureCount, 'creature'),
      }),
    }),
  };
}

export interface ConditionEffectHtml {
  name: string;
  html: string;
}

export interface ConditionItem {
  id: string;
  name: string;
  intro: string;
  effectCount: string;
  effectSummary: string;
  effects: ConditionEffectHtml[];
  includes: { id: string; name: string }[];
  causedBy: ConditionCausedBy;
}

export interface ConditionListLabels {
  noCausedBy: string;
  noMatches: (query: string) => string;
  copyLink: (name: string) => string;
}

export const conditionNoMatches = (query: string): string => sayText('condition.noMatches', { query });
export const conditionCopyLabel = (name: string): string => sayText('condition.copyLink', { name });
export const conditionNoCausedBy = (): string => sayText('condition.noCausedBy');

/** Builds the list and preview items for every condition primitive on the Conditions page. */
export function conditionListItems(ctx: RulesContext, primitives: Primitive[]): ConditionItem[] {
  const refs: TextRefs = { names: ctx.names, ruleset: ctx.data.ruleset, paths: ctx.paths };
  return primitives.map((primitive) => {
    const stats = primitive.stats as unknown as ConditionStats;
    const includes = conditionIncludes(stats).map((id) => ({ id, name: ctx.names.get(`condition/${id}`) ?? titleCase(id) }));
    const effects = stats.effects.map((e) => ({
      name: e.name,
      html: renderMarkdown(`***${escapeMarkdown(e.name)}.*** ${e.text}`, refs),
    }));
    const effectCount = sayText('condition.effectCount', {
      count: stats.effects.length.toLocaleString('en'),
      effects: nounFor(stats.effects.length, 'effect'),
    });
    return {
      id: primitive.id,
      name: primitive.name,
      intro: conditionIntro(primitive.name, stats),
      effectCount,
      effectSummary: stats.effects.map((e) => e.name).join(' · '),
      effects,
      includes,
      causedBy: conditionCausedBy(primitive.id, ctx),
    };
  });
}
