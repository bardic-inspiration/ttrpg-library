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
