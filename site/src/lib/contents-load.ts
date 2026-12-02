// What the contents sidebar shows of one ruleset (docs/site.md#contents-sidebar), read once per
// build: every page renders the sidebar, so the library is read and counted once, not per page.

import type { Registry } from './gallery/config.ts';
import { chapterGroups, countedRecord, officialSources, rulesetHeading, sourceKey, sourceList, type ChapterGroup, type ContentsRecord, type SourceItem } from './contents.ts';
import { rawEntries } from './library.ts';
import { loadRules, pageContents, primitiveCards, rulesetPublishers } from './rules.ts';
import { url } from './url.ts';

export interface RulesLink {
  title: string;
  href: string;
  /** Its count of sections; none for the Extensions page. */
  sections?: number;
}

export interface Contents {
  heading: string;
  groups: ChapterGroup[];
  rules: RulesLink[];
  sources: SourceItem[];
}

const cache = new Map<string, Contents>();
let records: ContentsRecord[] | undefined;

/** The library's entries and carded primitives, the records library.json lists. */
function libraryRecords(): ContentsRecord[] {
  records ??= [...rawEntries(), ...primitiveCards(loadRules()).map(({ loaded }) => loaded.entry)].map(({ ruleset, type, source, author }) => ({
    ruleset,
    type,
    ...(source !== undefined && { source }),
    author,
  }));
  return records;
}

let official: Map<string, string> | undefined;

/**
 * A record as the sidebar counts it (`countedRecord` in lib/contents.ts): an official one with no
 * `source` takes its ruleset's official source in the library.
 */
export function counted<T extends Pick<ContentsRecord, 'ruleset' | 'source' | 'author'>>(record: T): T {
  official ??= officialSources(libraryRecords());
  return countedRecord(record, official);
}

/** A ruleset's rules pages, in its `rules/pages.json` order, each with its count of sections, then its Extensions page when it has one. */
function rulesLinks(ruleset: string): RulesLink[] {
  const data = loadRules().find((d) => d.ruleset === ruleset);
  if (!data) return [];
  const types = new Set(data.types.map((t) => t.type));
  const extensions = rawEntries()
    .filter((entry) => entry.ruleset === ruleset && types.has(entry.type))
    .map((entry) => ({ entry }));
  return [
    ...data.pages.map((page) => ({ title: page.title, href: url(`${ruleset}/rules/${page.id}/`), sections: pageContents({ data, extensions }, page).length })),
    ...(data.types.some((t) => t.extensions) ? [{ title: 'Extensions', href: url(`${ruleset}/rules/extensions/`) }] : []),
  ];
}

export function loadContents(registry: Registry, ruleset: string): Contents {
  let contents = cache.get(ruleset);
  if (!contents) {
    const all = libraryRecords();
    contents = {
      heading: rulesetHeading(registry, ruleset),
      groups: chapterGroups(registry, ruleset, all),
      rules: rulesLinks(ruleset),
      sources: sourceList(registry, ruleset, rulesetPublishers()[ruleset] ?? '', all),
    };
    cache.set(ruleset, contents);
  }
  return contents;
}

/**
 * The sidebar source an entry counts under. An entry outside the library, as a test's fixture is,
 * gets a source of its own, counted alone.
 */
export function entrySource(registry: Registry, record: ContentsRecord): SourceItem | undefined {
  const own = counted(record);
  const key = sourceKey(registry, own);
  return (
    loadContents(registry, record.ruleset).sources.find((source) => source.key === key) ??
    sourceList(registry, record.ruleset, rulesetPublishers()[record.ruleset] ?? '', [own])[0]
  );
}
