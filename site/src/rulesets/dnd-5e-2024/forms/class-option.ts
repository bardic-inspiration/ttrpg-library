// The class-option component as a class draft edits it (docs/site/create.md#the-class-form): each option's draft copies every
// property of `class-option.schema.json` by name. The class's `optionLists` hold each list's heading and intro and its options'
// refs; the drafts ride in `components['class-option']` as one list, in the order the option lists name them.
import type { ClassOptionStats, ClassStats } from '#rulesets/dnd-5e-2024/types.ts';
import { componentId, newPartId } from '#site/lib/create/components.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { ComponentSpec, DraftMeta } from './types.ts';

/** Every property of one class option's stats, as `class-option.schema.json` lists them, in its order. */
export const CLASS_OPTION_FIELDS = ['prerequisite', 'cost', 'text', 'repeatable'] as const;

/** Every property of one option list, as `class.schema.json` lists them. */
export const OPTION_LIST_FIELDS = ['name', 'text', 'options'] as const;

/** The entry-level fields a class-option component edits through its own draft fields. */
const OPTION_OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'stats']);

/** One class-option component as edited inside a class draft. */
export interface ClassOptionDraft {
  /** Existing id when opened from a library entry or saved draft; `assignIds` recomputes it from the parent. */
  id?: string;
  name: string;
  stats: ClassOptionStats;
  rest: Record<string, unknown>;
}

/** An option list as the sheet edits it: its heading, its intro, and its options' drafts. */
export interface OptionListDraft {
  name: string;
  text: string;
  options: ClassOptionDraft[];
}

/** A new blank class-option draft. */
export const blankOption = (): ClassOptionDraft => ({ id: newPartId(), name: '', stats: { text: '' }, rest: {} });

function optionToDraft(entry: Entry): ClassOptionDraft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    CLASS_OPTION_FIELDS.filter((key) => key in source).map((key) => [key, structuredClone(source[key])]),
  ) as unknown as ClassOptionStats;
  return {
    id: entry.id,
    name: entry.name,
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OPTION_OWN.has(key))),
  };
}

/**
 * One option's stats as saved, in the schema's order. `text` stays while empty, as the schema requires it, and so does a
 * `repeatable` turned on but not yet written, so the schema names what's missing. An emptied prerequisite or cost is dropped.
 */
function saveStats(raw: Partial<ClassOptionStats>): ClassOptionStats {
  return {
    ...(raw.prerequisite ? { prerequisite: raw.prerequisite } : {}),
    ...(raw.cost ? { cost: raw.cost } : {}),
    text: raw.text ?? '',
    ...(raw.repeatable !== undefined ? { repeatable: raw.repeatable } : {}),
  };
}

function optionToEntry(option: ClassOptionDraft, meta: DraftMeta): Entry {
  return {
    ...option.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: 'class-option',
    id: option.id || componentId(meta.id, option.name),
    name: option.name,
    stats: saveStats(option.stats ?? { text: '' }),
    meta: meta.meta,
  } as Entry;
}

/** The class-option components a class owns. */
export const classOptionComponent: ComponentSpec<ClassOptionDraft> = {
  type: 'class-option',
  toDraft: (entries) => entries.map(optionToDraft),
  toEntries: (drafts, meta) => drafts.map((d) => optionToEntry(d, meta)),
};

/** The parent's `{ ref }` list for its option drafts, before `assignIds` settles the ids. */
export const optionRefs = (options: readonly ClassOptionDraft[], parentId: string): { ref: string }[] =>
  options.map((o) => ({ ref: `class-option/${o.id || componentId(parentId, o.name)}` }));

type StoredList = Partial<NonNullable<ClassStats['optionLists']>[number]>;

/**
 * The option lists with their drafts: the drafts, in the order the lists name their options, cut into one run per list by how
 * many options each list names. The last list takes any drafts left over, so none is lost.
 */
export function optionListDrafts(lists: readonly StoredList[], options: readonly ClassOptionDraft[]): OptionListDraft[] {
  let start = 0;
  return lists.map((list, i) => {
    const end = i === lists.length - 1 ? Math.max(options.length, start) : start + (list.options?.length ?? 0);
    const run = options.slice(start, end);
    start = end;
    return { name: list.name ?? '', text: list.text ?? '', options: run };
  });
}

/** The stored option lists for `lists`, each option a ref that follows the parent id, and every option's draft in order. */
export function storeOptionLists(lists: readonly OptionListDraft[], parentId: string): { optionLists: NonNullable<ClassStats['optionLists']>; options: ClassOptionDraft[] } {
  return {
    optionLists: lists.map((list) => ({ name: list.name, text: list.text, options: optionRefs(list.options, parentId) })),
    options: lists.flatMap((list) => list.options),
  };
}
