// The class create form (docs/site/create.md#the-class-form). The draft's `stats` is the class's stored stats, every property of
// `class.schema.json` copied by name. Its `components['class-feature']` holds each feature's draft (`forms/class-feature.ts`), and
// `components['class-option']` each option's (`forms/class-option.ts`), in the order the option lists name them.
import type { Ability, ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { featureControlOf } from '#site/components/create/page/FeatureCard.tsx';
import { optionControlOf } from '#site/components/create/page/OptionCard.tsx';
import { isOfficial } from '#rulesets/module.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { pickEquipment } from './background.ts';
import { blankFeature, classFeatureComponent, featureRefs, type ClassFeatureDraft } from './class-feature.ts';
import { classOptionComponent, optionListDrafts, OPTION_LIST_FIELDS, storeOptionLists, type ClassOptionDraft } from './class-option.ts';
import { NO_TRAINING } from './class-training.ts';
import ClassSheet, { ClassMargin } from './class-sheet.tsx';
import { prune } from './creature.ts';
import { sayText, toPlain, withArticle } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';
import type { SpellRowRecord } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { MAX_LEVEL } from '#site/rulesets/dnd-5e-2024/lib/party.ts';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';
import { each, pick } from '#site/lib/create/pick.ts';
import { draftEntry, entryDraft, envelopeControl, partAt } from './envelope.ts';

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

/** Every property of a ref (`ClassFeatureRef`, `ClassOptionRef`, `SpellRef`), as `common.schema.json` lists them. */
export const REF_FIELDS = ['ref'] as const;

/** The stats properties the schema requires: kept while empty, so the schema names what's missing. */
const REQUIRED = new Set<string>(['primaryAbility', 'hitDie', 'savingThrows', 'skills', 'weapons', 'armor', 'equipment', 'multiclass', 'features', 'subclassLevels', 'training']);

/** A new table column: its name and a dash at every level. */
export const blankColumn = (name = ''): NonNullable<ClassStats['columns']>[number] => ({ name, values: Array.from({ length: MAX_LEVEL }, () => '—') });

/** The last level of the run a value starts: the levels after `at` that hold the same. */
export function runEnd(values: readonly unknown[], at: number): number {
  let end = at;
  while (end + 1 < values.length && values[end + 1] === values[at]) end++;
  return end;
}

/** `values` with `value` from `at` through `end`: what a level gains, it keeps until the next change. */
export const setRun = <T>(values: readonly T[], at: number, end: number, value: T): T[] => values.map((now, i) => (i >= at && i <= end ? value : now));

/**
 * Level 1's cantrips set to `value` through `end`, with each later level that had fewer raised to it, so a count never
 * falls because level 1 was filled in.
 */
export const setFirstCantrips = (values: readonly number[], end: number, value: number): number[] =>
  setRun(values, 0, end, value).map((now) => Math.max(now, value));

/** A new class's stats: the required properties, empty, at a d8 hit die, no armor training, and a level 3 subclass. */
export const blankClass = (): ClassStats => ({
  primaryAbility: { abilities: [] },
  hitDie: 'd8',
  savingThrows: [],
  skills: { choose: 2 },
  weapons: '',
  armor: NO_TRAINING,
  equipment: [{ items: [] }, { gp: 50 }],
  multiclass: '',
  features: [],
  subclassLevels: [3],
  training: { start: {} },
});

/** The class's "<Class> Subclass" feature at `level`, worded as the SRD words every class's. */
export const blankSubclassFeature = (className: string, level: number): ClassFeatureDraft => {
  const name = className || 'Class';
  return {
    ...blankFeature(level),
    name: `${name} Subclass`,
    stats: {
      levels: [level],
      text: `You gain ${toPlain(withArticle(name))} subclass of your choice. A subclass is a specialization that grants you features at certain ${name} levels. For the rest of your career, you gain each of your subclass's features that are of your ${name} level or lower.`,
    },
  };
};

/** The feat categories any level's feat choice takes. */
const FEAT_CHOICE = ['origin', 'general'] as const;

/** The feature every class gains at these levels, and what a character picks with it. */
export const blankAsiFeature = (): ClassFeatureDraft => ({
  ...blankFeature(4),
  name: sayText('class.asiName'),
  stats: {
    levels: [4, 8, 12, 16],
    text: sayText('class.asiText', { feat: '{ref:feat/ability-score-improvement}' }),
    grants: [{ kind: 'feat', categories: [...FEAT_CHOICE] }],
  },
});

/** The feature every class gains at level 19. */
export const blankBoonFeature = (): ClassFeatureDraft => ({
  ...blankFeature(19),
  name: sayText('class.boonName'),
  stats: {
    levels: [19],
    text: sayText('class.boonText', { feat: '{ref:feat/boon-of-combat-prowess}' }),
    grants: [{ kind: 'feat', categories: ['epic-boon', ...FEAT_CHOICE] }],
  },
});

/** Whether spells are cast with `ability`: a mental one. */
const casts = (ability: Ability) => ability === 'int' || ability === 'wis' || ability === 'cha';

/** A new spellcasting: the first of `primary` that casts, else Intelligence, a full caster, preparing as many spells as a full caster's table starts at. */
export const blankSpellcasting = (primary: readonly Ability[] = []): NonNullable<ClassStats['spellcasting']> => ({
  ability: primary.find(casts) ?? 'int',
  progression: 'full',
  prepared: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22],
});

