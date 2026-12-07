// What a ruleset's landing page shows (docs/site.md#landing-page), read from the library at build
// time: the sidebar's chapters, rules pages, and sources (lib/contents-load.ts), with each
// chapter's sample names, each source's type bar, the quick reference, and the recent entries. Each
// source's page (docs/site.md#source-pages) reads the same data.

import type { Registry } from './gallery/config.ts';
import type { ChapterGroup, SourceItem } from './contents.ts';
import { sourceKey, sourceName } from './contents.ts';
import { counted, loadContents, type RulesLink } from './contents-load.ts';
import { chaptersLine, quickReference, recentlyAdded, sourceParts, suggestionNames, tileNames, type LandingRecord, type QuickReferenceGroup, type SourcePart } from './landing.ts';
import { at, refKeys } from '../../../scripts/build-index/facet-path.ts';
import { galleryConfig } from './gallery/config.ts';
import { libraryFacetData } from './gallery/facet-data.ts';
import { keyLine } from './key-line.ts';
import { entryPath, loadEntries } from './library.ts';
import { phraseBook } from './phrases.ts';
import { typeKey } from './type-key.ts';
import { loadRules, primitiveCards } from './rules.ts';
import { sourceSections, type SourceSection } from './source-page.ts';

export interface ChapterTile {
  type: string;
  plural: string;
  count: number;
  names: string[];
}

export interface Landing {
  quickReference: QuickReferenceGroup[];
  chapters: { label: string; tiles: ChapterTile[] }[];
  /** "<n> entries and <m> rules", over the chapters. */
  chaptersLine: string;
  rules: RulesLink[];
  sources: (SourceItem & { parts: SourcePart[] })[];
  recent: LandingRecord[];
  /** Official names the search button cycles through. */
  suggestions: string[];
}

let records: LandingRecord[] | undefined;

/**
 * The library's entries and carded primitives of registered types, the records library.json lists,
 * read once per build, each with its key line (docs/site.md#key-lines).
 */
export function landingRecords(registry: Registry): LandingRecord[] {
  if (records) return records;
  const rules = loadRules();
  const all = loadEntries(rules);
  const config = galleryConfig(registry, libraryFacetData(rules, all));
  const entries = all.map(({ entry, derived }) => ({ entry, derived, path: entryPath(entry), createdAt: entry.meta.createdAt }));
  const primitives = primitiveCards(rules).map(({ loaded, path }) => ({ entry: loaded.entry, derived: loaded.derived, path, createdAt: null }));
  records = [...entries, ...primitives].flatMap(({ entry, derived, path, createdAt }) => {
    const info = config.types.get(typeKey(entry.ruleset, entry.type));
    if (!info) return [];
    const source = { stats: entry.stats, derived };
    const facets = Object.fromEntries(info.fields.map((def) => [def.path, def.ref ? refKeys(at(source, def.path)) : at(source, def.path)]));
    return [
      {
        ruleset: entry.ruleset,
        type: entry.type,
        id: entry.id,
        name: entry.name,
        path,
        createdAt,
        source: sourceName(registry, counted(entry)),
        sourceKey: sourceKey(registry, counted(entry)),
        author: entry.author,
        keyLine: keyLine(phraseBook(entry.ruleset), info, facets),
      },
    ];
  });
  return records;
}

export function loadLanding(registry: Registry, ruleset: string): Landing {
  const contents = loadContents(registry, ruleset);
  const records = landingRecords(registry);
  const groups: ChapterGroup[] = contents.groups;
  return {
    quickReference: quickReference(registry, ruleset, loadRules().find((d) => d.ruleset === ruleset)),
    chapters: groups.map((group) => ({
      label: group.label,
      tiles: group.chapters.map((c) => ({ ...c, names: tileNames(ruleset, c.type, records) })),
    })),
    chaptersLine: chaptersLine(groups.flatMap((group) => group.chapters), contents.rules),
    rules: contents.rules,
    sources: contents.sources.map((source) => ({ ...source, parts: sourceParts(registry, ruleset, groups, source) })),
    recent: recentlyAdded(ruleset, records),
    suggestions: suggestionNames(ruleset, records),
  };
}

/** A source page's data: the source, its type bar, and its sections. */
export interface SourcePage {
  source: SourceItem;
  parts: SourcePart[];
  sections: SourceSection[];
}

/** Each of a ruleset's sources in the sidebar, as its page shows it. */
export function loadSourcePages(registry: Registry, ruleset: string): SourcePage[] {
  const { groups, sources } = loadContents(registry, ruleset);
  const records = landingRecords(registry);
  return sources.map((source) => ({
    source,
    parts: sourceParts(registry, ruleset, groups, source),
    sections: sourceSections(registry, ruleset, groups, source, records),
  }));
}
