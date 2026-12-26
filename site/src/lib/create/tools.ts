// The create page's tools that act on a draft (docs/site/create.md#tools): locks, which keep a field or a repeat item away from
// every tool, and parts, which take a trait, action, spell list, or stat block from any library entry into the draft. Pure
// functions of drafts and entries; the page supplies the library.
import { escapeRegExp } from '#lib/text.ts';
import { ACTION_LISTS, type CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import { shortName } from '#site/rulesets/dnd-5e-2024/lib/creature.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { Draft } from '#site/rulesets/dnd-5e-2024/forms/types.ts';

// --- Locks

/** The lock paths of a draft: a field (`ac`, `hitDice`, `abilities`, `cr`, `spellcasting`) or a repeat item (`actions.1`, `legendary.0`). */
export const locksOf = (draft: Draft): readonly string[] => draft.locks ?? [];

export const isLocked = (draft: Draft, path: string): boolean => locksOf(draft).includes(path);

export function toggleLock(draft: Draft, path: string): Draft {
  const next = isLocked(draft, path) ? locksOf(draft).filter((p) => p !== path) : [...locksOf(draft), path];
  const { locks: _old, ...rest } = draft;
  return next.length ? { ...rest, locks: next } : rest;
}

type Obj = Record<string, unknown>;

/** Where a lock path points in a draft's stats: `legendary.1` is `legendaryActions.items.1`. */
function statsPath(path: string): (string | number)[] {
  const [head = '', ...tail] = path.split('.');
  return [...(head === 'legendary' ? ['legendaryActions', 'items'] : [head]), ...tail.map(Number)];
}

const readAt = (root: unknown, path: (string | number)[]): unknown =>
  path.reduce<unknown>((at, key) => (at !== null && typeof at === 'object' ? (at as Obj)[key] : undefined), root);

function writeAt(root: Obj, path: (string | number)[], value: unknown): void {
  let at: Obj = root;
  for (const key of path.slice(0, -1)) {
    const child = at[key];
    if (child === null || typeof child !== 'object') return;
    at = child as Obj;
  }
  const last = path[path.length - 1]!;
  if (value === undefined) delete at[last];
  else at[last] = value;
}

/** `after` with every locked field and item put back as `before` had it: what a tool's change may not touch. */
export function keepLocked(before: Draft, after: Draft): Draft {
  const locks = locksOf(before);
  if (locks.length === 0) return after;
  const stats = structuredClone(after.stats) as Obj;
  for (const path of locks) writeAt(stats, statsPath(path), structuredClone(readAt(before.stats, statsPath(path))));
  return { ...after, stats, locks: [...locks] };
}

/**
 * Follows a change of the draft's lists: a locked item stays locked where it moved, goes when it was removed, and stays at its place
 * when it was only edited (a same-length list where it is no longer found).
 */
export function remapLocks(before: Draft, after: Draft): Draft {
  const locks = locksOf(before);
  if (locks.length === 0 || before.stats === after.stats) return after;
  const next = new Set<string>();
  for (const path of locks) {
    const [head = '', index] = path.split('.');
    if (index === undefined) {
      next.add(path);
      continue;
    }
    const list = statsPath(head);
    const was = readAt(before.stats, list);
    const now = readAt(after.stats, list);
    if (!Array.isArray(was) || !Array.isArray(now)) continue;
    const at = now.indexOf(was[Number(index)]);
    if (at >= 0) next.add(`${head}.${at}`);
    else if (was.length === now.length) next.add(path);
  }
  const { locks: _old, ...rest } = after;
  return next.size ? { ...rest, locks: [...next] } : rest;
}

// --- Parts

export type PartKind = 'trait' | 'action' | 'bonus action' | 'reaction' | 'legendary action' | 'spellcasting' | 'spell' | 'stat block';

export interface Part {
  /** Stable within an entry: `actions.2`. */
  key: string;
  kind: PartKind;
  /** The part's own name: an action's name, a spell's, a stat block's. */
  name: string;
  /** What is copied. */
  value: unknown;
  /** What the source creature's text calls it, "troll", which a creature that takes the part is called instead. */
  calls?: string;
}

/** What a part from each of a creature's lists is. */
const LIST_KIND = { traits: 'trait', actions: 'action', bonusActions: 'bonus action', reactions: 'reaction' } as const satisfies Record<(typeof ACTION_LISTS)[number], string>;

const named = (value: unknown, fallback: string): string => {
  if (typeof value === 'string') return value || fallback;
  const v = value as { name?: string; spell?: unknown } | null;
  return v?.name ?? (typeof v?.spell === 'string' ? v.spell : fallback);
};

/** Every part of an entry that a draft could take, in the order the entry prints them. */
export function partsOf(entry: Pick<Entry, 'type' | 'stats' | 'name'>): Part[] {
  const stats = (entry.stats ?? {}) as Obj;
  const parts: Part[] = [];
  if (entry.type === 'creature') {
    for (const key of ACTION_LISTS) {
      const kind = LIST_KIND[key];
      ((stats[key] as unknown[] | undefined) ?? []).forEach((value, i) => parts.push({ key: `${key}.${i}`, kind, name: named(value, kind), value }));
    }
    const legendary = stats.legendaryActions as { items?: unknown[] } | undefined;
    (legendary?.items ?? []).forEach((value, i) => parts.push({ key: `legendary.${i}`, kind: 'legendary action', name: named(value, 'legendary action'), value }));
    if (stats.spellcasting) parts.push({ key: 'spellcasting', kind: 'spellcasting', name: 'Spellcasting', value: stats.spellcasting });
    const calls = shortName(stats as unknown as CreatureStats, entry.name);
    for (const part of parts) part.calls = calls;
  }
  if (entry.type === 'item') {
    ((stats.spells as unknown[] | undefined) ?? []).forEach((value, i) => parts.push({ key: `spells.${i}`, kind: 'spell', name: named(value, 'spell'), value }));
  }
  if (entry.type === 'spell' || entry.type === 'item') {
    ((stats.statBlocks as unknown[] | undefined) ?? []).forEach((value, i) => parts.push({ key: `statBlocks.${i}`, kind: 'stat block', name: named(value, 'stat block'), value }));
  }
  return parts;
}

/** The kinds a draft of a type takes. A creature takes what creatures print; a spell, stat blocks; an item, those and spells. */
const TAKES: Record<string, readonly PartKind[]> = {
  creature: ['trait', 'action', 'bonus action', 'reaction', 'legendary action', 'spellcasting'],
  spell: ['stat block'],
  item: ['stat block', 'spell'],
};

export const takes = (type: string, part: Part): boolean => TAKES[type]?.includes(part.kind) ?? false;

const LIST_OF: Record<string, string> = { trait: 'traits', action: 'actions', 'bonus action': 'bonusActions', reaction: 'reactions', spell: 'spells', 'stat block': 'statBlocks' };

/** Why a part can't go into a draft: its kind doesn't belong in the type, or the draft's spellcasting is locked or already there. */
export type WhyNot = 'wrong-kind' | 'spellcasting-locked' | 'has-spellcasting';

/** What keeps `part` out of the draft, or undefined when it can go in. */
export function whyNot(draft: Draft, type: string, part: Part): WhyNot | undefined {
  if (!takes(type, part)) return 'wrong-kind';
  if (part.kind === 'spellcasting') {
    if (isLocked(draft, 'spellcasting')) return 'spellcasting-locked';
    if ((draft.stats as Obj).spellcasting) return 'has-spellcasting';
  }
  return undefined;
}

/**
 * A copied part's text calling the creature `to` where it called it `from`: the draft's short name, or "the creature" while it
 * has none. A part's names, its refs, and its tokens stay.
 */
function recalled(value: unknown, from: string, to: string | undefined): unknown {
  if (Array.isArray(value)) return value.map((item) => recalled(item, from, to));
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'name' || key === 'ref' || key === 'spell' ? item : recalled(item, from, to)]));
  }
  if (typeof value !== 'string') return value;
  const word = escapeRegExp(from);
  // An odd piece is a `{…}` token.
  return value
    .split(/(\{[^{}]*\})/)
    .map((piece, i) =>
      i % 2
        ? piece
        : piece.replace(new RegExp(`(\\b(?:the|a|an|this|that|each|another) )?(?<![\\w-])(${word})(?![\\w-])`, 'gi'), (match, article: string | undefined, said: string, at: number) => {
            const starts = /(?:^|[.!?]\s+)$/.test(piece.slice(0, at));
            // In other letters than the creature is called by, inside a sentence and after no article, it names something else: "two Ram attacks".
            if (!article && !starts && said !== from) return match;
            if (to !== undefined) return `${article ?? ''}${to}`;
            if (article) return `${article}creature`;
            return starts ? 'The creature' : 'the creature';
          }),
    )
    .join('');
}

/** `draft` with the part copied in at the end of its list, its text naming this creature; the draft itself when it can't go. Existing items and locks stay as they are. */
export function takePart(draft: Draft, type: string, part: Part): Draft {
  if (whyNot(draft, type, part)) return draft;
  const stats = { ...(draft.stats as Obj) };
  const own = stats as unknown as CreatureStats;
  const calls = draft.name.trim() || own.shortName ? shortName(own, draft.name) : undefined;
  const value = part.calls ? recalled(part.value, part.calls, calls) : structuredClone(part.value);
  if (part.kind === 'spellcasting') stats.spellcasting = value;
  else if (part.kind === 'legendary action') {
    const legendary = (stats.legendaryActions as { uses: number; items: unknown[] } | undefined) ?? { uses: 3, items: [] };
    stats.legendaryActions = { ...legendary, items: [...legendary.items, value] };
  } else {
    const list = LIST_OF[part.kind]!;
    stats[list] = [...((stats[list] as unknown[] | undefined) ?? []), value];
  }
  return { ...draft, stats };
}
