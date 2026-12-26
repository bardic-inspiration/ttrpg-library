// The class-feature component as a class or subclass draft edits it (docs/site/create.md#the-subclass-form): each feature's
// draft copies every property of `class-feature.schema.json` by name. The subclass form owns these now; the class form reuses them.
import type { ClassFeatureStats, FeatureLevel } from '#rulesets/dnd-5e-2024/types.ts';
import { componentId, newPartId, partLabel } from '#site/lib/create/components.ts';
import { prune } from './creature.ts';
import type { ComponentSpec, Draft, PartDraft } from './types.ts';
import { partDrafts, partEntries } from './envelope.ts';

/** Every property of one class feature's stats, as `class-feature.schema.json` lists them. */
export const CLASS_FEATURE_FIELDS = ['levels', 'text', 'modifiers', 'grants'] as const;

/** One class-feature component as edited inside a class or subclass draft. */
export type ClassFeatureDraft = PartDraft<ClassFeatureStats>;

/** A new blank class-feature draft at `level`. */
export const blankFeature = (level = 1): ClassFeatureDraft => ({
  id: newPartId(),
  name: '',
  stats: { levels: [level], text: '' },
  rest: {},
});

/** What the form calls a feature: its name, or its place in the list while it has none. */
export const featureLabel = (feature: { name: string } | undefined, index: number): string => feature?.name || partLabel('class-feature', index);

/** A feature level's number, with or without its note. */
export const levelNumber = (level: FeatureLevel): number => (typeof level === 'number' ? level : level.level);

function featureStats(feature: ClassFeatureDraft): unknown {
  const raw = (feature.stats ?? { levels: [], text: '' }) as ClassFeatureStats;
  const stats = (prune(raw) ?? {}) as Record<string, unknown>;
  // Keep the required properties even while empty, so the schema names what's missing.
  stats.levels = Array.isArray(raw.levels) ? structuredClone(raw.levels) : [];
  if (stats.text === undefined) stats.text = raw.text ?? '';
  return stats;
}

/** The class-feature components a class or subclass owns. */
export const classFeatureComponent: ComponentSpec<ClassFeatureDraft> = {
  type: 'class-feature',
  toDraft: (entries) => partDrafts<ClassFeatureStats>(entries, CLASS_FEATURE_FIELDS),
  toEntries: (drafts, meta) => partEntries('class-feature', drafts, meta, featureStats),
};

/** The parent's `{ ref }` list for its feature drafts, before `assignIds` settles the ids. */
export const featureRefs = (features: readonly ClassFeatureDraft[], parentId: string): { ref: string }[] =>
  features.map((f) => ({ ref: `class-feature/${f.id || componentId(parentId, f.name)}` }));

/** `draft` holding `features` as its feature drafts, with `stats` naming each by its ref. */
export const withFeatures = (draft: Draft, stats: object, features: ClassFeatureDraft[], parentId: string): Draft => ({
  ...draft,
  stats: { ...stats, features: featureRefs(features, parentId) },
  components: { ...draft.components, 'class-feature': features },
});
