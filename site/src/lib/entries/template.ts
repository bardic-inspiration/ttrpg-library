// What every type template shares (docs/site/templates.md#templates): the props it takes, its
// render modes, and which component the registry's `template` name selects.

import type { TocItem } from './accordion.ts';
import type { RulesetModule } from '#rulesets/module.ts';
import type { Link } from '#lib/refs.ts';
import type { Entry, LoadedEntry } from '../data/library.ts';
import { STAT_BLOCK_CONFIGS } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';

/** `screen` for gallery detail, `capture` for PNG, `print` for the print view. */
export type TemplateMode = 'screen' | 'capture' | 'print';

/** A labeled stat-block line. */
export interface PropertyLine {
  label: string;
  value: string;
  /** `value` is markdown (it carries a `Text` field), rendered inline. */
  markdown?: boolean;
}

/** Props every type template takes. Templates format these; they never compute rules values. */
export interface TemplateProps {
  entry: Entry;
  /** The ruleset module's derived values for `entry` (docs/rulesets.md#inputs-and-derived-values). */
  derived: Record<string, unknown>;
  /** `<type>/<id>` → entry name, for rendering refs as names. */
  names: Map<string, string>;
  /** `<type>/<id>` → path of a primitive's or group's anchor, for links to rules data. */
  paths?: Map<string, string>;
  mode?: TemplateMode;
  /** Heading level of the entry name; section headings sit one below it. Default 2. */
  level?: number;
  /** The entry's ruleset module, for its text tokens; the library's module for `entry.ruleset` by default. */
  module?: Pick<RulesetModule, 'renderTokens'>;
  /** Embedded in another entry's page as a card: the page's own summary and anchors are the outer page's. */
  embedded?: boolean;
  /** Omit what the detail hero already renders: a subclass's intro text, a module's lines. */
  omitIntro?: boolean;
  /** A detail frame collects the template's structured links instead of showing a second index in the body. */
  contents?: TocItem[];
  /** A page type's components, shown after its template (docs/content-model.md#components). */
  components?: { entry: { type: string; id: string; name: string; stats: unknown } }[];
  /** Refs into the entry, for a template that lists them itself: a map's, by zone (`map-page`). */
  refBy?: Link[];
  /** A map's diagram source, when the caller has it to hand, as a test rendering a fixture does; else read from the library. */
  diagram?: string;
  /** The entries the page shows from other entries: an arrangement's cards and thumbnails (`encounter-page`, docs/site/templates.md#parts), a character's class and options (`character-profile`). */
  shown?: LoadedEntry[];
  /** Diagram sources of the maps it shows, by `map/<id>`, when the caller has them; else read from the library. */
  diagrams?: Map<string, string>;
}

/** The page templates, each its own component; the others are configs in `STAT_BLOCK_CONFIGS` (lib/stat-block-configs.ts). */
export const PAGE_TEMPLATES = [
  'campaign-page',
  'character-profile',
  'class-page',
  'encounter-page',
  'map-page',
  'module-page',
  'species-page',
  'subclass-page',
  'variant-rule-page',
] as const;

/** Templates that place a page type's components themselves; any other gets them after it (docs/site/templates.md#templates). */
export const PLACES_COMPONENTS: readonly TemplateName[] = ['class-page', 'species-page', 'subclass-page'];

export type TemplateName = (typeof PAGE_TEMPLATES)[number] | keyof typeof STAT_BLOCK_CONFIGS;

/** The template name for a registry `template`, falling back to `generic`. */
export const templateFor = (name: string | undefined): TemplateName =>
  name !== undefined && ((PAGE_TEMPLATES as readonly string[]).includes(name) || Object.hasOwn(STAT_BLOCK_CONFIGS, name)) ? (name as TemplateName) : 'generic';
