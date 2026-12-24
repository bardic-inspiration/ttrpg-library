// The condition create form's sheet (docs/site/create.md#the-condition-form): the condition detail
// template's parts in editing mode — editable heading, opening sentence, and an EntryList of effects.
import type { ConditionStats } from '#rulesets/dnd-5e-2024/types.ts';
import EditText from '#site/components/create/page/EditText.tsx';
import EntryList from '#site/components/create/page/EntryList.tsx';
import { Field, Fields } from '#site/components/create/page/Field.tsx';
import PrintedText from '#site/components/create/page/PrintedText.tsx';
import StatBlock from '#site/components/templates/parts/StatBlock.tsx';
import '#site/components/templates/parts/statblock.css';
import { conditionIntro } from '#site/rulesets/dnd-5e-2024/lib/condition.ts';
import type { PageProps } from './types.ts';

export default function ConditionSheet({ draft, onChange }: PageProps) {
  const stats = (draft.stats ?? { effects: [] }) as ConditionStats;
  const effects = stats.effects ?? [];
  const setEffects = (next: ConditionStats['effects']) => onChange({ ...draft, stats: { ...stats, effects: next } });

  return (
    <StatBlock name={`${draft.name || 'Condition'} condition`} type="condition">
      <header class="statblock-header">
        <h2 class="statblock-header__name">
          <EditText
            name
            label="Name"
            path="name"
            value={draft.name}
            placeholder="Condition name"
            onChange={(name) => onChange({ ...draft, name: name ?? '' })}
          />
        </h2>
        <p class="statblock-header__subtitle">Condition</p>
      </header>
      <div class="condition-effects flow">
        <p>{conditionIntro(draft.name || 'Condition', { effects })}</p>
        <EntryList
          path="effects"
          label="Effects"
          noun="Effect"
          items={effects}
          onChange={setEffects}
          create={() => ({ name: '', text: '' })}
          controls={(i) => [`effects.${i}.name`, `effects.${i}.text`]}
          summary={(item) =>
            item.name || item.text ? (
              <PrintedText {...(item.name && { label: item.name })} text={item.text} />
            ) : (
              <span class="page-placeholder">Empty effect</span>
            )
          }
          render={(item, i, update) => (
            <Fields>
              <Field label="Name">
                <EditText
                  label={`Effect ${i + 1} name`}
                  path={`effects.${i}.name`}
                  value={item.name}
                  placeholder="with no final period"
                  onChange={(name) => update({ ...item, name: name ?? '' })}
                />
              </Field>
              <EditText
                label="Text"
                path={`effects.${i}.text`}
                prose="rules"
                value={item.text}
                onChange={(text) => update({ ...item, text: text ?? '' })}
              />
            </Fields>
          )}
        />
      </div>
    </StatBlock>
  );
}
