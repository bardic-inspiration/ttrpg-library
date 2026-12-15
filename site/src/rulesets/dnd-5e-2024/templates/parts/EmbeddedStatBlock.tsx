// A stat block printed inside a spell or magic item (docs/rulesets/dnd-5e-2024.md#embedded-stat-blocks,
// docs/site/templates.md#templates), such as Summon Dragon's Draconic Spirit. It reuses the creature stat
// block's parts (lib/stat-block-configs.ts) and sits inside the parent card, one heading level down: its name reads as a
// section heading of the parent, and its sections a step smaller. Its
// lines are authored as printed; only the ability modifiers and saves are
// derived.
import type { DerivedStatBlock, StatBlock } from '#rulesets/dnd-5e-2024/types.ts';
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import type { TemplateMode } from '#site/lib/entries/template.ts';
import { embeddedParts } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import StatBlockHeader from '#site/components/templates/parts/StatBlockHeader.tsx';
import StatBlockParts from '#site/components/templates/parts/StatBlockParts.tsx';
import './embedded.css';

interface Props {
  block: StatBlock;
  derived: DerivedStatBlock;
  /** The block name's heading level; its section headings sit one below. */
  level: number;
  refs?: TextRefs;
  mode?: TemplateMode;
}

export default function EmbeddedStatBlock({ block, derived, level, refs, mode = 'screen' }: Props) {
  return (
    <section class="embedded-statblock" aria-label={`${block.name} stat block`}>
      <StatBlockHeader name={block.name} subtitle={block.typeLine} level={level} section />
      <StatBlockParts parts={embeddedParts(block, derived, level, refs, mode)} />
    </section>
  );
}
