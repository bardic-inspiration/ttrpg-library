// A create form's module (docs/site/create.md#form-modules): the registry's `form` key names one. It holds the pure model,
// `toDraft` and `toEntry`, which the round-trip test runs over the fixtures, and the form's fields.
import type { ComponentType } from 'preact';
import type { Entry } from '#site/lib/data/library.ts';

/** What an entry's own parts are, as the form edits them. Every field of the entry that isn't the envelope's identity rides in `rest` until a form takes it over. */
export interface Draft {
  name: string;
  summary: string;
  description?: string;
  stats: unknown;
  /** The entry's other content fields (an `image`, a `source`), carried through unchanged. */
  rest: Record<string, unknown>;
}

/** The envelope fields a save writes (`lib/create/meta.ts`). */
export type DraftMeta = Pick<Entry, 'ruleset' | 'type' | 'id' | 'author' | 'meta'>;

export interface FormProps {
  draft: Draft;
  onChange: (draft: Draft) => void;
}

export interface FormSection {
  id: string;
  label: string;
}

export interface FormModule {
  sections: FormSection[];
  toDraft(entry: Entry): Draft;
  toEntry(draft: Draft, meta: DraftMeta): Entry;
  Form: ComponentType<FormProps>;
}
