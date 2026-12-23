// The one label/value display (docs/site/components.md#component-reference), from `PropertyLine[]`:
// `lines` is the stat block's definition list ("Armor Class 15", "Casting Time 1 action"), the
// label in the stat block label face and accent; `tiles` is an auto-fit grid of cells, each a
// small caps label over its value (hero strips, preview traits): a figure in the display face, or a
// value longer than a figure as text. Its children
// are rows of its own content: `dt`/`dd` pairs for `lines`, `FactsCell`s for `tiles`. Callers pass only the lines
// that display (docs/content-model.md#situational-fields).
import type { ComponentChildren } from 'preact';
import { escapeHtml, renderInlineMarkdown, withDice, type TextRefs } from '#site/lib/entries/markdown.ts';
import type { PropertyLine } from '#site/lib/entries/template.ts';
import { fieldAttrs, type PreviewTarget } from '#site/lib/create/preview-target.ts';
import FactsCell from './FactsCell.tsx';
import './shared.css';

interface Props {
  lines?: PropertyLine[];
  refs?: TextRefs;
  /** Draws each die a value names ("1d8") as the die's art. */
  dice?: boolean;
  layout?: 'lines' | 'tiles';
  /** Text after each `lines` label ("Easy:"). */
  separator?: string;
  /** The entry type the tiles take their accent from. */
  type?: string;
  class?: string;
  /** Compare's path for each line, by its label. */
  fieldOf?: (label: string) => string | undefined;
  target?: PreviewTarget;
  children?: ComponentChildren;
}

/** The longest value set as a figure in the display face; a longer one reads as text. */
const FIGURE_LENGTH = 24;

export default function Facts({ lines = [], refs, dice = false, layout = 'lines', separator, type, class: className, fieldOf, target, children }: Props) {
  const html = (line: PropertyLine) => {
    const rendered = line.markdown ? renderInlineMarkdown(line.value, refs) : escapeHtml(line.value);
    return dice ? withDice(rendered) : rendered;
  };
  const hasChildren = children !== undefined && children !== null && children !== false;
  if (lines.length === 0 && !hasChildren) return null;
  const classes = className ? `facts ${className}` : 'facts';
  if (layout === 'tiles')
    return (
      <dl class={classes} data-layout="tiles" data-type={type}>
        {lines.map((line) => {
          const rendered = html(line);
          return <FactsCell label={line.label} html={rendered} text={rendered.replace(/<[^>]*>/g, '').length > FIGURE_LENGTH} />;
        })}
        {children}
      </dl>
    );
  return (
    <dl class={classes} data-layout="lines" style={separator ? `--facts-separator: '${separator}'` : undefined}>
      {lines.map((line) => {
        const attrs = fieldAttrs(target, fieldOf?.(line.label));
        return (
          <>
            <dt {...attrs}>{line.label}</dt>
            {line.markdown || dice ? <dd {...attrs} dangerouslySetInnerHTML={{ __html: html(line) }} /> : <dd {...attrs}>{line.value}</dd>}
          </>
        );
      })}
      {children}
    </dl>
  );
}
