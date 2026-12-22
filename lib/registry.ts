// The type registry's shape (docs/site.md#type-registry): config/types.json as the index builder and
// the site read it.

/** One facet in config/types.json (docs/site.md#type-registry). */
export interface Facet {
  path: string;
  label: string;
  kind: 'range' | 'enum';
  format?: string;
  /** A phrase book vocabulary whose display names the values read with (docs/site.md#wording). */
  vocabulary?: string;
  order?: string[];
  /** Its values are refs (docs/content-model.md#references), lifted as keys and read by their targets' names. */
  ref?: boolean;
  /** Its values are the type's leaf groups (docs/rulesets.md#rules-groups), offered nested and matched by group. */
  groups?: boolean;
  /** Shown on the type's cards only: the Library offers no filter or sort for it (docs/site.md#type-registry). */
  cardOnly?: boolean;
}

/** How a type finds similar entries on its detail page (docs/site.md#type-registry). */
export interface SimilarConfig {
  match?: string[];
  prefer?: string[];
  near?: string;
}

/** Optional card layout configuration for a type's gallery cards. */
export interface CardConfig {
  abilityStrip?: {
    primary: string;
    saves: string;
  };
  footer?: string[];
}

/** What a source page's section says of its entries as a set (docs/site.md#type-registry). */
export interface DigestConfig {
  /** The facet whose least and greatest values it names: "CR 1/8 to 17". */
  range: string;
  /** The enum facet whose most common values it names: "mostly Fey and Undead". */
  common?: string;
}

/** A type's book on its landing page's shelf (docs/site.md#type-registry). */
export interface SpineConfig {
  /** The spine's width: `xs`, `s`, `m`, `l`, or `xl`. */
  width: string;
  /** The middle panel's words, in place of its chapter group's label. */
  series?: string;
  /** The foot panel's words, in place of its volume number. */
  number?: string;
}

export interface TypeConfig {
  label: string;
  plural: string;
  template: string;
  facets: Facet[];
  groupBy?: string;
  similar?: SimilarConfig;
  card?: CardConfig;
  spine?: SpineConfig;
  digest?: DigestConfig;
  [key: string]: unknown;
}

/** A labelled group of a ruleset's types in the contents sidebar (docs/site.md#type-registry). */
export interface ChapterGroupConfig {
  label: string;
  types: string[];
}

/**
 * A group of rule chips on a ruleset's landing page (docs/site.md#type-registry): every primitive
 * of a rules type, by name, or the rules named by key (`glossary/dash`), in order.
 */
export type QuickReferenceGroup = { label: string; type: string } | { label: string; refs: string[] };

export type Registry = Record<
  string,
  {
    label: string;
    edition?: string;
    defaultType?: string;
    chapters?: ChapterGroupConfig[];
    quickReference?: QuickReferenceGroup[];
    /** What each source's page says of it, by the source's name in the sidebar. */
    sources?: Record<string, { description: string }>;
    types: Record<string, TypeConfig>;
  }
>;
