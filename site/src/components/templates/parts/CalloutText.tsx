// A titled callout holding rules text, such as a spell's "Using a Higher-Level Spell Slot"
// (docs/site/templates.md#templates).
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import Callout from '#site/components/shared/Callout.tsx';
import RulesTextBody from './RulesTextBody.tsx';

interface Props {
  title: string;
  text: string;
  refs?: TextRefs;
}

export default function CalloutText({ title, text, refs }: Props) {
  return (
    <Callout title={title}>
      <RulesTextBody text={text} refs={refs} />
    </Callout>
  );
}
