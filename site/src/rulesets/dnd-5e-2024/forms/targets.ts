// The paths of a creature stat block's parts and lines, by which Compare (docs/site/create.md#fork-and-compare) and a
// submission's Changes since match one side's lines to the other's.
import type { Entry } from '#site/lib/data/library.ts';
import type { PartName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import type { PartTarget, PreviewTarget } from '#site/lib/create/preview-target.ts';
const CREATURE_LISTS = { Traits: 'traits', Actions: 'actions', 'Bonus Actions': 'bonusActions', Reactions: 'reactions' } as const;
const CREATURE_LINES: Record<string, string> = {
  AC: 'defense', Initiative: 'defense', HP: 'defense', Vulnerabilities: 'defense', Resistances: 'defense', Immunities: 'defense',
  Speed: 'speed', Skills: 'skills', Gear: 'gear', Senses: 'senses', Languages: 'senses', CR: 'basics',
};

export const creatureTarget = (entry: Entry): PreviewTarget => {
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
