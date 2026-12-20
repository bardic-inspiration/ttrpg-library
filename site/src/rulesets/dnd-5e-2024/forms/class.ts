// The class create form (docs/site/create.md#the-class-form). The draft's `stats` is the class's stored stats, every property of
// `class.schema.json` copied by name, and its `components['class-feature']` holds each feature's draft (`forms/class-feature.ts`).
// Option lists and their class-option components pass through unedited for now: `optionLists` and `spells` ride in `stats` as
// they were, and `components['class-option']` holds each option entry as it came.
import type { ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { featureControlOf } from '#site/components/create/page/FeatureCard.tsx';
import type { Entry } from '#site/lib/data/library.ts';
import { pickEquipment } from './background.ts';
import { classFeatureComponent, featureRefs, type ClassFeatureDraft } from './class-feature.ts';
import ClassSheet, { ClassMargin } from './class-sheet.tsx';
import { prune } from './creature.ts';
import type { ComponentSpec, Draft, DraftMeta, PageFormModule } from './types.ts';

/** Every property of the class's stats, as `class.schema.json` lists them, in its order. */
export const CLASS_FIELDS = [
  'primaryAbility',
  'hitDie',
  'savingThrows',
  'skills',
  'weapons',
  'tools',
  'armor',
  'equipment',
  'multiclass',
  'features',
  'subclassLevels',
  'columns',
  'spellcasting',
  'optionLists',
  'grants',
  'training',
  'spells',
] as const;

/** Every property of `stats.primaryAbility`, as `class.schema.json` lists them. */
export const PRIMARY_ABILITY_FIELDS = ['abilities', 'join'] as const;

/** Every property of `stats.skills`, as `class.schema.json` lists them. */
export const SKILLS_FIELDS = ['choose', 'from'] as const;

/** Every property of one table column, as `class.schema.json` lists them. */
export const COLUMN_FIELDS = ['name', 'values'] as const;

/** Every property of `stats.spellcasting`, as `class.schema.json` lists them. */
export const SPELLCASTING_FIELDS = ['ability', 'progression', 'cantrips', 'prepared'] as const;

/** Every property of a ref (`ClassFeatureRef`), as `common.schema.json` lists them. */
const REF_FIELDS = ['ref'] as const;

/** The stats properties the schema requires: kept while empty, so the schema names what's missing. */
const REQUIRED = new Set<string>(['primaryAbility', 'hitDie', 'savingThrows', 'skills', 'weapons', 'armor', 'equipment', 'multiclass', 'features', 'subclassLevels', 'training']);

/** The entry-level fields the class form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

/** The levels of a class's table. */
export const LEVELS = 20;

/** A new table column: its name and a dash at every level. */
export const blankColumn = (name = ''): NonNullable<ClassStats['columns']>[number] => ({ name, values: Array.from({ length: LEVELS }, () => '—') });

/** A new class's stats: the required properties, empty, at a d8 hit die and a level 3 subclass. */
export const blankClass = (): ClassStats => ({
  primaryAbility: { abilities: [] },
  hitDie: 'd8',
  savingThrows: [],
  skills: { choose: 2 },
  weapons: '',
  armor: '',
  equipment: [{ items: [] }, { gp: 50 }],
  multiclass: '',
  features: [],
  subclassLevels: [3],
  training: { start: {} },
});

/** A new spellcasting: Intelligence, a full caster, preparing as many spells as a full caster's table starts at. */
export const blankSpellcasting = (): NonNullable<ClassStats['spellcasting']> => ({
  ability: 'int',
  progression: 'full',
  prepared: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22],
});

const pick = <T>(value: unknown, fields: readonly string[]): T | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(fields.filter((key) => key in source).map((key) => [key, structuredClone(source[key])])) as T;
};

export function toDraft(entry: Entry): Draft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    CLASS_FIELDS.filter((key) => key in source).map((key) => {
      const value = source[key];
      if (key === 'primaryAbility') return [key, pick(value, PRIMARY_ABILITY_FIELDS)];
      if (key === 'skills') return [key, pick(value, SKILLS_FIELDS)];
      if (key === 'equipment') return [key, pickEquipment(value)];
      if (key === 'features') return [key, Array.isArray(value) ? value.map((ref) => pick(ref, REF_FIELDS)) : []];
      if (key === 'columns') return [key, Array.isArray(value) ? value.map((column) => pick(column, COLUMN_FIELDS)) : value];
      if (key === 'spellcasting') return [key, pick(value, SPELLCASTING_FIELDS)];
      return [key, structuredClone(value)];
    }),
  ) as unknown as ClassStats;
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

/** A column as saved: its name and every cell, an emptied cell kept in place as "" so the next ones don't shift a level. */
const saveColumn = (column: Partial<NonNullable<ClassStats['columns']>[number]>) => ({
  name: column.name ?? '',
  values: (column.values ?? []).map((value) => value ?? ''),
});

/** Spellcasting as saved: its ability, progression, and per-level counts, in the schema's order. */
const saveSpellcasting = (spellcasting: Partial<NonNullable<ClassStats['spellcasting']>>) => ({
  ...(spellcasting.ability !== undefined && { ability: spellcasting.ability }),
  ...(spellcasting.progression !== undefined && { progression: spellcasting.progression }),
  ...(spellcasting.cantrips !== undefined && { cantrips: [...spellcasting.cantrips] }),
  prepared: [...(spellcasting.prepared ?? [])],
});

