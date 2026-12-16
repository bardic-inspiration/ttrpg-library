// The entry name as a heading, and the italic line under it (docs/site/templates.md#templates). The
// subtitle may be segments, some linked to a primitive or group (an item's base item), or inline
// markdown with its refs (a feat's prerequisite).
import { renderInlineMarkdown, type TextRefs } from '#site/lib/entries/markdown.ts';
import { url } from '#site/lib/url.ts';
import Heading from './Heading.tsx';
import './statblock.css';

interface Props {
  name: string;
  subtitle: string | { text: string; href?: string }[] | { markdown: string; refs?: TextRefs };
  /** The name's heading level; section headings sit one below it. */
  level: number;
  /** The name of a stat block inside another entry: sized as that entry's section heading. */
  section?: boolean;
}

export default function StatBlockHeader({ name, subtitle, level, section = false }: Props) {
  return (
    <header class="statblock-header">
      <Heading level={level} class={section ? 'statblock-heading' : 'statblock-header__name'}>
        {name}
      </Heading>
      {typeof subtitle === 'object' && 'markdown' in subtitle ? (
        <p class="statblock-header__subtitle" dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(subtitle.markdown, subtitle.refs) }} />
      ) : (
        <p class="statblock-header__subtitle">
          {typeof subtitle === 'string'
            ? subtitle
            : subtitle.map((part) =>
                part.href ? (
                  <a class="ref-link" href={url(part.href)}>
                    {part.text}
                  </a>
                ) : (
                  part.text
                ),
              )}
        </p>
      )}
    </header>
  );
}
