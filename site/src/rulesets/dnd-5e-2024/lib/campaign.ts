import type { CampaignStats, DerivedCampaign } from '#rulesets/dnd-5e-2024/types.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { levelsText } from './module.ts';

export function campaignLines(stats: CampaignStats, derived: Partial<DerivedCampaign>): PropertyLine[] {
  return [
    ...(derived.levels ? [{ label: 'Levels', value: levelsText(derived.levels) }] : []),
    { label: 'Story arcs', value: String(stats.arcs.length) },
    { label: 'Modules', value: String(derived.modules ?? 0) },
    { label: 'Maps', value: String(derived.maps?.length ?? 0) },
  ];
}
