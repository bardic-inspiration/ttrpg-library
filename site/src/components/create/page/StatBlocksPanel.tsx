// The margin's Stat blocks panel (docs/site/create.md#page-forms): the stat blocks an entry embeds, each a line whose card edits it as
// printed. The spell and item forms share it.
import type { StatBlock } from '#rulesets/dnd-5e-2024/types.ts';
import Button from '#site/components/shared/Button.tsx';
import { blankStatBlock } from '#site/rulesets/dnd-5e-2024/forms/stat-block.ts';
import { StatBlockEditor } from '../StatBlockEditor.tsx';
import EditableLine from './EditableLine.tsx';
import GhostAdd from './GhostAdd.tsx';

export interface StatBlocksPanelProps {
  blocks: readonly StatBlock[] | undefined;
  onChange: (blocks: StatBlock[] | undefined) => void;
}

export default function StatBlocksPanel({ blocks = [], onChange }: StatBlocksPanelProps) {
  const set = (next: StatBlock[]) => onChange(next.length > 0 ? next : undefined);
  return (
    <div class="page-rows">
      {blocks.map((block, i) => (
        <EditableLine
          key={i}
          path={`statBlocks.${i}`}
          label={block.name || `Stat block ${i + 1}`}
          editor={<StatBlockEditor id={`create-stat-block-${i}`} block={block} onChange={(next) => set(blocks.map((b, at) => (at === i ? next : b)))} />}
          actions={
            <Button variant="ghost" onClick={() => set(blocks.filter((_, at) => at !== i))}>
              Remove
            </Button>
          }
        >
          {block.name || <span class="page-placeholder">Unnamed</span>}
          {block.typeLine ? `, ${block.typeLine}` : ''}
        </EditableLine>
      ))}
      <GhostAdd label="Stat block" onAdd={() => set([...blocks, blankStatBlock()])} openPath={`statBlocks.${blocks.length}`} />
    </div>
  );
}