function pickOptionLists(value: unknown): ClassStats['optionLists'] {
  const lists = each<NonNullable<ClassStats['optionLists']>[number]>(value, OPTION_LIST_FIELDS);
  if (Array.isArray(lists)) for (const list of lists) if ('options' in list) list.options = each(list.options, REF_FIELDS);
  return lists;
}

export function toDraft(entry: Entry): Draft {
  const stats = pick<ClassStats>(entry.stats, CLASS_FIELDS);
  if ('primaryAbility' in stats) stats.primaryAbility = pick(stats.primaryAbility, PRIMARY_ABILITY_FIELDS);
  if ('skills' in stats) stats.skills = pick(stats.skills, SKILLS_FIELDS);
  if ('equipment' in stats) stats.equipment = pickEquipment(stats.equipment);
  if ('features' in stats) stats.features = each(stats.features, REF_FIELDS);
  if ('columns' in stats) stats.columns = each(stats.columns, COLUMN_FIELDS);
  if ('spellcasting' in stats) stats.spellcasting = pick(stats.spellcasting, SPELLCASTING_FIELDS);
  if ('optionLists' in stats) stats.optionLists = pickOptionLists(stats.optionLists);
  if ('spells' in stats) stats.spells = each(stats.spells, REF_FIELDS);
  return entryDraft(entry, stats);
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
function saveField(
  key: (typeof CLASS_FIELDS)[number],
  raw: Partial<ClassStats>,
  features: ClassFeatureDraft[] | undefined,
  options: ClassOptionDraft[] | undefined,
  parentId: string,
): unknown {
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
    case 'optionLists': {
      const lists = raw.optionLists ?? [];
      if (lists.length === 0) return undefined;
      if (options === undefined) return lists;
      return storeOptionLists(optionListDrafts(lists, options), parentId).optionLists;
    }
    case 'spells': {
      const refs = [...new Set((raw.spells ?? []).map((spell) => spell.ref))];
      return refs.length > 0 ? refs.map((ref) => ({ ref })) : undefined;
    }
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
  const options = draft.components?.['class-option'] as ClassOptionDraft[] | undefined;
  const stats = Object.fromEntries(
    CLASS_FIELDS.flatMap((key) => {
      const value = saveField(key, raw, features, options, meta.id);
      return value === undefined ? [] : [[key, value]];
    }),
  );
  return draftEntry(draft, meta, stats);
}

/** The build output the class form reads: every library spell as its spell list's row, for the spell list. */
export const SPELL_ROWS = 'spell-rows.json';

/** The spell rows the page loaded, or none while they load. */
export const spellRowsOf = (data: Readonly<Record<string, unknown>> | undefined): SpellRowRecord[] => (data?.[SPELL_ROWS] as SpellRowRecord[] | undefined) ?? [];

/**
 * The spells whose own `classes` name `classRef`, as the class's page lists them: an official class's list holds official spells
 * only (`deriveClassLinked`), and any other class's every spell.
 */
export const spellsNaming = (rows: readonly SpellRowRecord[], classRef: string, official: boolean): SpellRowRecord[] =>
  rows.filter((row) => row.classes.includes(classRef) && (!official || row.official));

/**
 * A copy of a class (`?from=`) starts its `spells` with every spell whose `classes` names the original, beside the ones the
 * original lists itself, so the copy's list prints as the original's does: the copy has a new id, which no spell names.
 */
export function copy(draft: Draft, original: Entry, data: Readonly<Record<string, unknown>>): Draft {
  const stats = draft.stats as ClassStats;
  const named = spellsNaming(spellRowsOf(data), `class/${original.id}`, isOfficial(original)).map((row) => `spell/${row.id}`);
  const refs = [...new Set([...(stats.spells ?? []).map((spell) => spell.ref), ...named])];
  if (refs.length === 0) return draft;
  return { ...draft, stats: { ...stats, spells: refs.map((ref) => ({ ref })) } };
}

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

  const optionRef = /^stats\.optionLists\[(\d+)\]\.options\[(\d+)\]/.exec(message);
  if (optionRef) return `optionLists.${optionRef[1]}.options.${optionRef[2]}`;
  const listPart = /^stats\.optionLists\[(\d+)\]\.(name|text|options)\b/.exec(message);
  if (listPart) return `optionLists.${listPart[1]}.${listPart[2]}`;
  const list = /^stats\.optionLists\[(\d+)\]/.exec(message);
  if (list) return `optionLists.${list[1]}.name`;
  if (/^stats\.optionLists\b/.test(message)) return 'optionLists.0.name';
  if (/^stats\.spells\b/.test(message)) return 'spells';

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

  const grants = /^stats\.grants(?:\.(start|multiclass))?\b/.exec(message);
  if (grants) return `grants.${grants[1] ?? 'start'}`;
  if (/^stats\.training\.multiclass\b/.test(message)) return 'training.multiclass';
  // The starting class's training is the sheet's armor and weapons.
  if (/^stats\.training\.start\.weapons\b/.test(message)) return 'weapons';
  if (/^stats\.training\b/.test(message)) return 'armor';

  const statField = /^stats\.(hitDie|savingThrows|weapons|armor|tools|multiclass|subclassLevels)\b/.exec(message);
  if (statField) return statField[1];
  return envelopeControl(message) ?? optionControlOf(message) ?? featureControlOf(message);
}

/** The feature or option component whose editor card is open, for Copy JSON; an option is found through the class's lists. */
export function componentAt(open: string, components: readonly Entry[], entry?: Entry): Entry | undefined {
  const feature = partAt('features', 'class-feature')(open, components);
  if (feature) return feature;
  const option = /^optionLists\.(\d+)\.options\.(\d+)$/.exec(open);
  if (!option) return undefined;
  const lists = ((entry?.stats ?? {}) as Partial<ClassStats>).optionLists ?? [];
  const before = lists.slice(0, Number(option[1])).reduce((sum, list) => sum + list.options.length, 0);
  return components.filter((c) => c.type === 'class-option')[before + Number(option[2])];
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
  components: [classFeatureComponent, classOptionComponent],
  data: [SPELL_ROWS],
  copy,
  componentAt,
  controlOf,
  links,
  own: (draft) => {
    const { optionLists = [], columns = [] } = (draft.stats ?? {}) as Partial<ClassStats>;
    return { list: optionLists.map((list) => list.name).filter(Boolean), column: columns.map((column) => column.name).filter(Boolean) };
  },
  Sheet: ClassSheet,
  marginPanels: [{ id: 'rules', title: 'Rules data', Panel: ClassMargin }],
};

export default module;
