// What a ruleset's landing page shows (docs/site.md#landing-page), read from the library at build
// time: the sidebar's chapters, rules pages, and sources (lib/contents-load.ts), with each
// chapter's sample names, each source's type bar, the quick reference, and the recent entries.

import type { Registry } from './gallery/config.ts';
import type { ChapterGroup, SourceItem } from './contents.ts';
import { sourceName } from './contents.ts';
import { loadContents, type RulesLink } from './contents-load.ts';
import { quickReference, recentlyAdded, sourceParts, tileNames, type LandingRecord, type QuickReferenceGroup, type SourcePart } from './landing.ts';
import { entryPath, rawEntries } from './library.ts';
import { loadRules, primitiveCards } from './rules.ts';

export interface ChapterTile {
  type: string;
  plural: string;
  count: number;
  names: string[];
}

export interface Landing {
  quickReference: QuickReferenceGroup[];
  chapters: { label: string; tiles: ChapterTile[] }[];
  rules: RulesLink[];
  sources: (SourceItem & { parts: SourcePart[] })[];
  recent: LandingRecord[];
}

/** The library's entries and carded primitives of registered types, the records library.json lists. */
function landingRecords(registry: Registry): LandingRecord[] {
  const entries = rawEntries().map((entry) => ({ entry, path: entryPath(entry), createdAt: entry.meta.createdAt }));
  const primitives = primitiveCards(loadRules()).map(({ loaded, path }) => ({ entry: loaded.entry, path, createdAt: null }));
  return [...entries, ...primitives]
    .filter(({ entry }) => registry[entry.ruleset]?.types[entry.type] !== undefined)
    .map(({ entry, path, createdAt }) => ({
      ruleset: entry.ruleset,
      type: entry.type,
      name: entry.name,
      path,
      createdAt,
      source: sourceName(registry, entry),
    }));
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
    rules: contents.rules,
    sources: contents.sources.map((source) => ({ ...source, parts: sourceParts(registry, ruleset, groups, source) })),
    recent: recentlyAdded(ruleset, records),
  };
}
