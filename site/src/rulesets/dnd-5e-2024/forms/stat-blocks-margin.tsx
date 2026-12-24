// The margin's Stat blocks panel, for a type whose stats hold embedded stat blocks (a spell, an item).
import StatBlocksPanel from '#site/components/create/page/StatBlocksPanel.tsx';
import type { StatBlock } from '#rulesets/dnd-5e-2024/types.ts';
import type { PageProps } from './types.ts';

export default function StatBlocksMargin({ draft, onChange }: PageProps) {
  const stats = draft.stats as { statBlocks?: StatBlock[] };
  return <StatBlocksPanel blocks={stats.statBlocks} onChange={(statBlocks) => onChange({ ...draft, stats: { ...stats, statBlocks } })} />;
}
