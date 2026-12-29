// What a ruleset's landing page shows (docs/site/landing.md#landing-page), read from the library at build
// time: the sidebar's chapters, rules pages, and sources (lib/shell/sidebar-load.ts), with each
// chapter's sample names, each source's counts by type, the quick reference, and the recent entries. Each
// source's page (docs/site/landing.md#source-pages) reads the same data.

import type { ChapterGroup, SourceItem } from '../shell/sidebar.ts';
import { sourceKey, sourceName } from '../shell/sidebar.ts';
import { counted, loadContents } from '../shell/sidebar-load.ts';
import { chaptersLine, ratedCandidates, type RatedCandidate, quickReference, recentlyAdded, sourceParts, suggestionNames, type LandingRecord, type QuickReferenceGroup, type SourcePart } from './landing.ts';
import { shelfGroups, type ShelfGroup } from './shelf.ts';
import { typePath } from '../gallery/library-url.ts';
import { url } from '../url.ts';
import { at, refKeys } from '#lib/library-index.ts';
import { galleryConfig, type Registry } from '../gallery/config.ts';
import { facetData } from '../gallery/facet-data.ts';
import { keyLine } from '../entries/key-line.ts';
import { entryNames, entryPath, loadEntries, type LoadedEntry } from '../data/library.ts';
import { entryCard, type EntryCardData } from '../gallery/entry-card.ts';
import { diagramSource } from '#site/rulesets/dnd-5e-2024/lib/map.ts';
import { samplePool } from '../shared/card-cycle.ts';
import { phraseBook } from '../data/phrases.ts';
import { typeKey } from '../data/type-key.ts';
import { loadRules } from '../rules/data.ts';
import { collectionKey } from '../collection/store.ts';
import { SECTION_ENTRIES, sourceDependencies, sourceSections, type SourceDependencies, type SourceSection } from './source-page.ts';

export interface Landing {
  quickReference: QuickReferenceGroup[];
  /** The chapters, then the rules pages, as books on the shelf. */
  shelf: ShelfGroup[];
  /** "<n> entries and <m> rules", over the chapters and the rules pages. */
  chaptersLine: string;
  sources: (SourceItem & { parts: SourcePart[] })[];
  recent: LandingRecord[];
  /** The ruleset's reviewable entries, which Top rated ranks once the reader's reviews load. */
  rated: RatedCandidate[];
  /** The plural label of each type with a candidate. */
  ratedTypes: Record<string, string>;
  /** Official names the search button cycles through. */
  suggestions: string[];
}

let records: LandingRecord[] | undefined;
let names: Map<string, string>;
/** Each record's loaded entry, for the cards a source page's gallery draws. */
const loadedOf = new Map<LandingRecord, LoadedEntry>();

/**
 * The library's entries of registered types, the records library.json lists,
 * read once per build, each with its key line (docs/site/gallery.md#key-lines).
 */
export function landingRecords(registry: Registry): LandingRecord[] {
  if (records) return records;
  const rules = loadRules();
  const all = loadEntries(rules);
  names = entryNames(all, rules);
  const config = galleryConfig(registry, facetData(registry, all, names, rules));
  const entries = all.map(({ entry, derived }) => ({ entry, derived, path: entryPath(entry), createdAt: entry.meta.createdAt }));
  const loaded = new Map(all.map((l) => [l.entry, l]));
  records = entries.flatMap(({ entry, derived, path, createdAt }) => {
    const info = config.types.get(typeKey(entry.ruleset, entry.type));
    if (!info) return [];
    const source = { stats: entry.stats, derived };
    const facets = Object.fromEntries(info.fields.map((def) => [def.path, def.ref ? refKeys(at(source, def.path)) : at(source, def.path)]));
    const record: LandingRecord = {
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
    };
    loadedOf.set(record, loaded.get(entry)!);
    return [record];
  });
  return records;
}

export function loadLanding(registry: Registry, ruleset: string): Landing {
  const contents = loadContents(registry, ruleset);
  const records = landingRecords(registry);
  const groups: ChapterGroup[] = contents.groups;
  const rated = ratedCandidates(ruleset, records);
  return {
    quickReference: quickReference(registry, ruleset, loadRules().find((d) => d.ruleset === ruleset)),
    shelf: shelfGroups(
      registry,
      ruleset,
      groups,
      contents.rules,
      (type) => url(typePath(ruleset, type)),
      contents.sources.find((source) => source.official)?.name ?? registry[ruleset]?.label ?? ruleset,
    ),
    chaptersLine: chaptersLine(groups.flatMap((group) => group.chapters), contents.rules),
    sources: contents.sources.map((source) => ({ ...source, parts: sourceParts(registry, ruleset, groups, source) })),
    recent: recentlyAdded(ruleset, records),
    rated,
    ratedTypes: Object.fromEntries([...new Set(rated.map((r) => r.type))].map((type) => [type, registry[ruleset]?.types[type]?.plural ?? type])),
    suggestions: suggestionNames(ruleset, records),
  };
}

/** A section of a source's page, with what it shows. */
export interface SourcePageSection extends SourceSection {
  /** Library cards for up to `SECTION_ENTRIES` of its entries, drawn at random each build. */
  cards: EntryCardData[];
}

/** A source page's data: the source, its registry description, and its sections. */
export interface SourcePage {
  source: SourceItem;
  description?: string;
  sections: SourcePageSection[];
  dependencies: SourceDependencies;
}

/** Each of a ruleset's sources in the sidebar, as its page shows it. */
export function loadSourcePages(registry: Registry, ruleset: string): SourcePage[] {
  const { groups, sources } = loadContents(registry, ruleset);
  const records = landingRecords(registry);
  const allLinks = new Map(
    records
      .filter((r) => r.ruleset === ruleset)
      .flatMap((r) => {
        const loaded = loadedOf.get(r);
        return loaded ? [[collectionKey(r), { refs: loaded.refs, refBy: loaded.refBy }] as const] : [];
      }),
  );
  return sources.map((source) => {
    const dependencies = sourceDependencies(source, ruleset, records, allLinks);
    const dependents = new Map(dependencies.included.map((rule) => [url(rule.path), rule.dependentCount]));
    const own = records.filter((r) => r.ruleset === ruleset && r.sourceKey === source.key);
    const description = registry[ruleset]?.sources?.[source.name]?.description;
    return {
      source,
      ...(description !== undefined && { description }),
      sections: sourceSections(registry, ruleset, groups, source, records).map((section) => ({
        ...section,
        cards: sectionCards(own.filter((r) => r.type === section.type), dependents),
      })),
      dependencies,
    };
  });
}

/**
 * Cards for a random sample of a section's entries, drawn afresh each build. The page names the
 * source, so they leave it out; a variant rule other entries require says how many.
 */
export function sectionCards(entries: LandingRecord[], dependents: Map<string, number>, random?: () => number): EntryCardData[] {
  return samplePool(entries, SECTION_ENTRIES, random).flatMap((record) => {
    const loaded = loadedOf.get(record);
    if (!loaded) return [];
    const { source: _, ...card } = entryCard(loaded, names, loaded.entry.type === 'map' ? diagramSource(loaded.entry) : undefined);
    const count = dependents.get(card.record.url);
    return [{ ...card, ...(count && { note: `Used by ${count.toLocaleString('en')} ${count === 1 ? 'entry' : 'entries'}` }) }];
  });
}
