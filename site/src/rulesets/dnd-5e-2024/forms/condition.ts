// The condition create form (docs/site/create.md#the-condition-form). The draft's `stats` is the condition's stored
// stats, every property of `condition.schema.json` copied by name: a property the model doesn't list is lost, and the
// round-trip test over every library condition says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { ConditionStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import ConditionSheet from './condition-sheet.tsx';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';

/** Every property of the condition's stats, as `condition.schema.json` lists them. */
export const CONDITION_FIELDS = ['effects'] as const;

/** Every property of one condition effect, as `condition.schema.json` lists them. */
export const CONDITION_EFFECT_FIELDS = ['name', 'text'] as const;

/** The entry-level fields the form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

/** A new condition's stats: one empty effect. */
export const blankCondition = (): ConditionStats => ({
  effects: [{ name: '', text: '' }],
});

function pickEffects(value: unknown): ConditionStats['effects'] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const source = (item ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
      CONDITION_EFFECT_FIELDS.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]),
    ) as ConditionStats['effects'][number];
  });
}

export function toDraft(entry: Entry): Draft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    CONDITION_FIELDS.filter((key) => key in source).map((key) => [key, key === 'effects' ? pickEffects(source[key]) : structuredClone(source[key])]),
  ) as unknown as ConditionStats;
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  return {
    ...draft.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: meta.type,
    id: meta.id,
    name: draft.name,
    summary: draft.summary,
    ...(draft.description !== undefined && draft.description !== '' && { description: draft.description }),
    stats: prune(draft.stats) ?? {},
    meta: meta.meta,
  };
}

/** The control path a condition problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const effectField = /^stats\.effects\[(\d+)\]\.(name|text)\b/.exec(message);
  if (effectField) return `effects.${effectField[1]}.${effectField[2]}`;
  const effect = /^stats\.effects\[(\d+)\]\b/.exec(message);
  if (effect) return `effects.${effect[1]}`;
  if (/^stats\.effects\b/.test(message)) return 'effects';
  const own = /^(name|summary|description|author)\b/.exec(message);
  if (own) return own[1];
  return undefined;
}

const module: PageFormModule = {
  layout: 'page',
  blank: () => ({ name: '', summary: '', stats: blankCondition(), rest: {} }),
  toDraft,
  toEntry,
  controlOf,
  Sheet: ConditionSheet,
};

export default module;
