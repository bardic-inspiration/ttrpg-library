// A stat block section that lists entries by name, such as the spells a magic item casts
// (docs/site/templates.md#templates). Each item is inline markdown with optional notes.
import { escapeHtml, renderInlineMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import Heading from './Heading.tsx';
import './parts.css';

interface Props {
  title: string;
  items: { markdown: string; notes?: string }[];
  level: number;
  refs?: TextRefs;
}

export default function RefList({ title, items, level, refs }: Props) {
  return (
    <section class="ref-list">
      <Heading level={level} class="statblock-heading ref-list__heading">
        {title}
      </Heading>
      <ul>
        {items.map((item) => (
          <li dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(item.markdown, refs) + (item.notes ? escapeHtml(` (${item.notes})`) : '') }} />
        ))}
      </ul>
    </section>
  );
}
