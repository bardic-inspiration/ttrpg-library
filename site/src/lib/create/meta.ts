// The envelope a save writes around a draft (docs/site/create.md#saving): the id from the name, the author the maker
// gave, `createdAt` on the first save, and the source kind `user`.
import { slug } from '#lib/check/names.ts';
import type { DraftMeta } from '#site/rulesets/dnd-5e-2024/forms/types.ts';

/** The local storage key the Author field is remembered under. */
export const AUTHOR_STORAGE_KEY = 'ttrpg-library:author';

/** What a draft needs besides its content: where it is, and what an earlier save fixed. */
export interface MetaInput {
  ruleset: string;
  type: string;
  name: string;
  author: string;
  /** The id and `createdAt` a saved draft already has; both stay fixed after the first save. */
  saved?: { id: string; createdAt: string };
  now?: Date;
}

/** The id of a new draft: the slug of its name, or a placeholder while the name is empty or too short for an id. */
export const idFor = (name: string): string => {
  const id = slug(name);
  return id.length >= 3 ? id : 'untitled';
};

export function metaFor({ ruleset, type, name, author, saved, now = new Date() }: MetaInput): DraftMeta {
  return {
    ruleset,
    type,
    id: saved?.id ?? idFor(name),
    author,
    meta: { createdAt: saved?.createdAt ?? now.toISOString().slice(0, 10), source: { kind: 'user' } },
  };
}

/** An entry as its file is written: two-space JSON and a final newline. Download and Copy JSON hand this out. */
export const entryJson = (entry: unknown): string => `${JSON.stringify(entry, null, 2)}\n`;

/**
 * The draft a copy saves. A copy keeps its original's `source` (an SRD entry's "SRD 5.2") until the draft differs from
 * the one the original opens as; then the `source` is dropped, as on a draft made from blank. Undoing back to the opened
 * draft keeps it again.
 */
export function copyDraft<D extends { rest: Record<string, unknown>; locks?: string[] }>(draft: D, opened: D): D {
  if (!('source' in draft.rest)) return draft;
  const { locks: _draftLocks, ...now } = draft;
  const { locks: _openedLocks, ...then } = opened;
  if (JSON.stringify(now) === JSON.stringify(then)) return draft;
  const { source: _source, ...rest } = draft.rest;
  return { ...draft, rest };
}
