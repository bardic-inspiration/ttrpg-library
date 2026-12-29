// An arrangement's parts as an arrangement's page shows them (docs/site/templates.md#parts,
// docs/content-model.md#arrangements): each part's heading, each ref object's line and how it
// shows, a spawn table's and a loot part's rows in difficulty order, and the cards a part embeds.
// Composed text goes through the wording layer (docs/site.md#wording).

import { DIFFICULTIES } from '#rulesets/dnd-5e-2024/difficulty.ts';
import type { Difficulty, LootRow, Part, Show, SpawnRow } from '#rulesets/dnd-5e-2024/types.ts';
import { refObjectKey } from '#lib/refs.ts';
import type { LoadedEntry } from '#site/lib/data/library.ts';
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import type { TemplateMode } from '#site/lib/entries/template.ts';
import { link, name, say, sayText, toMarkdown, withNote } from './wording.ts';

/** A ref object in a part: its target, an optional zone, count, and how it shows. */
export interface PartRef {
  ref: string;
  zone?: string;
  count?: number | string;
  /** A hook's ref: who or what it is to the hook ("the party's contact"). */
  note?: string;
  show?: Show;
}

/** One ref as its part lists it: the line's markdown, and how the target shows beside it or after the part. */
export interface PartRefView {
  /** `<type>/<id>`, or a zone's `map/<id>#<zone-id>`. */
  key: string;
  /** The target entry's key, without a zone. */
  entry: string;
  zone?: string;
  /** The line: the name linked, after its count when it has one ("2 × {ref:equipment/dagger}"). */
  line: string;
  show: Show;
}

/** A ref object as its line: its count, when it has one, then its name linked, then its note, when it has one. */
export function refView(value: PartRef): PartRefView {
  const key = refObjectKey(value);
  const target = link(key);
  const counted = value.count === undefined ? target : say('part.count', { count: String(value.count), target });
  const line = toMarkdown(withNote(counted, value.note));
  return { key, entry: value.ref, ...(value.zone !== undefined && { zone: value.zone }), line, show: value.show ?? 'link' };
}

/**
 * A part's heading, or none: a prose part without a title, and
 * an arrangement, which its contained entry's name heads. A DM guide names its arrangement's type:
 * "Running the Encounter", "Running the Module".
 */
export function partHeading(part: Part, arrangement = 'encounter', label?: string): string | undefined {
  switch (part.part) {
    case 'roster':
    case 'spawn-table':
      return label ?? part.title ?? sayText('part.heading.roster');
    case 'map':
    case 'hook':
      return label ?? sayText(`part.heading.${part.part}`);
    case 'prose':
      return part.title;
    case 'arrangement':
      return undefined;
    case 'dm-guide':
      return sayText('part.heading.dm-guide', { arrangement: name('arrangement', arrangement) });
    default:
      return sayText(`part.heading.${part.part}`);
  }
}

/**
 * The label of each creature part (a roster or spawn table), keyed by its index in `parts`: its title, else
 * "Creatures", numbered in page order ("Creatures 1", "Creatures 2") when there are several. Headings and the
 * difficulty lines both read it.
 */
export function creaturePartLabels(parts: Part[]): Map<number, string> {
  const creature = parts.flatMap((p, i) => (p.part === 'roster' || p.part === 'spawn-table' ? [i] : []));
  const labels = new Map<number, string>();
  let n = 0;
  for (const i of creature) {
    const part = parts[i] as Extract<Part, { part: 'roster' | 'spawn-table' }>;
    n += 1;
    labels.set(i, part.title ?? (creature.length > 1 ? sayText('part.heading.rosterNumbered', { n: String(n) }) : sayText('part.heading.roster')));
  }
  return labels;
}

/** A difficulty's display name: "Low", "Moderate", "High". */
export const difficultyName = (difficulty: Difficulty): string => name('difficulty', difficulty);

/** A keyed part's rows in difficulty order, low to high, leaving out a difficulty it has no row for. */
export const byDifficulty = <R>(rows: Partial<Record<Difficulty, R>>): { difficulty: Difficulty; row: R }[] =>
  DIFFICULTIES.flatMap((difficulty) => (rows[difficulty] ? [{ difficulty, row: rows[difficulty] }] : []));

/** A spawn table row's range on the roll: "1–2", or "6" for one face. */
export const rangeText = (range: NonNullable<SpawnRow['range']>): string =>
  range.min === range.max ? String(range.min) : sayText('part.range', { min: String(range.min), max: String(range.max) });

