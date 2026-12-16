// Which control edits each line of the preview (docs/site/create.md#editing-from-the-preview): a path is a form section's id, or
// `<list>.<index>` for one item of a RepeatList. The create page hands the result to `StatBlockView`.
import type { Entry } from '#site/lib/data/library.ts';
import type { PartName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import type { PartTarget, PreviewTarget } from '#site/lib/create/preview-target.ts';

type Target = Omit<PreviewTarget, 'active'>;

/** The section each of a type's stat keys belongs to, for the problems each section counts. */
const SECTIONS: Record<string, Record<string, string>> = {
  creature: {
    size: 'basics', creatureType: 'basics', shortName: 'basics', swarm: 'basics', descriptors: 'basics', alignment: 'basics', cr: 'basics', lair: 'basics',
    ac: 'defense', initiative: 'defense', hitDice: 'defense', vulnerabilities: 'defense', resistances: 'defense', immunities: 'defense',
    speed: 'speed', abilities: 'abilities', saveProficiencies: 'abilities', skills: 'skills', senses: 'senses', languages: 'senses', gear: 'gear',
    traits: 'traits', actions: 'actions', bonusActions: 'bonusActions', reactions: 'reactions', legendaryActions: 'legendary', spellcasting: 'spellcasting',
  },
  spell: {
    level: 'basics', school: 'basics', classes: 'basics',
    castingTime: 'casting', ritual: 'casting', range: 'casting', components: 'casting', duration: 'casting',
    effect: 'effect', higherLevels: 'effect', cantripUpgrade: 'effect', statBlocks: 'statBlocks',
  },
  item: {
    category: 'basics', baseItem: 'basics', cursed: 'basics', rarity: 'rarity', rarityVariants: 'rarity', attunement: 'rarity',
    charges: 'charges', spells: 'spells', effect: 'effect', modifiers: 'modifiers', statBlocks: 'statBlocks',
  },
};

/** The section a problem's message belongs to, from the path it opens with (`stats.actions[0].name: …`). */
export function sectionOfMessage(type: string, message: string): string | undefined {
  const at = /^(\w+)(?:\.(\w+))?/.exec(message);
  if (!at) return undefined;
  if (at[1] === 'stats') return at[2] ? SECTIONS[type]?.[at[2]] : undefined;
  if (at[1] === 'name' || at[1] === 'summary') return 'basics';
  if (at[1] === 'description') return 'description';
  return undefined;
}

const CREATURE_LISTS = { Traits: 'traits', Actions: 'actions', 'Bonus Actions': 'bonusActions', Reactions: 'reactions' } as const;
const CREATURE_LINES: Record<string, string> = {
  AC: 'defense', Initiative: 'defense', HP: 'defense', Vulnerabilities: 'defense', Resistances: 'defense', Immunities: 'defense',
  Speed: 'speed', Skills: 'skills', Gear: 'gear', Senses: 'senses', Languages: 'senses', CR: 'basics',
};

const creature = (entry: Entry): Target => {
  const stats = entry.stats as Record<string, { length?: number } | undefined>;
  return {
    header: 'basics',
    part(part: PartName, props: object): PartTarget | undefined {
      if (part === 'facts') return { item: (label) => CREATURE_LINES[String(label)] ?? 'basics' };
      if (part === 'ability-strip') return { field: 'abilities' };
      if (part !== 'actions') return undefined;
      const { title } = props as { title: string };
      if (title === 'Legendary Actions') return { field: 'legendary', item: (i) => `legendary.${i}` };
      const list = CREATURE_LISTS[title as keyof typeof CREATURE_LISTS];
      if (!list) return undefined;
      // Actions ends with the spellcasting block, which has its own section.
      return { field: list, item: (i) => (Number(i) < (stats[list]?.length ?? 0) ? `${list}.${i}` : 'spellcasting') };
    },
  };
};

const spell = (): Target => ({
  header: 'basics',
  part(part, _props, index) {
    if (part === 'facts') return { item: () => 'casting' };
    if (part === 'rules-text' || part === 'callout') return { field: 'effect' };
    if (part === 'embedded-stat-block') return { field: `statBlocks.${index}` };
    return undefined;
  },
});

const item = (entry: Entry): Target => {
  const effect = (entry.stats as { effect?: string }).effect;
  return {
    header: 'basics',
    part(part, props, index) {
      if (part === 'rules-text') return { field: (props as { text?: string }).text === effect ? 'effect' : 'charges' };
      if (part === 'facts') return { item: (label) => (label === 'Cursed' ? 'basics' : 'charges') };
      if (part === 'ref-list') return { field: 'spells' };
      if (part === 'embedded-stat-block') return { field: `statBlocks.${index}` };
      return undefined;
    },
  };
};

export const TARGETS: Record<string, (entry: Entry) => Target> = { creature, spell, item };
