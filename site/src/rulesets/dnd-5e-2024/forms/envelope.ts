// What every create form does the same way (docs/site/create.md#form-modules): an entry's own fields, and a component's,
// read into a draft and written back around the stats, which each form reads and writes itself.
import { componentId } from '#site/lib/create/components.ts';
import { pick } from '#site/lib/create/pick.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { Draft, DraftMeta, PartDraft } from './types.ts';

/** The fields of the envelope that a draft doesn't carry in `rest`. */
const OWN = ['ruleset', 'type', 'id', 'author', 'meta', 'name', 'stats'];
const ENTRY_OWN = new Set([...OWN, 'summary', 'description']);
const PART_OWN = new Set(OWN);

const restOf = (entry: Entry, own: ReadonlySet<string>): Record<string, unknown> => Object.fromEntries(Object.entries(entry).filter(([key]) => !own.has(key)));

/** `entry` opened as a draft around `stats`. */
export const entryDraft = (entry: Entry, stats: unknown): Draft => ({
  name: entry.name,
  summary: entry.summary,
  ...(entry.description !== undefined && { description: entry.description }),
  stats,
  rest: restOf(entry, ENTRY_OWN),
});

/** `draft` written back as an entry around `stats`. */
export const draftEntry = (draft: Draft, meta: DraftMeta, stats: unknown): Entry => ({
  ...draft.rest,
  ruleset: meta.ruleset,
  author: meta.author,
  type: meta.type,
  id: meta.id,
  name: draft.name,
  summary: draft.summary,
  ...(draft.description !== undefined && draft.description !== '' && { description: draft.description }),
  stats: stats as Entry['stats'],
  meta: meta.meta,
});

/** A parent's components opened as drafts, each with the stats `fields` names. */
export const partDrafts = <S>(entries: readonly Entry[], fields: readonly string[]): PartDraft<S>[] =>
  entries.map((entry) => ({ id: entry.id, name: entry.name, stats: pick<S>(entry.stats, fields), rest: restOf(entry, PART_OWN) }));

/** The drafts written back as `type` components of the parent `meta` names, each around what `stats` gives. */
export const partEntries = <S>(type: string, parts: readonly PartDraft<S>[], meta: DraftMeta, stats: (part: PartDraft<S>) => unknown): Entry[] =>
  parts.map(
    (part) =>
      ({
        ...part.rest,
        ruleset: meta.ruleset,
        author: meta.author,
        type,
        id: part.id || componentId(meta.id, part.name),
        name: part.name,
        stats: stats(part),
        meta: meta.meta,
      }) as Entry,
  );

/** The control of an entry's own field that a problem's message concerns: where every form's `controlOf` ends. */
export const envelopeControl = (message: string): string | undefined => /^(name|summary|description|author)\b/.exec(message)?.[1];

/** A form's `componentAt` for a list of parts: the component of `type` whose card is open at `<path>.<n>`, for Copy JSON. */
export const partAt = (path: string, type: string) => (open: string, components: readonly Entry[]): Entry | undefined => {
  const index = open.startsWith(`${path}.`) ? open.slice(path.length + 1) : '';
  return /^\d+$/.test(index) ? components.filter((c) => c.type === type)[Number(index)] : undefined;
};
