// The spell create form (docs/site/create.md#the-spell-form). The draft's `stats` is the spell's stored stats, every
// property of `spell.schema.json` copied by name: a property the model doesn't list is lost, and the round-trip test over
// every library spell says so.
import type { Entry } from '#site/lib/data/library.ts';
import type { SpellStats } from '#rulesets/dnd-5e-2024/types.ts';
import { prune } from './creature.ts';
import SpellSheet, { SpellMargin } from './spell-sheet.tsx';
import { pickStatBlocks } from './stat-block.ts';
import type { Draft, DraftMeta, PageFormModule } from './types.ts';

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

/** The control path a spell problem's message concerns, for margin problem links. */
export function controlOf(message: string): string | undefined {
  const statBlock = /^stats\.statBlocks\[(\d+)\]\b/.exec(message);
  if (statBlock) return `statBlocks.${statBlock[1]}`;
  if (/^stats\.statBlocks\b/.test(message)) return 'statBlocks.0';

  const castField = /^stats\.castingTime\.(amount|unit|trigger|note)\b/.exec(message);
  if (castField) return `castingTime.${castField[1]}`;
  if (/^stats\.castingTime\b/.test(message)) return 'castingTime.unit';

  const areaField = /^stats\.range\.area\.(size|shape)\b/.exec(message);
  if (areaField) return `range.area.${areaField[1]}`;
  if (/^stats\.range\.area\b/.test(message)) return 'range.area';
  if (/^stats\.range\.(feet|miles)\b/.test(message)) return 'range.distance';
  if (/^stats\.range\b/.test(message)) return 'range';

  const matField = /^stats\.components\.m\.(text|costGp|consumed)\b/.exec(message);
  if (matField) return `components.m.${matField[1]}`;
  if (/^stats\.components\.m\b/.test(message)) return 'components.m';
  const compField = /^stats\.components\.(v|s)\b/.exec(message);
  if (compField) return `components.${compField[1]}`;
  if (/^stats\.components\b/.test(message)) return 'components.v';

  const durField = /^stats\.duration\.(amount|concentration|upTo)\b/.exec(message);
  if (durField) return `duration.${durField[1]}`;
  if (/^stats\.duration\b/.test(message)) return 'duration';

  const statField = /^stats\.(level|school|classes|ritual|effect|higherLevels|cantripUpgrade)\b/.exec(message);
  if (statField) return statField[1];

  const own = /^(name|summary|description|author)\b/.exec(message);
  if (own) return own[1];
  return undefined;
}

const module: PageFormModule = {
  layout: 'page',
  blank: () => ({ name: '', summary: '', stats: blankSpell(), rest: {} }),
  toDraft,
  toEntry,
  controlOf,
  takesParts: true,
  Sheet: SpellSheet,
  margin: SpellMargin,
  marginTitle: 'Stat blocks',
};

export default module;
