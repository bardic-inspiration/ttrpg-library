// The class-feature component as a class or subclass draft edits it (docs/site/create.md#the-subclass-form): each feature's
// draft copies every property of `class-feature.schema.json` by name. The subclass form owns these now; the class form reuses them.
import type { ClassFeatureStats, FeatureLevel } from '#rulesets/dnd-5e-2024/types.ts';
import { componentId, newPartId, partLabel } from '#site/lib/create/components.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { prune } from './creature.ts';
import type { ComponentSpec, DraftMeta } from './types.ts';

/** Every property of one class feature's stats, as `class-feature.schema.json` lists them. */
export const CLASS_FEATURE_FIELDS = ['levels', 'text', 'modifiers', 'grants'] as const;

/** The entry-level fields a class-feature component edits through its own draft fields. */
const FEATURE_OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'stats']);

/** One class-feature component as edited inside a class or subclass draft. */
export interface ClassFeatureDraft {
  /** Existing id when opened from a library entry or saved draft; `assignIds` recomputes it from the parent. */
  id?: string;
  name: string;
  stats: ClassFeatureStats;
  rest: Record<string, unknown>;
}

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

/** The level a feature is described at: its first. */
export const firstLevel = (feature: ClassFeatureDraft): number | undefined => {
  const first = feature.stats.levels?.[0];
  return first === undefined ? undefined : levelNumber(first);
};

function featureToDraft(entry: Entry): ClassFeatureDraft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    CLASS_FEATURE_FIELDS.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]),
  ) as unknown as ClassFeatureStats;
  return {
    id: entry.id,
    name: entry.name,
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !FEATURE_OWN.has(key))),
  };
}

function featureToEntry(feature: ClassFeatureDraft, meta: DraftMeta): Entry {
  const raw = (feature.stats ?? { levels: [], text: '' }) as ClassFeatureStats;
  const stats = (prune(raw) ?? {}) as Record<string, unknown>;
  // Keep the required properties even while empty, so the schema names what's missing.
  stats.levels = Array.isArray(raw.levels) ? structuredClone(raw.levels) : [];
  if (stats.text === undefined) stats.text = raw.text ?? '';
  const id = feature.id || componentId(meta.id, feature.name);
  return {
    ...feature.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: 'class-feature',
    id,
    name: feature.name,
    stats,
    meta: meta.meta,
  } as Entry;
}

/** The class-feature components a class or subclass owns. */
export const classFeatureComponent: ComponentSpec<ClassFeatureDraft> = {
  type: 'class-feature',
  toDraft: (entries) => entries.map(featureToDraft),
  toEntries: (drafts, meta) => drafts.map((d) => featureToEntry(d, meta)),
};

/** The parent's `{ ref }` list for its feature drafts, before `assignIds` settles the ids. */
export const featureRefs = (features: readonly ClassFeatureDraft[], parentId: string): { ref: string }[] =>
  features.map((f) => ({ ref: `class-feature/${f.id || componentId(parentId, f.name)}` }));
