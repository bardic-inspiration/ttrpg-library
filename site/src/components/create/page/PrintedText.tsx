// A read-mode line's prose on a page form (docs/site/create.md#page-forms): the detail template's rules text, with each
// `{ref:…}` printed as its target's name from the create page's editor environment.
import { useContext } from 'preact/hooks';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';
import { EditorEnvContext } from '../editor-env.ts';

export default function PrintedText({ text, label }: { text: string; label?: string }) {
  const refs = useContext(EditorEnvContext)?.textRefs;
  return <RulesTextBody text={text} {...(label && { label })} {...(refs && { refs })} />;
}
