// The feat create form (docs/site/create.md#the-feat-form). The draft's `stats` is the feat's stored
// stats, every property of `feat.schema.json` copied by name: a property the model doesn't list is
// lost, and the round-trip test over every library feat says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { FeatStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import FeatSheet, { FeatMargin } from './feat-sheet.tsx';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';
import { each, pick } from '#site/lib/create/pick.ts';
import { draftEntry, entryDraft, envelopeControl } from './envelope.ts';

/** Every property of the feat's stats, as `feat.schema.json` lists them. */
export const FEAT_FIELDS = [
  'category',
  'level',
  'prerequisite',
  'benefits',
  'text',
  'repeatable',
  'modifiers',
  'grants',
  'requires',
] as const;

/** Every property of one feat benefit, as `feat.schema.json` lists them. */
export const FEAT_BENEFIT_FIELDS = ['name', 'text'] as const;

/** Every property of the feat's `requires` object, as `feat.schema.json` lists them. */
export const FEAT_REQUIRES_FIELDS = ['abilities', 'min', 'join'] as const;

/** A new feat's stats: general category with empty body text. */
export const blankFeat = (): FeatStats => ({
  category: 'general',
  text: '',
});

export function toDraft(entry: Entry): Draft {
  const stats = pick<FeatStats>(entry.stats, FEAT_FIELDS);
  if ('benefits' in stats) stats.benefits = each(stats.benefits, FEAT_BENEFIT_FIELDS);
  if ('requires' in stats) stats.requires = pick(stats.requires, FEAT_REQUIRES_FIELDS);
  return entryDraft(entry, stats);
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  const raw = (draft.stats ?? {}) as FeatStats;
  const stats = (prune(raw) ?? {}) as Record<string, unknown>;
  // Keep an empty `repeatable` when toggled on so the schema flags it until written; off drops the key.
  if (raw.repeatable !== undefined && stats.repeatable === undefined) {
    stats.repeatable = raw.repeatable;
  }
  return draftEntry(draft, meta, stats);
}

/** The control path a feat problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  // A feat has its text or its named benefits.
  if (message.startsWith('stats: must match exactly one schema')) return 'text';
  const benefitField = /^stats\.benefits\[(\d+)\]\.(name|text)\b/.exec(message);
  if (benefitField) return `benefits.${benefitField[1]}.${benefitField[2]}`;
  const benefit = /^stats\.benefits\[(\d+)\]\b/.exec(message);
  if (benefit) return `benefits.${benefit[1]}`;
  if (/^stats\.benefits\b/.test(message)) return 'benefits';
  const requiresField = /^stats\.requires\.(abilities|min|join)\b/.exec(message);
  if (requiresField) return `requires.${requiresField[1]}`;
  if (/^stats\.requires\b/.test(message)) return 'requires';
  const statField = /^stats\.(category|level|prerequisite|text|repeatable|modifiers|grants)\b/.exec(message);
  if (statField) return statField[1];
  return envelopeControl(message);
}

const module: PageFormModule = {
  layout: 'page',
  blank: () => ({ name: '', summary: '', stats: blankFeat(), rest: {} }),
  toDraft,
  toEntry,
  controlOf,
  Sheet: FeatSheet,
  marginPanels: [{ id: 'rules', title: 'Rules data', Panel: FeatMargin }],
};

export default module;
