// A create form's module (docs/site/create.md#form-modules): the registry's `form` key names one. It holds the pure model,
// `toDraft` and `toEntry`, which the round-trip test runs over the fixtures, and the form's fields.
import type { ComponentType } from 'preact';
import type { CheckBundle } from '#lib/check/bundle.ts';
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
  /** Component drafts keyed by component type, for parent types (class, subclass, species) that own components. */
  components?: Record<string, unknown[]>;
}

/** One component as a parent's draft edits it. */
export interface PartDraft<S> {
  /** Existing id when opened from a library entry or saved draft; `assignIds` recomputes it from the parent. */
  id?: string;
  name: string;
  stats: S;
  rest: Record<string, unknown>;
}

/** The envelope fields a save writes (`lib/create/meta.ts`). */
export type DraftMeta = Pick<Entry, 'ruleset' | 'type' | 'id' | 'author' | 'meta'>;

/** One component type a parent form owns and edits alongside its own stats (docs/site/create.md#drafts). */
export interface ComponentSpec<D = unknown> {
  type: string;
  toDraft(entries: Entry[]): D[];
  toEntries(drafts: D[], meta: DraftMeta): Entry[];
}

export interface FormProps {
  draft: Draft;
  /** The ruleset's derived values for the draft's entry, for what a form shows beside an input. */
  derived?: Record<string, unknown>;
  /** The library's entries by type, id, and name, for a field that picks one. */
  library?: { type: string; id: string; name: string }[];
  onChange: (draft: Draft) => void;
}

/** One entry of the author's own user library, as a form's picks list it. */
export interface OwnRecord {
  type: string;
  id: string;
  name: string;
  saved: boolean;
}

export interface PageProps extends FormProps {
  /** Opens the editor card holding `path` (if any) and focuses its control. */
  focus(path: string): void;
  /** The path of the currently open editor card, if any. */
  open: string | undefined;
  /** The library entries the module's `links` names, with their components, by `<type>/<id>`, as they load. */
  linked?: ReadonlyMap<string, Entry>;
  /** Loads more library entries (`<type>/<id>`) into `linked`, for what an edit needs and opening the draft doesn't. */
  load?(keys: readonly string[]): void;
  /** The active profile's own records the library has no entry for, such as a class it can write a subclass of; `saved` once its id is fixed. */
  mine?: readonly OwnRecord[];
  /** The build outputs the module's `data` names, by file name, once they load. */
  data?: Readonly<Record<string, unknown>>;
  /** The rules data's primitives, such as the SRD's equipment with their prices, from the check bundle the page loads. */
  rules?: NonNullable<CheckBundle['rules']>['primitives'];
  /** The id a save writes the draft's entry under. */
  id?: string;
}

interface FormModuleBase {
  /** A new entry's draft, when the type's blank is more than empty stats. */
  blank?(): Draft;
  toDraft(entry: Entry): Draft;
  toEntry(draft: Draft, meta: DraftMeta): Entry;
  /** Component types this parent owns and edits alongside its own stats. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  components?: ComponentSpec<any>[];
  /** The component entry whose editor card is open, when Copy JSON should copy it instead of the parent; `entry` is the parent as saved. */
  componentAt?(open: string, components: readonly Entry[], entry?: Entry): Entry | undefined;
}

export interface MarginPanel {
  id: string;
  title: string;
  Panel: ComponentType<PageProps>;
}

export interface PageFormModule extends FormModuleBase {
  layout: 'page';
  /** The paths of the stat block's lines for `entry`, by which Compare marks the ones that differ; without it, it names them. */
  target?(entry: Entry): PreviewTarget;
  /** The module's own fields in the margin's Entry panel. */
  entryFields?: ComponentType<PageProps>;
  /** The sheet edits the description, so the margin doesn't. */
  descriptionOnSheet?: boolean;
  /** The entry's page, edited in place. */
  Sheet: ComponentType<PageProps>;
  /** The margin's own panels, such as an item's Rules data and Stat blocks. */
  marginPanels?: MarginPanel[];
  /** Names the draft gives its own parts, by the rules-data field that takes one, such as a class's option lists (`list`). */
  own?(draft: Draft): Readonly<Record<string, readonly string[]>>;
  /** The path of the control a problem's message concerns, for problem links in the margin. */
  controlOf?(message: string): string | undefined;
  /** The stats with whatever a half-written value would stop the ruleset deriving from made harmless, so the rest of the sheet still prints. */
  derivable?(stats: unknown): unknown;
  /** Whether this type takes parts from the Parts bin. */
  takesParts?: boolean;
  /**
   * The library entries (`<type>/<id>`) the draft reads beyond its own components, such as a subclass's class. The page loads
   * each with its components, hands them to the sheet as `linked`, and runs the ruleset's link checks against them.
   */
  links?(draft: Draft): string[];
  /**
   * Build outputs under `data/<ruleset>/` the page loads for this form alone, by file name, such as a class's
   * `spell-rows.json`. The sheet gets them as `data`, and so does `copy`.
   */
  data?: string[];
  /** The draft a copy (`?from=`) opens as, from the one `toDraft` and the components give, with the module's `data` loaded. */
  copy?(draft: Draft, original: Entry, data: Readonly<Record<string, unknown>>): Draft;
}

export type FormModule = PageFormModule;
