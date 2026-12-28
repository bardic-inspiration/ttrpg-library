import type { CampaignLoreKind, CampaignRole, CampaignStats, DerivedCampaign, ModuleStats } from '#rulesets/dnd-5e-2024/types.ts';
import { thumbnailDiagram } from '#lib/diagram/markup.ts';
import { formatTitle } from '#lib/format.ts';
import { escapeHtml, renderMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import { firstSentence, type PreviewListItem } from '#site/lib/rules/list.ts';
import { chapterMarks } from './chapter-marks.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { levelsLine, levelsText, partIds, partLabel } from './module.ts';
import { name, nounFor } from './wording.ts';

/** The campaign's at-a-glance facts: its derived levels, and the players, length and complexity it names. */
export function campaignLines(stats: CampaignStats, derived: Partial<DerivedCampaign>): PropertyLine[] {
  const { min, max } = stats.players;
  return [
    ...(derived.levels ? [levelsLine(derived.levels)] : []),
    ...(derived.modules ? [{ label: 'Modules', value: String(derived.modules) }] : []),
    { label: 'Players', value: min === max ? String(min) : `${min}–${max}` },
    { label: 'Length', value: name('campaignLength', stats.length) },
    { label: 'Complexity', value: name('campaignComplexity', stats.complexity) },
  ];
}

/** A list item's id from a title: lowercase words joined by hyphens, `-2`, `-3`… after one used before. */
function ids(): (title: string) => string {
  const used = new Set<string>();
  return (title) => {
    const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  };
}

const LORE_KINDS: CampaignLoreKind[] = ['world', 'table'];
const ROLES: CampaignRole[] = ['villain', 'signature', 'ally', 'rival'];
/** A character's text opens with a ref to its entry and a dash; the summary reads from after it. */
const LEAD = /^\{ref:[^}]+\}\s*[—–-]\s*/;

/** The chapters a character appears in: those it lists, or every chapter when it lists none. */
export const castChapters = (person: NonNullable<CampaignStats['cast']>[number], count: number): number[] =>
  person.chapters ?? Array.from({ length: count }, (_, i) => i + 1);

/** The campaign's lore by kind (the world first), each kind under its heading in authored order. */
export const loreGroups = (stats: CampaignStats) => LORE_KINDS
  .map((kind) => ({ label: name('campaignLoreKind', kind), notes: stats.lore.filter((note) => note.kind === kind) }))
  .filter((group) => group.notes.length > 0);

/** The campaign's characters by role (the villain first), each role under its heading in authored order. */
export const castGroups = (stats: CampaignStats) => ROLES
  .map((role) => ({ role, people: (stats.cast ?? []).filter((person) => person.role === role) }))
  .filter((group) => group.people.length > 0)
  .map(({ role, people }) => ({ label: nounFor(people.length, name('campaignRole', role)), people }));

/** The campaign's lore as list items, grouped as `loreGroups` has it. */
export function campaignLoreItems(stats: CampaignStats, refs: TextRefs): PreviewListItem[] {
  const id = ids();
  return loreGroups(stats).flatMap(({ label, notes }) => notes.map((note) => ({
    id: id(note.title),
    name: note.title,
    group: label,
    summary: firstSentence(note.text, refs),
    includes: [],
    bodyHtml: [renderMarkdown(note.text, refs)],
  })));
}

/** The campaign's characters as list items, grouped by role (the villain first), each with its chapter marks. */
export function campaignCharacterItems(stats: CampaignStats, refs: TextRefs): PreviewListItem[] {
  const id = ids();
  const count = stats.chapters.length;
  return castGroups(stats).flatMap(({ label, people }) => people.map((person) => ({
    id: id(person.name),
    name: person.name,
    group: label,
    summary: firstSentence(person.text.replace(LEAD, ''), refs),
    markHtml: chapterMarks(count, castChapters(person, count)),
    includes: [],
    bodyHtml: [renderMarkdown(person.text, refs)],
  })));
}

/** A map's diagram as a thumbnail, its zones read from the ids the diagram marks them with (`id="zone-<id>"`). */
export const mapThumbnail = (svg: string, label: string) =>
  thumbnailDiagram(svg, [...svg.matchAll(/\bid="zone-([a-z0-9]+(?:-[a-z0-9]+)*)"/g)].map((m) => m[1]!), label);

/**
 * The campaign's maps as list items, in tree order and indented by depth, each with its chapter marks;
 * the preview shows its diagram, its scale and parent, its chapters, and a link to its page.
 */
export function campaignMapItems(
  maps: DerivedCampaign['maps'],
  { count, names, href, diagram }: { count: number; names: Map<string, string>; href: (ref: string) => string | undefined; diagram: (ref: string) => string },
): PreviewListItem[] {
  return maps.map((map) => {
    const label = names.get(map.ref) ?? map.ref;
    const place = `${formatTitle(map.scale)}${map.parent ? ` · in ${names.get(map.parent) ?? map.parent}` : ''}`;
    const marks = chapterMarks(count, map.chapters);
    const svg = diagram(map.ref);
    const link = href(map.ref);
    return {
      id: map.ref.slice(map.ref.indexOf('/') + 1),
      name: label,
      summary: place,
      depth: map.depth,
      markHtml: marks,
      includes: [],
      bodyHtml: [
        `<div class="campaign-map-diagram">${mapThumbnail(svg, label)}</div>`,
        `<p>${escapeHtml(place)}</p>`,
        `<p>${marks}</p>`,
        ...(link ? [`<p><a class="ref-link" href="${escapeHtml(link)}">Open the map</a></p>`] : []),
      ],
    };
  });
}

/** A module's labeled parts and their anchors on its page (`partIds`), for linking straight to a section. */
export function moduleSections(stats: ModuleStats, names: Map<string, string>): { id: string; label: string }[] {
  const labels = stats.parts.map((part) => partLabel(part, names));
  const anchors = partIds(labels);
  return labels.flatMap((label, i) => (label !== undefined && anchors[i] ? [{ id: anchors[i]!, label }] : []));
}

/** The span of some numbers as a range when they run without a gap ("1–3"), else listed ("1, 4"). */
export function numbersText(numbers: readonly number[]): string {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const min = sorted[0]!;
  const max = sorted.at(-1)!;
  return max - min + 1 === sorted.length ? levelsText({ min, max }) : sorted.join(', ');
}

/** A chapter's place in the campaign: "Modules 1–3 · Level 7", its levels from its modules'. */
export function chapterLine(numbers: readonly number[], ranges: readonly ModuleStats['levels'][]): string {
  const modules = `${numbers.length === 1 ? 'Module' : 'Modules'} ${numbersText(numbers)}`;
  if (ranges.length === 0) return modules;
  const span = { min: Math.min(...ranges.map((r) => r.min)), max: Math.max(...ranges.map((r) => r.max)) };
  return `${modules} · ${span.min === span.max ? 'Level' : 'Levels'} ${levelsText(span)}`;
}
