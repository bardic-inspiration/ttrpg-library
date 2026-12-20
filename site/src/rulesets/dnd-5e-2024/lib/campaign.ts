import type { CampaignStats, DerivedCampaign } from '#rulesets/dnd-5e-2024/types.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { capitalize } from '#lib/wording/grammar.ts';
import { levelsText } from './module.ts';

/** The campaign's at-a-glance facts: its derived levels, and the players, length and complexity it names. */
export function campaignLines(stats: CampaignStats, derived: Partial<DerivedCampaign>): PropertyLine[] {
  const { min, max } = stats.players;
  return [
    ...(derived.levels ? [{ label: 'Levels', value: levelsText(derived.levels) }] : []),
    { label: 'Players', value: min === max ? String(min) : `${min}–${max}` },
    { label: 'Length', value: capitalize(stats.length) },
    { label: 'Complexity', value: capitalize(stats.complexity) },
  ];
}
