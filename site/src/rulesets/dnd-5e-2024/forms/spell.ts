// The spell create form (docs/site/create.md#the-spell-form). The draft's `stats` is the spell's stored stats, every
// property of `spell.schema.json` copied by name: a property the model doesn't list is lost, and the round-trip test over
// every library spell says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import SpellForm from './spell-form.tsx';
import { pickStatBlocks } from './stat-block.ts';
import { TARGETS, sectionOfMessage } from './targets.ts';
import type { Draft, DraftMeta, ClassicFormModule } from './types.ts';

/** Every property of the spell's stats, as `spell.schema.json` lists them. */
export const SPELL_FIELDS = [
  'level', 'school', 'classes', 'castingTime', 'ritual', 'range', 'components', 'duration', 'effect', 'higherLevels', 'cantripUpgrade', 'statBlocks',
] as const;

/** The entry-level fields the form edits through the draft's own fields. */
const OWN = new Set(['ruleset', 'type', 'id', 'author', 'meta', 'name', 'summary', 'description', 'stats']);

/** A new spell's stats: the required properties, at a level 1 action spell. */
export const blankSpell = (): SpellStats => ({
  level: 1,
  school: 'evocation',
  classes: [{ ref: 'class/wizard' }],
  castingTime: { amount: 1, unit: 'action' },
  ritual: false,
  range: { kind: 'distance', feet: 60 },
  components: { v: true, s: true },
  duration: { kind: 'instantaneous', concentration: false },
  effect: '',
});

export function toDraft(entry: Entry): Draft {
  const source = (entry.stats ?? {}) as Record<string, unknown>;
  const stats = Object.fromEntries(
    SPELL_FIELDS.filter((key) => key in source).map((key) => [key, key === 'statBlocks' ? pickStatBlocks(source[key]) : structuredClone(source[key])]),
  ) as unknown as SpellStats;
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
    ...(draft.description !== undefined && draft.description !== '' && { description: draft.description }),
    stats: prune(draft.stats) ?? {},
    meta: meta.meta,
  };
}

const module: ClassicFormModule = {
  sections: [
    { id: 'basics', label: 'Basics' },
    { id: 'casting', label: 'Casting' },
    { id: 'effect', label: 'Effect' },
    { id: 'statBlocks', label: 'Stat blocks' },
    { id: 'description', label: 'Description' },
  ],
  blank: () => ({ name: '', summary: '', stats: blankSpell(), rest: {} }),
  toDraft,
  toEntry,
  target: TARGETS.spell!,
  sectionOf: (message) => sectionOfMessage('spell', message),
  Form: SpellForm,
};

export default module;
