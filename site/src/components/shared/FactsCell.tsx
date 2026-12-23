// One tile of `Facts` (layout `tiles`): its label, then its value set large, or its own content
// where a value needs more than text (a class's badges and drawn die).
import type { ComponentChildren } from 'preact';
import './shared.css';

interface Props {
  label: string;
  /** A short value set large in the display face, in place of content. */
  value?: string;
  /** The value is HTML (inline markdown already rendered). */
  html?: string;
  /** A long value: running text in the interface face, in a wider cell. */
  text?: boolean;
  children?: ComponentChildren;
}

export default function FactsCell({ label, value, html, text = false, children }: Props) {
  const valueClass = text ? 'facts__text' : 'facts__value';
  return (
    <div class="facts__cell" data-text={text ? '' : undefined}>
      <dt class="label label--sm">{label}</dt>
      {html !== undefined ? (
        <dd class={valueClass} dangerouslySetInnerHTML={{ __html: html }} />
      ) : value !== undefined ? (
        <dd class={valueClass}>{value}</dd>
      ) : (
        <dd class="facts__body">{children}</dd>
      )}
    </div>
  );
}
