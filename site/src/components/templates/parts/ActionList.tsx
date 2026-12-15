// A titled stat-block section (Traits, Actions, Reactions…) of named blocks,
// each with its name as an inline heading (docs/site/templates.md#templates). Content before the
// blocks, such as the legendary-action intro, goes in `intro` or as children. Each
// body is markdown (docs/content-model.md#text-fields) and renders through RulesTextBody.
import type { ComponentChildren } from 'preact';
import type { ActionBlock } from '#site/rulesets/dnd-5e-2024/lib/creature.ts';
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import { fieldAttrs, type PreviewTarget } from '#site/lib/create/preview-target.ts';
import Heading from './Heading.tsx';
import RulesTextBody from './RulesTextBody.tsx';
import './parts.css';

interface Props {
  title: string;
  items: ActionBlock[];
  level: number;
  refs?: TextRefs;
  /** A section of a stat block nested in another entry's, a step smaller. */
  nested?: boolean;
  /** Text before the blocks, such as the legendary-action intro. */
  intro?: string;
  /** The create page's path for each item, by its index, and the target that marks the active one. */
  fieldOf?: (index: number) => string | undefined;
  target?: PreviewTarget;
  children?: ComponentChildren;
}

export default function ActionList({ title, items, level, refs, nested = false, intro, fieldOf, target, children }: Props) {
  return (
    <section class="action-list">
      <Heading level={level} class={`statblock-heading${nested ? ' statblock-heading--nested' : ''} action-list__heading`}>
        {title}
      </Heading>
      {intro !== undefined && <RulesTextBody text={intro} refs={refs} />}
      {children}
      {items.map((item, i) => {
        const attrs = fieldAttrs(target, fieldOf?.(i));
        return 'data-field' in attrs ? (
          <div class="action-list__target" {...attrs}>
            <RulesTextBody class="action-list__item" label={item.name} text={item.body} refs={refs} />
          </div>
        ) : (
          <RulesTextBody class="action-list__item" label={item.name} text={item.body} refs={refs} />
        );
      })}
    </section>
  );
}
