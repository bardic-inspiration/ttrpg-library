// A read-mode line's prose on a page form (docs/site/create.md#page-forms): the detail template's rules text, with each
// `{ref:…}` printed as its target's name from the create page's editor environment.
import { useContext } from 'preact/hooks';
import { renderInlineMarkdown } from '#site/lib/entries/markdown.ts';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';
import { EditorEnvContext } from '../editor-env.ts';

export default function PrintedText({ text, label }: { text: string; label?: string }) {
  const refs = useContext(EditorEnvContext)?.textRefs;
  return <RulesTextBody text={text} {...(label && { label })} {...(refs && { refs })} />;
}

/** The same for text that reads inside a line, such as a feat's prerequisite. */
export function PrintedInline({ text }: { text: string }) {
  const refs = useContext(EditorEnvContext)?.textRefs;
  return <span dangerouslySetInnerHTML={{ __html: renderInlineMarkdown(text, refs) }} />;
}
