// A plain markdown-subset rules-text field (docs/content-model.md#text-fields), optionally led by a
// bold-italic inline heading such as an action's name, as SRD 5.2 prints them. The label is plain
// text, so it is escaped before it joins the markdown. `refs` turns `{ref:…}` tokens into links
// (docs/content-model.md#references). Directive segments are RulesText.astro's; it hands its plain
// segments here, and the create page renders drafts through the same body.
import { renderMarkdown, runIn, type TextRefs } from '#site/lib/entries/markdown.ts';
import './parts.css';

interface Props {
  text: string;
  label?: string;
  class?: string;
  refs?: TextRefs;
  sectionHeading?: string;
}

export default function RulesTextBody({ text, label, class: className, refs, sectionHeading }: Props) {
  const source = label ? runIn(label, text) : text;
  return <div class={className ? `rules-text ${className}` : 'rules-text'} dangerouslySetInnerHTML={{ __html: renderMarkdown(source, refs, { sectionHeading }) }} />;
}
