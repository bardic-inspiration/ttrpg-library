// The stat block of a simple entry type, assembled (docs/site/templates.md#templates): the frame, the header, then the parts
// its config in lib/stat-block-configs.ts lists, in order. `StatBlockTemplate.astro` renders it
// statically at build time; the create page renders a draft through it in the browser. It reads
// the rules data only through `lookups`, and nothing it imports needs Node.
import { STAT_BLOCK_CONFIGS, type PartContext, type PartName, type StatBlockName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import type { TemplateMode, TemplateProps } from '#site/lib/entries/template.ts';
import type { Lookups } from '#site/lib/rules/lookups.ts';
import { fieldAttrs, type PreviewTarget } from '#site/lib/create/preview-target.ts';
import StatBlock from './parts/StatBlock.tsx';
import StatBlockHeader from './parts/StatBlockHeader.tsx';
import StatBlockParts from './parts/StatBlockParts.tsx';

export interface StatBlockViewProps {
  /** The registry's `template` name, a key of STAT_BLOCK_CONFIGS. */
  template: StatBlockName;
  entry: Entry;
  /** The ruleset module's derived values for `entry`. */
  derived: Record<string, unknown>;
  /** The names and paths its text refs render through. */
  refs: TextRefs;
  lookups: Lookups;
  mode?: TemplateMode;
  /** The entry name's heading level; section headings sit one below it. Default 2. */
  level?: number;
  /** The ruleset module that renders the entry's text tokens. */
  module?: TemplateProps['module'];
  /** The create page's paths for the parts and lines; the static build passes none. */
  target?: PreviewTarget;
}

export default function StatBlockView({ template, entry, derived, refs, lookups, mode = 'screen', level = 2, module, target }: StatBlockViewProps) {
  const config = STAT_BLOCK_CONFIGS[template];
  const ctx: PartContext = { entry, derived, names: refs.names, paths: refs.paths, refs, mode, level, module, lookups };
  const block = config.block(ctx);
  const parts = config.parts.flatMap((spec) =>
    spec.when && !spec.when(ctx) ? [] : [spec.props(ctx)].flat().map((props, index) => ({ part: spec.part as PartName, props, group: spec.group, index })),
  );
  return (
    <StatBlock name={block.name} type={block.type} rarity={block.rarity} mode={mode}>
      {target ? (
        <div {...fieldAttrs(target, target.header)}>
          <StatBlockHeader name={entry.name} subtitle={config.subtitle(ctx) as never} level={level} />
        </div>
      ) : (
        <StatBlockHeader name={entry.name} subtitle={config.subtitle(ctx) as never} level={level} />
      )}
      <StatBlockParts parts={parts} {...(target && { target })} />
    </StatBlock>
  );
}
