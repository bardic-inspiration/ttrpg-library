// What a ruleset's landing page shows (docs/site/landing.md#landing-page), read from the library at build
// time: the sidebar's chapters, rules pages, and sources (lib/shell/sidebar-load.ts), with each
// chapter's sample names, each source's type bar, the quick reference, and the recent entries. Each
// source's page (docs/site/landing.md#source-pages) reads the same data.

import type { Registry } from '../gallery/config.ts';
import type { ChapterGroup, SourceItem } from '../shell/sidebar.ts';
import { sourceKey, sourceName } from '../shell/sidebar.ts';
import { counted, loadContents } from '../shell/sidebar-load.ts';
import { chaptersLine, ratedCandidates, type RatedCandidate, quickReference, recentlyAdded, sourceParts, suggestionNames, type LandingRecord, type QuickReferenceGroup, type SourcePart } from './landing.ts';
import { shelfGroups, type ShelfGroup } from './shelf.ts';
import { typePath } from '../gallery/library-url.ts';
import { url } from '../url.ts';
import { at, refKeys } from '#lib/library-index.ts';
import { galleryConfig } from '../gallery/config.ts';
import { libraryFacetData } from '../gallery/facet-data.ts';
import { keyLine } from '../entries/key-line.ts';
import { entryPath, loadEntries, type LoadedEntry } from '../data/library.ts';
import { entryCard, type EntryCardData } from '../gallery/entry-card.ts';
import { diagramSource } from '#site/rulesets/dnd-5e-2024/lib/map.ts';
import { samplePool } from '../shared/card-cycle.ts';
import { phraseBook } from '../data/phrases.ts';
import { typeKey } from '../data/type-key.ts';
import { loadRules } from '../rules/data.ts';
import { collectionKey } from '../collection/store.ts';
import { sourceDependencies, sourceSections, type SourceDependencies, type SourceSection } from './source-page.ts';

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
  const config = galleryConfig(registry, libraryFacetData(rules, all));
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

/** A source page's data: the source, its type bar, and its sections. */
export interface SourcePage {
  source: SourceItem;
  parts: SourcePart[];
  sections: SourceSection[];
  dependencies: SourceDependencies;
  /** Library cards for a sample of the source's entries, the pool its page's gallery cycles through. */
  pool: EntryCardData[];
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
  return sources.map((source) => ({
    source,
    parts: sourceParts(registry, ruleset, groups, source),
    sections: sourceSections(registry, ruleset, groups, source, records),
    dependencies: sourceDependencies(source, ruleset, records, allLinks),
    pool: sourcePool(ruleset, source, records),
  }));
}

/** Cards for a random sample of a source's entries (`CYCLE_POOL`), drawn afresh each build. */
export function sourcePool(ruleset: string, source: SourceItem, records: LandingRecord[], random?: () => number): EntryCardData[] {
  const own = records.filter((r) => r.ruleset === ruleset && r.sourceKey === source.key);
  return samplePool(own, undefined, random).flatMap((record) => {
    const loaded = loadedOf.get(record);
    return loaded ? [entryCard(loaded, new Map(), loaded.entry.type === 'map' ? diagramSource(loaded.entry) : undefined)] : [];
  });
}
