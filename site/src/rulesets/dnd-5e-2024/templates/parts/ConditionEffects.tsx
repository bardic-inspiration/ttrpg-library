// A condition's rules (docs/rulesets/dnd-5e-2024.md#conditions): the opening sentence, then each effect as a
// bold-italic titled paragraph, as SRD 5.2 prints them. Shared by the condition
// card and a condition's section on the Conditions page.
import type { ConditionStats } from '#rulesets/dnd-5e-2024/types.ts';
import { conditionIntro } from '#site/rulesets/dnd-5e-2024/lib/condition.ts';
import type { TextRefs } from '#site/lib/entries/markdown.ts';
import RulesTextBody from '#site/components/templates/parts/RulesTextBody.tsx';

interface Props {
  name: string;
  stats: ConditionStats;
  refs?: TextRefs;
}

export default function ConditionEffects({ name, stats, refs }: Props) {
  return (
    <div class="condition-effects flow">
      <p>{conditionIntro(name, stats)}</p>
      {stats.effects.map((effect) => (
        <RulesTextBody label={effect.name} text={effect.text} refs={refs} />
      ))}
    </div>
  );
}
