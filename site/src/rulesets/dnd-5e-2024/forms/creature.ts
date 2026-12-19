// The creature create form (docs/site/create.md#the-creature-form). The draft's `stats` is the creature's stored
// stats, every property of `creature.schema.json` copied by name: nothing rides along unseen, so a property the
// model doesn't list is lost, and the round-trip test over every library creature says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { Action, CreatureStats } from '#rulesets/dnd-5e-2024/types.ts';
import CreatureForm from './creature-form.tsx';
import { TARGETS, sectionOfMessage } from './targets.ts';
import type { Draft, DraftMeta, ClassicFormModule } from './types.ts';

/** Every property of the creature's stats, as `creature.schema.json` lists them. */
export const CREATURE_FIELDS = [
  'size', 'creatureType', 'shortName', 'swarm', 'descriptors', 'alignment', 'ac', 'initiative', 'hitDice', 'speed', 'abilities',
  'saveProficiencies', 'skills', 'vulnerabilities', 'resistances', 'immunities', 'gear', 'senses', 'languages', 'cr', 'lair',
  'traits', 'actions', 'bonusActions', 'reactions', 'legendaryActions', 'spellcasting',
] as const;

/** Every property of an action, as the schema's `Action` lists them. */
export const ACTION_FIELDS = [
  'name', 'kind', 'ability', 'adjust', 'reach', 'range', 'attackNote', 'save', 'damage', 'onHit', 'onFailure', 'onSuccess',
  'onFailureOrSuccess', 'text', 'recharge', 'uses',
] as const;

/** The action lists a creature holds, in the order its stat block prints them. */
export const ACTION_LISTS = ['traits', 'actions', 'bonusActions', 'reactions'] as const;

/** The entry-level fields the form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

/** A string or number that holds something: a blank text field leaves its property out. */
const blank = (value: unknown): boolean => value === undefined || value === null || value === '' || (typeof value === 'number' && Number.isNaN(value));

/**
 * `value` without what the form left empty: blank text, undefined, and an empty list or object, which the schema
 * rejects. `languages.spoken` is the one list the schema allows empty, and it stays.
 */
export function prune<T>(value: T, keep = false): T | undefined {
  if (Array.isArray(value)) {
    const items = value.map((item) => prune(item)).filter((item) => item !== undefined);
    return (items.length || keep ? items : undefined) as T | undefined;
  }
  if (typeof value === 'object' && value !== null) {
    const out = Object.fromEntries(
      Object.entries(value).flatMap(([key, item]) => {
        const kept = prune(item, key === 'spoken');
        return kept === undefined ? [] : [[key, kept]];
      }),
    );
    return (Object.keys(out).length ? out : undefined) as T | undefined;
  }
  return blank(value) ? undefined : value;
}

const pick = <T extends object>(source: unknown, keys: readonly string[]): T =>
  Object.fromEntries(keys.filter((key) => source !== null && typeof source === 'object' && key in (source as object)).map((key) => [key, structuredClone((source as Record<string, unknown>)[key])])) as T;

/** A new creature's stats: the required properties, at a CR 1 Medium beast's values. */
export const blankStats = (): CreatureStats => ({
  size: ['medium'],
  creatureType: 'beast',
  alignment: 'unaligned',
  ac: { value: 12 },
  hitDice: 2,
  speed: { walk: 30 },
  abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
  languages: { spoken: [] },
  cr: 1,
});

/** The blank action of a kind, with the fields its kind requires. */
export function blankAction(kind: Action['kind'] = 'other'): Action {
  if (kind === 'melee-attack') return { name: '', kind, ability: 'str', reach: 5, damage: [{ dice: '1d6', ability: 'str', type: 'slashing' }] };
  if (kind === 'ranged-attack') return { name: '', kind, ability: 'dex', range: { normal: 80, long: 320 }, damage: [{ dice: '1d6', ability: 'dex', type: 'piercing' }] };
  if (kind === 'melee-or-ranged-attack') return { name: '', kind, ability: 'str', reach: 5, range: { normal: 20, long: 60 }, damage: [{ dice: '1d6', ability: 'str', type: 'piercing' }] };
  if (kind === 'save') return { name: '', kind, ability: 'con', save: { ability: 'dex', targets: 'each creature in a 15-foot Cone' }, damage: [{ dice: '4d6', type: 'fire' }] };
  return { name: '', kind: 'other', text: '' };
}

export function toDraft(entry: Entry): Draft {
  const stats = pick<CreatureStats>(entry.stats, CREATURE_FIELDS);
  for (const list of ACTION_LISTS) if (stats[list]) stats[list] = stats[list]!.map((action) => pick<Action>(action, ACTION_FIELDS));
  if (stats.legendaryActions) stats.legendaryActions.items = stats.legendaryActions.items.map((action) => pick<Action>(action, ACTION_FIELDS));
  return {
    name: entry.name,
    summary: entry.summary,
    ...(entry.description !== undefined && { description: entry.description }),
    stats,
    rest: Object.fromEntries(Object.entries(entry).filter(([key]) => !OWN.has(key))),
  };
}

export function toEntry(draft: Draft, meta: DraftMeta): Entry {
  return {
    ...draft.rest,
    ruleset: meta.ruleset,
    author: meta.author,
    type: meta.type,
    id: meta.id,
    name: draft.name,
    summary: draft.summary,
    ...(!blank(draft.description) && { description: draft.description }),
    stats: prune(draft.stats) ?? {},
    meta: meta.meta,
  };
}

const module: ClassicFormModule = {
  sections: [
    { id: 'basics', label: 'Basics' },
    { id: 'defense', label: 'Defense' },
    { id: 'speed', label: 'Speed' },
    { id: 'abilities', label: 'Abilities and saves' },
    { id: 'skills', label: 'Skills' },
    { id: 'senses', label: 'Senses and languages' },
    { id: 'gear', label: 'Gear' },
    { id: 'traits', label: 'Traits' },
    { id: 'actions', label: 'Actions' },
    { id: 'bonusActions', label: 'Bonus actions' },
    { id: 'reactions', label: 'Reactions' },
    { id: 'legendary', label: 'Legendary actions' },
    { id: 'spellcasting', label: 'Spellcasting' },
    { id: 'description', label: 'Description' },
  ],
  blank: () => ({ name: '', summary: '', stats: blankStats(), rest: {} }),
  toDraft,
  toEntry,
  target: TARGETS.creature!,
  sectionOf: (message) => sectionOfMessage('creature', message),
  Form: CreatureForm,
};

export default module;
