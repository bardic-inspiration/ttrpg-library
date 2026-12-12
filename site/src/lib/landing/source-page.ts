// A source's page (docs/site/landing.md#source-pages): its line, a section per type with entries in it,
// each naming its first entries, and the link that opens the type's page on this source alone.
// Pure functions over the sidebar's data and the landing page's records, so the page and its tests
// read the same rules.

import { collectionKey } from '../collection/store.ts';
import type { ChapterGroup, SourceItem } from '../shell/sidebar.ts';
import type { Registry } from '../gallery/config.ts';
import { typePath } from '../gallery/library-url.ts';
import type { LandingRecord } from './landing.ts';

/** How many entries a type's section names. */
export const SECTION_ENTRIES = 12;

export interface SourceSection {
  type: string;
  plural: string;
  count: number;
  /** Its first entries by name, each with its page or a primitive's section under the site base, and its key line. */
  entries: { name: string; path: string; keyLine: string }[];
  /** Every entry of this type in this source, by name, as `<ruleset>/<type>/<id>` keys, for the detail page's set. */
  keys: string[];
  /** The type's page with Sources set to this source, under the site base. */
  browse: string;
}

const PUBLISHER = 'publisher';

/**
 * The Library query that sets Sources to one source (docs/site/gallery.md#gallery "Filters"): an official
 * source is the Official box, a homebrew source its Source value, and the Uncollected group its
 * author's Author value.
 */
export function browseQuery(source: SourceItem): string {
  if (source.official) return `f.author=${PUBLISHER}`;
  if (source.source !== undefined) return `f.source=${encodeURIComponent(source.source)}`;
  return `f.author=${encodeURIComponent(source.author)}`;
}

/** "by Wizards of the Coast · 965 entries in 8 chapters". */
export function sourceLine(source: SourceItem): string {
  const chapters = Object.keys(source.types).length;
  const n = (count: number, one: string, many: string) => `${count.toLocaleString('en')} ${count === 1 ? one : many}`;
  return `by ${source.author} · ${n(source.count, 'entry', 'entries')} in ${n(chapters, 'chapter', 'chapters')}`;
}

/**
 * A source's sections: one per type it has entries of, in the chapters' order, each naming its
 * first twelve entries and carded primitives by name, and carrying every key for the detail set.
 */
export function sourceSections(registry: Registry, ruleset: string, groups: ChapterGroup[], source: SourceItem, records: LandingRecord[]): SourceSection[] {
  const types = registry[ruleset]?.types ?? {};
  const own = records.filter((r) => r.ruleset === ruleset && r.sourceKey === source.key);
  const query = browseQuery(source);
  return groups
    .flatMap((group) => group.chapters.map((c) => c.type))
    .flatMap((type) => {
      const count = source.types[type];
      if (!count) return [];
      const sorted = own
        .filter((r) => r.type === type)
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
      const entries = sorted.slice(0, SECTION_ENTRIES).map(({ name, path, keyLine }) => ({ name, path, keyLine }));
      const keys = sorted.map(collectionKey);
      return [{ type, plural: types[type]!.plural, count, entries, keys, browse: `${typePath(ruleset, type)}?${query}` }];
    });
}
