// The condition create form (docs/site/create.md#the-condition-form). The draft's `stats` is the condition's stored
// stats, every property of `condition.schema.json` copied by name: a property the model doesn't list is lost, and the
// round-trip test over every library condition says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { ConditionStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import ConditionSheet from './condition-sheet.tsx';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';
import { each, pick } from '#site/lib/create/pick.ts';
import { draftEntry, entryDraft, envelopeControl } from './envelope.ts';

/** Every property of the condition's stats, as `condition.schema.json` lists them. */
export const CONDITION_FIELDS = ['effects'] as const;

/** Every property of one condition effect, as `condition.schema.json` lists them. */
export const CONDITION_EFFECT_FIELDS = ['name', 'text'] as const;

/** A new condition's stats: one empty effect. */
export const blankCondition = (): ConditionStats => ({
  effects: [{ name: '', text: '' }],
});

export function toDraft(entry: Entry): Draft {
  const stats = pick<ConditionStats>(entry.stats, CONDITION_FIELDS);
  if ('effects' in stats) stats.effects = each(stats.effects, CONDITION_EFFECT_FIELDS);
  return entryDraft(entry, stats);
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  return draftEntry(draft, meta, prune(draft.stats) ?? {});
}

/** The control path a condition problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const effectField = /^stats\.effects\[(\d+)\]\.(name|text)\b/.exec(message);
  if (effectField) return `effects.${effectField[1]}.${effectField[2]}`;
  const effect = /^stats\.effects\[(\d+)\]\b/.exec(message);
  if (effect) return `effects.${effect[1]}`;
  if (/^stats\.effects\b/.test(message)) return 'effects';
  return envelopeControl(message);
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
