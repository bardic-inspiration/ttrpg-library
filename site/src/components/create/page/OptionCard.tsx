// The editor card's fields for one class option (docs/site/create.md#the-class-form): its name, prerequisite, cost, text, and
// its Repeatable paragraph, turned on and off by a chip. The class form edits each option of an option list with it.
import type { ClassOptionDraft } from '#site/rulesets/dnd-5e-2024/forms/class-option.ts';
import { OPTION_REPEATABLE } from '#site/rulesets/dnd-5e-2024/lib/class.ts';
import { ToggleChip } from './Chips.tsx';
import EditText from './EditText.tsx';
import { Field, Fields } from './Field.tsx';
import { CostField } from './CostField.tsx';
import { partLabel } from '#site/lib/create/components.ts';

export interface OptionCardProps {
  /** The option's card path, such as `optionLists.0.options.2`; its controls are `<path>.name`, `<path>.text`, and so on. */
  path: string;
  option: ClassOptionDraft;
  onChange: (next: ClassOptionDraft) => void;
}

const OPTION_PARTS = ['name', 'prerequisite', 'cost', 'text', 'repeatable'] as const;

/** The parts only an option has, which tell a problem reported against an option by its name from one against a feature. */
const OWN_PARTS = ['prerequisite', 'cost', 'repeatable'] as const;

/**
 * The control paths inside an option's card, for problem-link routing: its own fields, `option:<name>` with each part, and
 * `feature:<name>` with its name and text, since a problem against a component's name or text reads the same for a feature and
 * an option, and `featureControlOf` routes it. `index` is the option's place among every list's, which names it while it has no name.
 */
export const optionControls = (path: string, option: ClassOptionDraft | undefined, index: number): string[] => {
  const own = OPTION_PARTS.map((part) => `${path}.${part}`);
  const label = option?.name || partLabel('class-option', index);
  return [...own, `option:${label}`, ...OPTION_PARTS.map((part) => `option:${label}.${part}`), `feature:${label}`, `feature:${label}.name`, `feature:${label}.text`];
};

/** The `option:<name>.<part>` control a problem reported against a class-option component's own part concerns, for `controlOf`. */
export function optionControlOf(message: string): string | undefined {
  const field = new RegExp(`^([^:]+): stats\\.(${OWN_PARTS.join('|')})\\b`).exec(message);
  return field ? `option:${field[1]!.trim()}.${field[2]}` : undefined;
}

export default function OptionCard({ path, option, onChange }: OptionCardProps) {
  const setPart = (key: 'prerequisite' | 'cost', value: string | undefined) => {
    const stats = { ...option.stats };
    if (value) stats[key] = value;
    else delete stats[key];
    onChange({ ...option, stats });
  };
  const repeatable = option.stats.repeatable !== undefined;

  return (
    <Fields class="page-option-card">
      <Field label="Name">
        <EditText label="Option name" path={`${path}.name`} value={option.name} placeholder="Option name" onChange={(name) => onChange({ ...option, name: name ?? '' })} />
      </Field>
      <Field label="Cost">
        <CostField path={`${path}.cost`} value={option.stats.cost} onChange={(value) => setPart('cost', value)} />
      </Field>
      <EditText label="Prerequisite" path={`${path}.prerequisite`} value={option.stats.prerequisite} prose="note" onChange={(value) => setPart('prerequisite', value)} />
      <EditText label="Text" path={`${path}.text`} value={option.stats.text} prose="rules" onChange={(text) => onChange({ ...option, stats: { ...option.stats, text: text ?? '' } })} />
      <Field label="More" stacked>
        <span>
          <ToggleChip
            label={OPTION_REPEATABLE}
            path={`${path}.repeatable-toggle`}
            value={repeatable}
            onChange={(on) => {
              const { repeatable: _repeatable, ...rest } = option.stats;
              onChange({ ...option, stats: on ? { ...rest, repeatable: '' } : rest });
            }}
          />
        </span>
        {repeatable && (
          <EditText
            label={OPTION_REPEATABLE}
            hideLabel
            path={`${path}.repeatable`}
            value={option.stats.repeatable}
            prose="note"
            onChange={(value) => onChange({ ...option, stats: { ...option.stats, repeatable: value ?? '' } })}
          />
        )}
      </Field>
    </Fields>
  );
}
