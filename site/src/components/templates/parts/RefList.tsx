// A stat block section that lists entries by name, such as the spells a magic item casts
// (docs/site/templates.md#templates). Each item is inline markdown with optional notes.
import { escapeHtml, renderInlineMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import { Details } from '#site/components/shared/Disclosure.tsx';
import Heading from './Heading.tsx';
import './parts.css';

interface Props {
  title: string;
  items: { markdown: string; notes?: string }[];
  level: number;
  refs?: TextRefs;
  collapsible?: boolean;
}

export default function RefList({ title, items, level, refs, collapsible }: Props) {
  const heading = <Heading level={level} class="statblock-heading ref-list__heading">{title}</Heading>;
  const list = (
    <ul>
      {items.map((item) => (
        <li dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(item.markdown, refs) + (item.notes ? escapeHtml(` (${item.notes})`) : '') }} />
      ))}
    </ul>
  );
  return collapsible
    ? <Details class="ref-list accordion" summaryClass="accordion__summary" summary={heading}>{list}</Details>
    : <section class="ref-list">{heading}{list}</section>;
}
