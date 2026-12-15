// A create form's module (docs/site/create.md#form-modules): the registry's `form` key names one. It holds the pure model,
// `toDraft` and `toEntry`, which the round-trip test runs over the fixtures, and the form's fields.
import type { ComponentType } from 'preact';
import type { Entry } from '#site/lib/data/library.ts';
import type { PreviewTarget } from '#site/lib/create/preview-target.ts';

/** What an entry's own parts are, as the form edits them. Every field of the entry that isn't the envelope's identity rides in `rest` until a form takes it over. */
export interface Draft {
  name: string;
  summary: string;
  description?: string;
  stats: unknown;
  /** The entry's other content fields (an `image`, a `source`), carried through unchanged. */
  rest: Record<string, unknown>;
  /** Fields and repeat items the tools leave alone (docs/site/create.md#locks): `ac`, `actions.1`. Kept with the draft on the page, never in the entry. */
  locks?: string[];
}

/** The envelope fields a save writes (`lib/create/meta.ts`). */
export type DraftMeta = Pick<Entry, 'ruleset' | 'type' | 'id' | 'author' | 'meta'>;

export interface FormProps {
  draft: Draft;
  /** The ruleset's derived values for the draft's entry, for what a form shows beside an input. */
  derived?: Record<string, unknown>;
  /** The library's entries by type, id, and name, for a field that picks one. */
  library?: { type: string; id: string; name: string }[];
  onChange: (draft: Draft) => void;
}

export interface FormSection {
  id: string;
  label: string;
}

export interface FormModule {
  sections: FormSection[];
  /** A new entry's draft, when the type's blank is more than empty stats. */
  blank?(): Draft;
  toDraft(entry: Entry): Draft;
  toEntry(draft: Draft, meta: DraftMeta): Entry;
  /** The paths of the preview's parts and lines for `entry`, which a click on the preview follows to a control. */
  target?(entry: Entry): Omit<PreviewTarget, 'active'>;
  /** The section a problem's message belongs to, for the rail's counts. */
  sectionOf?(message: string): string | undefined;
  Form: ComponentType<FormProps>;
}
