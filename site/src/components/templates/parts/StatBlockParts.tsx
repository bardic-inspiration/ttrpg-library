// Renders an ordered list of parts (docs/site/templates.md#templates): each names a part and the props it takes.
// Consecutive parts with the same `group` sit in one `.flow` wrapper. The map below is where a new
// part is added.
import type { ComponentType } from 'preact';
import type { PartName } from '#site/rulesets/dnd-5e-2024/lib/stat-block-configs.ts';
import ConditionEffects from '#site/rulesets/dnd-5e-2024/templates/parts/ConditionEffects.tsx';
import EmbeddedStatBlock from '#site/rulesets/dnd-5e-2024/templates/parts/EmbeddedStatBlock.tsx';
import EquipmentBody from '#site/rulesets/dnd-5e-2024/templates/parts/EquipmentBody.tsx';
import Facts from '#site/components/shared/Facts.tsx';
import AbilityTable from './AbilityTable.tsx';
import ActionList from './ActionList.tsx';
import CalloutText from './CalloutText.tsx';
import Paragraph from './Paragraph.tsx';
import RefList from './RefList.tsx';
import RulesTextBody from './RulesTextBody.tsx';

interface Props {
  parts: { part: PartName; props: object; group?: string }[];
}

const components = {
  facts: Facts,
  paragraph: Paragraph,
  'rules-text': RulesTextBody,
  'ability-strip': AbilityTable,
  actions: ActionList,
  callout: CalloutText,
  'embedded-stat-block': EmbeddedStatBlock,
  'condition-effects': ConditionEffects,
  'equipment-body': EquipmentBody,
  'ref-list': RefList,
} as unknown as Record<PartName, ComponentType<object>>;

export default function StatBlockParts({ parts }: Props) {
  // Runs of one group become one wrapper.
  const runs: { group?: string; parts: Props['parts'] }[] = [];
  for (const part of parts) {
    const last = runs[runs.length - 1];
    if (part.group !== undefined && last?.group === part.group) last.parts.push(part);
    else runs.push({ group: part.group, parts: [part] });
  }
  return (
    <>
      {runs.map((run) => {
        const rendered = run.parts.map(({ part, props }) => {
          const Part = components[part];
          return <Part {...props} />;
        });
        return run.group === undefined ? rendered : <div class="flow">{rendered}</div>;
      })}
    </>
  );
}
