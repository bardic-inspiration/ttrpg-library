// The species create form (docs/site/create.md#the-species-form). The draft's `stats` is the species' stored
// stats, every property of `species.schema.json` copied by name, and its `components['species-trait']` holds
// each trait's draft, every property of `species-trait.schema.json` copied by name.
import type { SpeciesStats, SpeciesTraitStats } from '#rulesets/dnd-5e-2024/types.ts';
import { componentId, newPartId } from '#site/lib/create/components.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { prune } from './creature.ts';
import SpeciesSheet from './species-sheet.tsx';
import type { ComponentSpec, Draft, DraftMeta, PageFormModule } from './types.ts';

/** Every property of the species' stats, as `species.schema.json` lists them. */
export const SPECIES_FIELDS = [
  'creatureType',
  'sizes',
  'speed',
  'traits',
  'intro',
] as const;

/** Every property of one size entry, as `species.schema.json` lists them. */
export const SPECIES_SIZE_FIELDS = ['size', 'height'] as const;

/** Every property of one trait ref, as `species.schema.json` lists them. */
export const SPECIES_TRAIT_REF_FIELDS = ['ref'] as const;

/** Every property of one species trait's stats, as `species-trait.schema.json` lists them. */
export const SPECIES_TRAIT_FIELDS = ['text', 'modifiers', 'grants'] as const;

/** The entry-level fields the species form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

/** The entry-level fields a species-trait component edits through its own draft fields. */
const TRAIT_OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'stats']);

/** One species-trait component as edited inside a species draft. */
export interface SpeciesTraitDraft {
  /** Existing id when opened from a library entry or saved draft; `assignIds` recomputes it from the parent. */
  id?: string;
  name: string;
  stats: SpeciesTraitStats;
  rest: Record<string, unknown>;
}

/** A new species' stats: Humanoid, one Medium size, 30 ft. speed, no traits yet. */
export const blankSpecies = (): SpeciesStats => ({
  creatureType: 'humanoid',
  sizes: [{ size: 'medium', height: '' }],
  speed: 30,
  traits: [],
});

/** A new blank species-trait component draft. */
export const blankTrait = (): SpeciesTraitDraft => ({
  id: newPartId(),
  name: '',
  stats: { text: '' },
  rest: {},
});

function pickSizes(value: unknown): SpeciesStats['sizes'] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const source = (item ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
      SPECIES_SIZE_FIELDS.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]),
    ) as SpeciesStats['sizes'][number];
  });
}

function pickTraitRefs(value: unknown): SpeciesStats['traits'] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const source = (item ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
      SPECIES_TRAIT_REF_FIELDS.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]),
    ) as unknown as SpeciesStats['traits'][number];
  });
}

function traitToDraft(entry: Entry): SpeciesTraitDraft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    SPECIES_TRAIT_FIELDS.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]),
  ) as unknown as SpeciesTraitStats;
  return {
    id: entry.id,
    name: entry.name,
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !TRAIT_OWN.has(key))),
  };
}

function traitToEntry(trait: SpeciesTraitDraft, meta: DraftMeta): Entry {
  const raw = (trait.stats ?? { text: '' }) as SpeciesTraitStats;
  const stats = (prune(raw) ?? {}) as Record<string, unknown>;
  if (stats.text === undefined) stats.text = raw.text ?? '';
  const id = trait.id || componentId(meta.id, trait.name);
  return {
    ...trait.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: 'species-trait',
    id,
    name: trait.name,
    stats,
    meta: meta.meta,
  } as Entry;
}

export const speciesTraitComponent: ComponentSpec<SpeciesTraitDraft> = {
  type: 'species-trait',
  toDraft: (entries) => entries.map(traitToDraft),
  toEntries: (drafts, meta) => drafts.map((d) => traitToEntry(d, meta)),
};

export function toDraft(entry: Entry): Draft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    SPECIES_FIELDS.filter((key) => key in source).map((key) => {
      if (key === 'sizes') return [key, pickSizes(source[key])];
      if (key === 'traits') return [key, pickTraitRefs(source[key])];
      return [key, structuredClone(source[key])];
    }),
  ) as unknown as SpeciesStats;
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  const raw = (draft.stats ?? blankSpecies()) as SpeciesStats;
  const stats = (prune(raw) ?? {}) as Record<string, unknown>;
  // Keep `sizes` entries even when `height` is still empty so the schema flags the missing height.
  if (Array.isArray(raw.sizes)) {
    stats.sizes = raw.sizes.map((s) => ({ size: s.size, height: s.height ?? '' }));
  }
  const traitDrafts = draft.components?.['species-trait'] as SpeciesTraitDraft[] | undefined;
  if (traitDrafts !== undefined) {
    stats.traits = traitDrafts.map((t) => ({ ref: `species-trait/${t.id || componentId(meta.id, t.name)}` }));
  } else if (Array.isArray(raw.traits)) {
    stats.traits = raw.traits;
  } else {
    stats.traits = [];
  }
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

/** The control path a species problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const sizeField = /^stats\.sizes\[(\d+)\]\.(size|height)\b/.exec(message);
  if (sizeField) return `sizes.${sizeField[1]}.${sizeField[2]}`;
  const size = /^stats\.sizes\[(\d+)\]\b/.exec(message);
  if (size) return `sizes.${size[1]}`;
  if (/^stats\.sizes\b/.test(message)) return 'sizes';
  const traitRef = /^stats\.traits\[(\d+)\]\b/.exec(message);
  if (traitRef) return `traits.${traitRef[1]}`;
  if (/^stats\.traits\b/.test(message)) return 'traits';
  const statField = /^stats\.(creatureType|speed|intro)\b/.exec(message);
  if (statField) return statField[1];
  const own = /^(name|summary|description|author)\b/.exec(message);
  if (own) return own[1];
  // Component problem: `<trait name or id>: <issue message>`
  const compField = /^([^:]+): (?:name|stats\.(text|modifiers|grants))\b/.exec(message);
  if (compField) {
    const label = compField[1]!.trim();
    const field = compField[2] ?? 'name';
    return `trait:${label}.${field}`;
  }
  const compAny = /^([^:]+): /.exec(message);
  if (compAny && !compAny[1]!.startsWith('stats')) {
    return `trait:${compAny[1]!.trim()}`;
  }
  return undefined;
}

/** The trait component whose editor card is currently open, for Copy JSON. */
export function componentAt(open: string, components: readonly Entry[]): Entry | undefined {
  const match = /^traits\.(\d+)$/.exec(open);
  if (!match) return undefined;
  return components.filter((c) => c.type === 'species-trait')[Number(match[1])];
}

const module: PageFormModule = {
  layout: 'page',
  blank: () => ({
    name: '',
    summary: '',
    stats: blankSpecies(),
    rest: {},
    components: { 'species-trait': [] },
  }),
  toDraft,
  toEntry,
  components: [speciesTraitComponent],
  componentAt,
  controlOf,
  Sheet: SpeciesSheet,
};

export default module;
