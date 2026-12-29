// A module's page (docs/site/templates.md#parts, docs/rulesets/dnd-5e-2024.md#modules): its lines (length, levels, and
// the counts it derives), each part's label and anchor, and the structured summary that opens it.
// Composed text goes through the wording layer (docs/site.md#wording).

import type { DerivedModule, ModuleContent, ModuleStats, Part } from '#rulesets/dnd-5e-2024/types.ts';
import { sectionId, type TocItem } from '#site/lib/entries/accordion.ts';
import { partHeading } from './arrangement.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { url } from '#site/lib/url.ts';
import { name, sayText } from './wording.ts';

/** The party levels a module is written for: "2–4", or "3" for one level. */
export const levelsText = ({ min, max }: ModuleStats['levels']): string =>
  min === max ? String(min) : sayText('part.range', { min: String(min), max: String(max) });

/** The line for party levels, named for one or for several. */
export const levelsLine = (levels: ModuleStats['levels']): PropertyLine => ({ label: levels.min === levels.max ? 'Level' : 'Levels', value: levelsText(levels) });

/** A module's lines: its length and levels, then how many encounters and maps it contains, when any, through its contained arrangements. */
export function moduleLines(stats: ModuleStats, derived: Partial<DerivedModule>): PropertyLine[] {
  return [
    { label: 'Length', value: name('moduleLength', stats.length) },
    levelsLine(stats.levels),
    ...(derived.encounters ? [{ label: 'Encounters', value: String(derived.encounters) }] : []),
    ...(derived.maps ? [{ label: 'Maps', value: String(derived.maps) }] : []),
  ];
}

/** A module's place in its campaign, "6 of 10"; none for a module in no campaign or in several, whose links each give theirs. */
export function campaignPlace({ campaigns = [] }: Partial<DerivedModule>): PropertyLine[] {
  const [only, ...more] = campaigns;
  return only && more.length === 0 ? [{ label: 'In this campaign', value: `${only.number} of ${only.count}` }] : [];
}

/**
 * Each part's stable anchor input: its original heading, or a contained arrangement's name.
 * A prose part without a title has none, and isn't listed.
 */
export const partLabel = (part: Part, names: Map<string, string>): string | undefined =>
  part.part === 'arrangement' ? (names.get(part.arrangement.ref) ?? part.arrangement.ref) : partHeading(part, 'module');

/** Each labeled part's anchor, `section-<slug>` of its label, with `-2`, `-3`… after a label used before. */
export function partIds(labels: (string | undefined)[]): (string | undefined)[] {
  const used = new Map<string, number>();
  return labels.map((label) => {
    if (label === undefined) return undefined;
    const id = sectionId(label);
    const n = (used.get(id) ?? 0) + 1;
    used.set(id, n);
    return n === 1 ? id : `${id}-${n}`;
  });
}

/** The same destinations on a module and in its campaign chapters. More descriptive labels
 * must not change published links such as #section-hook-2 or #section-map. */
export function moduleParts(parts: Part[], names: Map<string, string>) {
  const anchors = parts.map((part) => partLabel(part, names));
  let hook = 0;
  let map = 0;
  const labels = parts.map((part, i) => {
    if (part.part === 'map') {
      const name = names.get(part.map.ref);
      map++;
      return name ? sayText('part.heading.mapNamed', { name }) : sayText('module.medalLabel.map', { n: String(map) });
    }
    if (part.part === 'hook') {
      const name = part.refs?.length === 1 && names.get(part.refs[0]!.ref);
      hook++;
      return name ? sayText('part.heading.hookNamed', { name }) : sayText('part.heading.hookNumbered', { n: String(hook) });
    }
    return anchors[i];
  });
  return { labels, ids: partIds(anchors) };
}

/** A contained arrangement in the summary: its name linked to its page, with a contained module's own listed under it. */
function contentItem(content: ModuleContent, ruleset: string, names: Map<string, string>): TocItem {
  const children = (content.contains ?? []).map((inner) => contentItem(inner, ruleset, names));
  return { label: names.get(content.ref) ?? content.ref, href: url(`${ruleset}/${content.ref}/`), ...(children.length > 0 && { children }) };
}

/**
 * The structured summary (docs/site/rules.md#accordion-pages): the module's labeled parts in order, each
 * linked to its section, and under a contained module the arrangements it contains, through its
 * own, each linked to its page.
 */
export function moduleSummary(
  parts: Part[],
  contents: ModuleContent[],
  ids: (string | undefined)[],
  labels: (string | undefined)[],
  ruleset: string,
  names: Map<string, string>,
): TocItem[] {
  let arrangement = 0;
  return parts.flatMap((part, index) => {
    const content = part.part === 'arrangement' ? contents[arrangement++] : undefined;
    const id = ids[index];
    const label = labels[index];
    if (id === undefined || label === undefined) return [];
    const children = (content?.contains ?? []).map((inner) => contentItem(inner, ruleset, names));
    return [{ id, label, ...(children.length > 0 && { children }) }];
  });
}

/** A part's medal on a module's timeline: its short word, its number, and what it reads as. */
export interface PartMedal {
  top: string;
  num: number;
  label: string;
}

/**
 * Each part's medal on a module's timeline (docs/site/templates.md#parts): a contained encounter's
 * number among the module's encounters, and a map part's among its maps, each counted in story
 * order; any other part has none.
 */
export function partMedals(parts: Part[]): (PartMedal | undefined)[] {
  const counts = { encounter: 0, map: 0 };
  return parts.map((part) => {
    const kind = part.part === 'map' ? 'map' : part.part === 'arrangement' && part.arrangement.ref.startsWith('encounter/') ? 'encounter' : undefined;
    if (kind === undefined) return undefined;
    const num = ++counts[kind];
    return { top: sayText(`module.medal.${kind}`), num, label: sayText(`module.medalLabel.${kind}`, { n: String(num) }) };
  });
}

/**
 * Where a module's timeline starts among its parts (docs/site/templates.md#parts): at its first map or
 * contained arrangement, where its sequence of events begins. The parts before it (its background,
 * description, hooks, and DM guide) are its front matter.
 */
export function timelineStart(parts: Part[]): number {
  const first = parts.findIndex((part) => part.part === 'map' || part.part === 'arrangement');
  return first >= 0 ? first : parts.length;
}
