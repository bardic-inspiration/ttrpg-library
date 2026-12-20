// The subclass create form (docs/site/create.md#the-subclass-form). The draft's `stats` is the subclass's stored stats, every
// property of `subclass.schema.json` copied by name, and its `components['class-feature']` holds each feature's draft
// (`forms/class-feature.ts`). The form reads its class from the library, for the level track and the class's subclass levels.
import type { SubclassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { featureControlOf } from '#site/components/create/page/FeatureCard.tsx';
import type { Entry } from '#site/lib/data/library.ts';
import { classFeatureComponent, featureRefs, type ClassFeatureDraft } from './class-feature.ts';
import { prune } from './creature.ts';
import SubclassSheet from './subclass-sheet.tsx';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';

/** Every property of the subclass's stats, as `subclass.schema.json` lists them. */
export const SUBCLASS_FIELDS = ['class', 'tagline', 'text', 'features'] as const;

/** Every property of a ref (`ClassRef`, `ClassFeatureRef`), as `common.schema.json` lists them. */
const REF_FIELDS = ['ref'] as const;

/** The entry-level fields the subclass form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

/** A class ref the schema takes. */
const CLASS_REF = /^class\/[a-z0-9]+(-[a-z0-9]+)*$/;

/** A new subclass's stats: no class chosen yet, no features yet. */
export const blankSubclass = (): SubclassStats => ({
  class: { ref: '' },
  tagline: '',
  text: '',
  features: [],
});

const pickRef = (value: unknown): { ref: string } => {
  const source = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(REF_FIELDS.filter((key) => key in source).map((key) => [key, source[key]])) as { ref: string };
};

export function toDraft(entry: Entry): Draft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    SUBCLASS_FIELDS.filter((key) => key in source).map((key) => {
      if (key === 'class') return [key, pickRef(source[key])];
      if (key === 'features') return [key, Array.isArray(source[key]) ? (source[key] as unknown[]).map(pickRef) : []];
      return [key, structuredClone(source[key])];
    }),
  ) as unknown as SubclassStats;
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  const raw = (draft.stats ?? blankSubclass()) as SubclassStats;
  const stats = (prune(raw) ?? {}) as Record<string, unknown>;
  // Keep the required properties even while empty, so the schema names what's missing.
  stats.class = { ref: raw.class?.ref ?? '' };
  stats.tagline = raw.tagline ?? '';
  stats.text = raw.text ?? '';
  const features = draft.components?.['class-feature'] as ClassFeatureDraft[] | undefined;
  stats.features = features !== undefined ? featureRefs(features, meta.id) : Array.isArray(raw.features) ? raw.features : [];
  return {
    ...draft.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: meta.type,
    id: meta.id,
    name: draft.name,
    summary: draft.summary,
    ...(draft.description !== undefined && draft.description !== '' && { description: draft.description }),
    stats,
    meta: meta.meta,
  };
}

/** The library entry the form reads: the subclass's class, once one is chosen. */
export function links(draft: Draft): string[] {
  const ref = (draft.stats as Partial<SubclassStats> | undefined)?.class?.ref;
  return ref && CLASS_REF.test(ref) ? [ref] : [];
}

/** The control path a subclass problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const feature = /^stats\.features\[(\d+)\]/.exec(message);
  if (feature) return `features.${feature[1]}`;
  if (/^stats\.features\b/.test(message)) return 'features';
  const statField = /^stats\.(class|tagline|text)\b/.exec(message);
  if (statField) return statField[1];
  const own = /^(name|summary|description|author)\b/.exec(message);
  if (own) return own[1];
  return featureControlOf(message);
}

/** The feature component whose editor card is open, for Copy JSON. */
export function componentAt(open: string, components: readonly Entry[]): Entry | undefined {
  const match = /^features\.(\d+)$/.exec(open);
  if (!match) return undefined;
  return components.filter((c) => c.type === 'class-feature')[Number(match[1])];
}

const module: PageFormModule = {
  layout: 'page',
  blank: () => ({
    name: '',
    summary: '',
    stats: blankSubclass(),
    rest: {},
    components: { 'class-feature': [] },
  }),
  toDraft,
  toEntry,
  components: [classFeatureComponent],
  componentAt,
  controlOf,
  links,
  Sheet: SubclassSheet,
};

export default module;
