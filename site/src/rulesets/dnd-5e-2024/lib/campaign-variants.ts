// The variant rules a campaign page shows as tabs (docs/site/templates.md "campaign-page"): a registry row
// names the rule, the tab's id, and the campaign stat that carries its settings. A rule becomes a tab
// when the campaign requires it and carries that stat; a new variant adds a row and its component.
import { HEX_CRAWL_REF } from '#rulesets/dnd-5e-2024/hex-crawl.ts';
import type { CampaignStats } from '#rulesets/dnd-5e-2024/types.ts';

export interface CampaignVariant {
  /** The tab's id, and its hash. */
  id: string;
  ref: string;
  /** The rule's name, the tab's label. */
  label: string;
  configKey: keyof CampaignStats;
}

const REGISTRY: Omit<CampaignVariant, 'label'>[] = [
  { id: 'hex-crawl', ref: HEX_CRAWL_REF, configKey: 'hexCrawl' },
];

/** The campaign's variant tabs, in registry order. */
export function campaignVariants(entry: { requires?: { ref: string }[]; stats: unknown }, names: Map<string, string>): CampaignVariant[] {
  const required = new Set((entry.requires ?? []).map(({ ref }) => ref));
  const stats = entry.stats as CampaignStats;
  return REGISTRY.filter((row) => required.has(row.ref) && stats[row.configKey] !== undefined)
    .map((row) => ({ ...row, label: names.get(row.ref) ?? row.ref }));
}
