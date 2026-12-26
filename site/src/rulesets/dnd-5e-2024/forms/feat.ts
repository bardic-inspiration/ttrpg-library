// The feat create form (docs/site/create.md#the-feat-form). The draft's `stats` is the feat's stored
// stats, every property of `feat.schema.json` copied by name: a property the model doesn't list is
// lost, and the round-trip test over every library feat says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { FeatCategory, FeatStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import FeatSheet, { FeatMargin } from './feat-sheet.tsx';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';
import { each, pick } from '#site/lib/create/pick.ts';
import { sayText } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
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

/** The level a category's feats need, for the categories that need one. */
export const CATEGORY_LEVEL: Partial<Record<FeatCategory, number>> = { general: 4, 'epic-boon': 19 };

/** The prerequisite a Fighting Style feat prints. */
export const FIGHTING_STYLE_PREREQUISITE = 'Fighting Style Feature';

/** The highest score a category's ability score increase raises one to, for the categories that give one. */
export const INCREASE_MAX: Partial<Record<FeatCategory, number>> = { general: 20, 'epic-boon': 30 };

/**
 * `stats` in another category, with that category's level, and the Fighting Style prerequisite, while the author
 * hasn't set their own: none, or the one the old category gave.
 */
export function inCategory(stats: FeatStats, category: FeatCategory): FeatStats {
  const next: FeatStats = { ...stats, category };
  if (stats.level === undefined || stats.level === CATEGORY_LEVEL[stats.category]) {
    const level = CATEGORY_LEVEL[category];
    if (level === undefined) delete next.level;
    else next.level = level;
  }
  if (category === 'fighting-style' && !stats.prerequisite) next.prerequisite = FIGHTING_STYLE_PREREQUISITE;
  else if (category !== 'fighting-style' && stats.category === 'fighting-style' && stats.prerequisite === FIGHTING_STYLE_PREREQUISITE) delete next.prerequisite;
  return next;
}

/** Whether a General feat or an Epic Boon has yet to raise an ability score, in its words or its Rules data. */
export function lacksIncrease(stats: FeatStats): boolean {
  if (INCREASE_MAX[stats.category] === undefined) return false;
  const words = JSON.stringify(stats.benefits ?? stats.text ?? '');
  return !/ability score|increase (?:your|one|two)[^.]* by \d/i.test(words) && !stats.modifiers?.some((modifier) => modifier.kind === 'ability-bonus');
}

/** `stats` with the increase as its first benefit and in its Rules data. What was written as one text stays, as a benefit to name. */
export function withIncrease(stats: FeatStats): FeatStats {
  const max = INCREASE_MAX[stats.category]!;
  const increase = { name: sayText('feat.increaseName'), text: sayText('feat.increase', { max: String(max) }) };
  const { text, benefits = text ? [{ name: '', text }] : [], ...rest } = stats;
  return { ...rest, benefits: [increase, ...benefits], modifiers: [...(stats.modifiers ?? []), { kind: 'ability-bonus', total: 1, max }] };
}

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