/** A loot row's coins: "3d6 SP", "4d6 × 10 GP". */
export function coinsText(coins: NonNullable<LootRow['coins']>): string {
  const unit = name('coin', coins.unit);
  return coins.times === undefined
    ? sayText('part.coins', { dice: coins.dice, unit })
    : sayText('part.coinsTimes', { dice: coins.dice, times: String(coins.times), unit });
}

/** A loot row's contents as markdown: its coins, then its items with their counts, as a list. */
export const lootLine = (row: LootRow): string =>
  [...(row.coins ? [coinsText(row.coins)] : []), ...(row.items ?? []).map((item) => refView(item).line)].join(', ');

/**
 * Every ref object in a part, in order: a roster's or spawn table's creatures, loot's items, a map
 * part's map, a hook's refs, and an arrangement part's arrangement.
 */
export function partRefs(part: Part): PartRef[] {
  switch (part.part) {
    case 'roster':
      return part.creatures;
    case 'spawn-table':
      return byDifficulty(part.rows).flatMap(({ row }) => row.creatures);
    case 'loot':
      return byDifficulty(part.rows).flatMap(({ row }) => row.items ?? []);
    case 'map':
      return [part.map];
    case 'hook':
      return part.refs ?? [];
    case 'arrangement':
      return [part.arrangement];
    default:
      return [];
  }
}

/**
 * The refs a part shows as cards, after it, each target once in the order the part first lists
 * it: a spawn table that shows a creature's card in two rows shows it once. Where the part shows
 * the Library's cards (`libraryCard`), its thumbnails are cards too.
 */
export function partCards(part: Part, context?: Pick<ArrangementContext, 'libraryCards' | 'shown'>): PartRefView[] {
  const seen = new Set<string>();
  return partRefs(part)
    .map(refView)
    .filter((view) => (context?.libraryCards ? libraryCard(view, context) : view.show === 'card') && !seen.has(view.entry) && seen.add(view.entry));
}

/**
 * Whether a ref shows as the Library's card after its part, as on a module's page on screen: one
 * shown as a card or a thumbnail whose target the page loaded.
 */
export const libraryCard = (view: PartRefView, context: Pick<ArrangementContext, 'libraryCards' | 'shown'>): boolean =>
  context.libraryCards !== undefined && view.show !== 'link' && context.shown.has(view.entry);

/**
 * Whether an `arrangement` part is its target's Library card, as on a module's page on screen: one
 * shown as a link or a thumbnail whose target the page loaded. Shown as a card, it's the target's template.
 */
export const arrangementCard = (part: Part, context: Pick<ArrangementContext, 'libraryCards' | 'shown'>): boolean =>
  part.part === 'arrangement' && context.libraryCards !== undefined && (part.arrangement.show ?? 'link') !== 'card' && context.shown.has(part.arrangement.ref);

/** Whether a ref keeps its line in a list: always, unless its card says all the line would, having no count or note. */
export const listedRef = (ref: PartRef, context: Pick<ArrangementContext, 'libraryCards' | 'shown'>): boolean =>
  !libraryCard(refView(ref), context) || ref.count !== undefined || ref.note !== undefined;

/** What every part component takes: how to render text and refs, and the entries the page embeds. */
export interface ArrangementContext {
  refs: TextRefs;
  /** `<type>/<id>` → the loaded entry a part shows as a card or thumbnail. */
  shown: Map<string, LoadedEntry>;
  mode: TemplateMode;
  /** The part's heading level; a stage or an embedded card sits one below it. */
  level: number;
  /** A map's diagram source, by its key. */
  diagram: (key: string) => string;
  /** Diagram sources the caller has to hand, by map key, passed on to the cards a part embeds. */
  diagrams?: Map<string, string>;
  /** The arrangement's type, for the headings that name it ("Running the Module"). Default `encounter`. */
  arrangement?: string;
  /**
   * Refs shown as cards or thumbnails show as the Library's cards (`libraryCard`), with their
   * bookmarks when the page runs islands: a module's page on screen.
   */
  libraryCards?: { bookmarks: boolean };
  /** Heading ids for cards already shown by an earlier part of the same arrangement. */
  repeatedCards?: ReadonlyMap<string, string>;
  /** The parts sit inside a card (an embedded encounter, a module's timeline card), so a sequence's steps take the small marker. */
  nested?: boolean;
  /** The template is embedded (a preview fragment or a card), so a text's `:::preview-list` is its table. */
  embedded?: boolean;
  /** The arrangement type's text directives (`typeDirectives`): what its text parts may use, and the part types with the list default. */
  directives?: { allow: Set<string>; lists: Set<string> };
}
