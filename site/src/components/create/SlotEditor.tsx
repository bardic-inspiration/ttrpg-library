// What a slot's chip opens (docs/site/create.md#slots): the list its kind picks from, or the few fields that word it, with the words
// they make. Enter puts the value in and the editor moves to the next slot. A value already written opens the same control on itself.
import { useRef, useState } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import { PickList } from '#site/components/shared/Combobox.tsx';
import { escapeMarkdown } from '#site/lib/entries/markdown.ts';
import { diceAverage } from '#rulesets/dnd-5e-2024/derive.ts';
import type { SlotField, SlotSpec, SlotValues } from '#site/lib/create/slots.ts';
import { rankOptions } from '#site/lib/search/search.ts';
import DamageFields, { type DamageValue } from './DamageFields.tsx';
import { Adjusted } from './page/Adjusted.tsx';
import DiceField from './page/DiceField.tsx';
import ListPick from './page/ListPick.tsx';
import PrintedText from './page/PrintedText.tsx';
import Scrub from './page/Scrub.tsx';

export interface SlotEditorProps {
  /** What the slot asks for: "Ability". */
  label: string;
  spec: SlotSpec;
  /** Puts stored text in the slot's place. */
  onFill: (text: string) => void;
  /** Stored text as it will read, its tokens as their values. */
  reads?: (text: string) => string;
  /** The values of what is already written, which the form opens on and updates. */
  values?: SlotValues;
  /** What an already written value would become as its form changes, so leaving the form keeps it. */
  onDraft?: (text: string) => void;
}

/** Damage said both ways, "7 (2d6) Fire damage: 2d6, 7 on average", from its words as they read. */
function bothWays(words: string): string {
  const printed = /^(\d+) \(([^)]+)\)/.exec(words);
  if (printed) return `${words}: ${printed[2]}, ${printed[1]} on average`;
  const written = /^(\d+d\d+)(?: \+ (\d+))? /.exec(words);
  if (!written) return words;
  const average = diceAverage(written[1]!) + Number(written[2] ?? 0);
  const dice = written[0].trim();
  return `${average} (${dice}) ${words.slice(written[0].length)}: ${dice}, ${average} on average`;
}

function Field({ field, values, onChange }: { field: SlotField; values: SlotValues; onChange: (value: string | number) => void }) {
  const value = values[field.key] ?? '';
  switch (field.control) {
    case 'adjusted':
      return <Adjusted label={field.label} derived={field.derived(values)} adjust={Number(value) || undefined} format={field.format} onChange={(adjust) => onChange(adjust ?? 0)} />;
    case 'number':
      return (
        <span class="slot-editor__number">
          <Scrub label={field.label} value={Number(value)} min={field.min} max={field.max} step={field.step ?? 1} onChange={onChange} />
          {field.unit && <span>{field.unit}</span>}
        </span>
      );
    case 'dice':
      return <DiceField label={field.label} value={value} onChange={onChange} {...(field.bonus && { bonus: true })} {...(field.one && { one: true })} />;
    case 'options':
      return <ListPick label={field.label} value={String(value)} options={field.options} onChange={onChange} />;
  }
}

function SlotForm({ label, spec, onFill, reads = (text) => text, values: written, onDraft }: SlotEditorProps & { spec: Extract<SlotSpec, { control: 'form' }> }) {
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<SlotValues>(written ?? spec.start);
  /** The values as they are now: Enter in a number's box commits it and inserts before the next draw. */
  const latest = useRef(values);
  const change = (next: SlotValues) => {
    setValues((latest.current = next));
    if (written) onDraft?.(spec.text(next));
  };
  const set = (key: string, value: string | number) => change({ ...latest.current, [key]: value });
  const fields = spec.fields.filter((field) => !field.when || field.when(values));
  return (
    <form
      ref={form}
      class="slot-editor"
      aria-label={label}
      onSubmit={(event) => {
        event.preventDefault();
        onFill(spec.text(latest.current));
      }}
      onKeyDown={(event) => {
        // Enter in a list or a box puts the value in, as in any form. On a button it presses it, and on a number it opens it.
        if (event.key !== 'Enter' || (event.target as HTMLElement).matches('button, [role="spinbutton"]')) return;
        event.preventDefault();
        form.current?.requestSubmit();
      }}
    >
      <div class="slot-editor__fields">
        {spec.damage && (
          <DamageFields
            layout="form"
            allows={spec.damage}
            value={values as unknown as DamageValue}
            onChange={(next) => change(next as unknown as SlotValues)}
          />
        )}
        {fields.map((field) => (
          <div key={field.key} class="slot-editor__field">
            <span class="page-field__label" aria-hidden="true">{field.label}</span>
            <Field field={field} values={values} onChange={(value) => set(field.key, value)} />
          </div>
        ))}
      </div>
      <div class="slot-editor__foot">
        <span class="slot-editor__words"><PrintedText text={spec.damage ? bothWays(reads(spec.text(values))) : reads(spec.text(values))} /></span>
        <Button variant="primary" onClick={() => form.current?.requestSubmit()}>{written ? 'Update' : 'Insert'}</Button>
      </div>
    </form>
  );
}

export default function SlotEditor({ label, spec, onFill, reads, values, onDraft }: SlotEditorProps) {
  if (spec.control === 'text') return null;
  if (spec.control === 'form') return <SlotForm label={label} spec={spec} onFill={onFill} {...(reads && { reads })} {...(values && { values })} {...(onDraft && { onDraft })} />;
  const options = spec.options.map((option) => ({ value: option.text, label: option.label, ...(option.hint && { hint: option.hint }) }));
  return (
    <PickList
      label={label}
      placeholder={`${label}…`}
      find={(query) => rankOptions(options, query)}
      onPick={(option) => onFill(option.value)}
      onText={(text) => onFill(escapeMarkdown(text))}
    />
  );
}
