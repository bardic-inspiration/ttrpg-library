// The landing page's shelf (docs/site/landing.md#landing-page): the sidebar's chapter groups and
// its rules pages as books, each type's spine set from its registry `spine` (docs/site.md#type-registry).

import type { Registry } from '../gallery/config.ts';
import { MORE, type ChapterGroup } from '../shell/sidebar.ts';
import type { RulesLink } from '../shell/sidebar-load.ts';
import { SERIES_LINE, SPINE_WIDTHS, TITLE_LINE, spineLine, spineLines, type SpineLine, type SpineTone, type SpineWidth } from '../shared/volume.ts';

export interface Volume {
  href: string;
  /** Its type; none for a rules page. */
  type?: string;
  tone: SpineTone;
  width: SpineWidth;
  title: SpineLine[];
  series: SpineLine[];
  number: SpineLine[];
  /** Its accessible name: the title, then its count ("Creatures, 329 entries"). */
  label: string;
}

export interface ShelfGroup {
  label: string;
  /** The group's anchor: `rules` for the rules pages. */
  id?: string;
  volumes: Volume[];
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;

/** A type's spine width, failing closed on a value the shelf doesn't have. */
function spineWidth(ruleset: string, type: string, width: string | undefined): SpineWidth {
  if (width === undefined) return 'm';
  if (!(SPINE_WIDTHS as readonly string[]).includes(width)) {
    throw new Error(`config/types.json: ${ruleset}/${type} spine width "${width}" is not one of ${SPINE_WIDTHS.join(', ')}`);
  }
  return width as SpineWidth;
}

/**
 * The shelf: each chapter group as a group of books, its types in order, numbered "VOL. 1" on;
 * then the rules pages as one group, each a "Chapter <n>" of the ruleset's official source.
 */
export function shelfGroups(
  registry: Registry,
  ruleset: string,
  groups: ChapterGroup[],
  rules: RulesLink[],
  hrefOf: (type: string) => string,
  source: string,
): ShelfGroup[] {
  const types = registry[ruleset]?.types ?? {};
  const chapters = groups.map((group) => ({
    label: group.label,
    volumes: group.chapters.map((chapter, i): Volume => {
      const spine = types[chapter.type]?.spine;
      return {
        href: hrefOf(chapter.type),
        type: chapter.type,
        tone: group.label === MORE ? 'binding' : 'type',
        width: spineWidth(ruleset, chapter.type, spine?.width),
        title: spineLines(chapter.plural, TITLE_LINE),
        series: spineLines(spine?.series ?? group.label, SERIES_LINE),
        number: [spineLine(spine?.number ?? `VOL. ${i + 1}`)],
        label: `${chapter.plural}, ${count(chapter.count, 'entry', 'entries')}`,
      };
    }),
  }));
  const pages: ShelfGroup = {
    label: 'Rules',
    id: 'rules',
    volumes: rules.map((page, i): Volume => {
      const title = spineLines(page.title, TITLE_LINE);
      return {
        href: page.href,
        tone: 'rule',
        width: title.length > 1 ? 's' : 'xs',
        title,
        series: spineLines(source, SERIES_LINE),
        number: [spineLine(`Chapter ${i + 1}`)],
        label: page.sections === undefined ? page.title : `${page.title}, ${count(page.sections, 'section', 'sections')}`,
      };
    }),
  };
  return [...chapters, ...(pages.volumes.length > 0 ? [pages] : [])];
}
