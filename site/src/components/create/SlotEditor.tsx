// What a slot's chip opens (docs/site/create.md#slots): the list its kind picks from, or the few fields that word it, with the words
// they make. Enter puts the value in and the editor moves to the next slot.
import { useRef, useState } from 'preact/hooks';
import Button from '#site/components/shared/Button.tsx';
import { PickList } from '#site/components/shared/Combobox.tsx';
import { escapeMarkdown } from '#site/lib/entries/markdown.ts';
import type { SlotField, SlotSpec, SlotValues } from '#site/lib/create/slots.ts';
import { rankOptions } from '#site/lib/search/search.ts';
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
}

function Field({ field, value, onChange }: { field: SlotField; value: string | number; onChange: (value: string | number) => void }) {
  switch (field.control) {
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

function SlotForm({ label, spec, onFill, reads = (text) => text }: SlotEditorProps & { spec: Extract<SlotSpec, { control: 'form' }> }) {
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<SlotValues>(spec.start);
  /** The values as they are now: Enter in a number's box commits it and inserts before the next draw. */
  const latest = useRef(values);
  const set = (key: string, value: string | number) => setValues((latest.current = { ...latest.current, [key]: value }));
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
        // Enter in a list or a box puts the value in, as in any form.
        if (event.key !== 'Enter' || (event.target as HTMLElement).tagName === 'BUTTON') return;
        event.preventDefault();
        form.current?.requestSubmit();
      }}
    >
      <div class="slot-editor__fields">
        {fields.map((field) => (
          <div key={field.key} class="slot-editor__field">
            <span class="page-field__label" aria-hidden="true">{field.label}</span>
            <Field field={field} value={values[field.key] ?? ''} onChange={(value) => set(field.key, value)} />
          </div>
        ))}
      </div>
      <div class="slot-editor__foot">
        <span class="slot-editor__words"><PrintedText text={reads(spec.text(values))} /></span>
        <Button variant="primary" onClick={() => form.current?.requestSubmit()}>Insert</Button>
      </div>
    </form>
  );
}

export default function SlotEditor({ label, spec, onFill, reads }: SlotEditorProps) {
  if (spec.control === 'text') return null;
  if (spec.control === 'form') return <SlotForm label={label} spec={spec} onFill={onFill} {...(reads && { reads })} />;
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