/** One stats property as saved, or undefined to leave it out. */
function saveField(key: (typeof CLASS_FIELDS)[number], raw: Partial<ClassStats>, features: ClassFeatureDraft[] | undefined, parentId: string): unknown {
  switch (key) {
    case 'primaryAbility': {
      const abilities = [...(raw.primaryAbility?.abilities ?? [])];
      const join = raw.primaryAbility?.join;
      // The schema takes `join` with two or more abilities, and only then.
      return { abilities, ...(abilities.length > 1 && { join: join ?? 'or' }) };
    }
    case 'skills': {
      const from = raw.skills?.from;
      return { choose: raw.skills?.choose ?? 1, ...(from && from.length > 0 && { from: [...from] }) };
    }
    case 'features':
      return features !== undefined ? featureRefs(features, parentId) : (raw.features ?? []);
    case 'columns':
      return raw.columns && raw.columns.length > 0 ? raw.columns.map(saveColumn) : undefined;
    case 'spellcasting':
      return raw.spellcasting ? saveSpellcasting(raw.spellcasting) : undefined;
    case 'training': {
      const start = prune(raw.training?.start) ?? {};
      const multiclass = prune(raw.training?.multiclass);
      return { start, ...(multiclass !== undefined && { multiclass }) };
    }
    default: {
      const kept = prune(raw[key]);
      if (kept !== undefined || !REQUIRED.has(key)) return kept;
      return key === 'equipment' || key === 'savingThrows' || key === 'subclassLevels' ? [] : (raw[key] ?? '');
    }
  }
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  const raw = (draft.stats ?? blankClass()) as Partial<ClassStats>;
  const features = draft.components?.['class-feature'] as ClassFeatureDraft[] | undefined;
  const stats = Object.fromEntries(
    CLASS_FIELDS.flatMap((key) => {
      const value = saveField(key, raw, features, meta.id);
      return value === undefined ? [] : [[key, value]];
    }),
  );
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

/**
 * The class-option components, carried through as they came until the form edits option lists: each draft is the option's
 * entry, and saving takes the parent's ruleset, author, and meta (the parent's id and source come from `assignIds`).
 */
export const classOptionPassThrough: ComponentSpec<Entry> = {
  type: 'class-option',
  toDraft: (entries) => entries.map((entry) => structuredClone(entry)),
  toEntries: (drafts, meta) => drafts.map((entry) => ({ ...structuredClone(entry), ruleset: meta.ruleset, author: meta.author, meta: meta.meta })),
};

/** The library entries the class form reads beyond its own components: none, so the ruleset's link checks run on the draft's set. */
export const links = (): string[] => [];

/** The control path a class problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const feature = /^stats\.features\[(\d+)\]/.exec(message);
  if (feature) return `features.${feature[1]}`;
  if (/^stats\.features\b/.test(message)) return 'features';

  const cell = /^stats\.columns\[(\d+)\]\.values\[(\d+)\]/.exec(message);
  if (cell) return `columns.${cell[1]}.values.${cell[2]}`;
  const columnName = /^stats\.columns\[(\d+)\]\.name\b/.exec(message);
  if (columnName) return `columns.${columnName[1]}.name`;
  const column = /^stats\.columns\[(\d+)\]/.exec(message);
  if (column) return `columns.${column[1]}.heading`;
  if (/^stats\.columns\b/.test(message)) return 'columns';

  const count = /^stats\.spellcasting\.(cantrips|prepared)\[(\d+)\]/.exec(message);
  if (count) return `spellcasting.${count[1]}.${count[2]}`;
  if (/^stats\.spellcasting\.cantrips\b/.test(message)) return 'spellcasting.cantrips';
  if (/^stats\.spellcasting\.prepared\b/.test(message)) return 'spellcasting.prepared.0';
  const casting = /^stats\.spellcasting\.(ability|progression)\b/.exec(message);
  if (casting) return `spellcasting.${casting[1]}`;
  if (/^stats\.spellcasting\b/.test(message)) return 'spellcasting.card';

  if (/^stats\.primaryAbility\.join\b/.test(message)) return 'primaryAbility.join';
  if (/^stats\.primaryAbility\b/.test(message)) return 'primaryAbility';
  if (/^stats\.skills\.choose\b/.test(message)) return 'skills.choose';
  if (/^stats\.skills\b/.test(message)) return 'skills.from';

  const equipItemField = /^stats\.equipment\[(\d+)\]\.items\[(\d+)\]\.(ref|count|note)\b/.exec(message);
  if (equipItemField) return `equipment.${equipItemField[1]}.items.${equipItemField[2]}.${equipItemField[3]}`;
  const equipItem = /^stats\.equipment\[(\d+)\]\.items\[(\d+)\]/.exec(message);
  if (equipItem) return `equipment.${equipItem[1]}.items.${equipItem[2]}`;
  const equipField = /^stats\.equipment\[(\d+)\]\.(items|gp)\b/.exec(message);
  if (equipField) return `equipment.${equipField[1]}.${equipField[2]}`;
  const equip = /^stats\.equipment\[(\d+)\]/.exec(message);
  if (equip) return `equipment.${equip[1]}`;
  if (/^stats\.equipment\b/.test(message)) return 'equipment';

  const rules = /^stats\.(grants|training)\.(start|multiclass)\b/.exec(message);
  if (rules) return `${rules[1]}.${rules[2]}`;
  const rulesAny = /^stats\.(grants|training)\b/.exec(message);
  if (rulesAny) return `${rulesAny[1]}.start`;

  const statField = /^stats\.(hitDie|savingThrows|weapons|armor|tools|multiclass|subclassLevels)\b/.exec(message);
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
    stats: blankClass(),
    rest: {},
    components: { 'class-feature': [], 'class-option': [] },
  }),
  toDraft,
  toEntry,
  components: [classFeatureComponent, classOptionPassThrough],
  componentAt,
  controlOf,
  links,
  Sheet: ClassSheet,
  margin: ClassMargin,
};

export default module;
