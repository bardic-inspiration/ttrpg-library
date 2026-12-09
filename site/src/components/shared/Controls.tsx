// The checkbox, chip, and toggle controls (docs/styling.md#shared-components "Controls"). A checkbox
// is one of a list of independent choices; a chip is one value of a small range, shown as the value
// alone; a toggle is one setting of the view, on or off by itself.
import type { ComponentChildren } from 'preact';
import './shared.css';

export interface CheckboxProps {
  id: string;
  checked: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  /** The label, beside the box. */
  children: ComponentChildren;
  class?: string;
}

/** A checkbox and its label, as siblings: the caller lays them out. */
export function Checkbox({ id, checked, onChange, disabled, children, class: extra }: CheckboxProps) {
  return (
    <>
      <input
        type="checkbox"
        id={id}
        class={extra}
        checked={checked}
        disabled={disabled ?? !onChange}
        onChange={(event) => onChange?.((event.currentTarget as HTMLInputElement).checked)}
      />
      <label for={id}>{children}</label>
    </>
  );
}

export interface RadioProps {
  id: string;
  name: string;
  checked: boolean;
  onChange: () => void;
  /** The label, beside the dot. */
  children: ComponentChildren;
}

/** A radio and its label, as siblings: one of a list of exclusive choices. */
export function Radio({ id, name, checked, onChange, children }: RadioProps) {
  return (
    <>
      <input type="radio" id={id} name={name} checked={checked} onChange={onChange} />
      <label for={id}>{children}</label>
    </>
  );
}

export interface ChipProps {
  pressed: boolean;
  onChange?: (pressed: boolean) => void;
  children: ComponentChildren;
}

/** A pressable chip, `aria-pressed` while it's on. */
export function Chip({ pressed, onChange, children }: ChipProps) {
  return (
    <button type="button" class="chip" aria-pressed={pressed} disabled={!onChange} onClick={() => onChange?.(!pressed)}>
      {children}
    </button>
  );
}

export interface ToggleProps {
  checked: boolean;
  onChange?: (checked: boolean) => void;
  children: ComponentChildren;
}

/** A switch: its label, and a track that fills while it's on. */
export function Toggle({ checked, onChange, children }: ToggleProps) {
  return (
    <button type="button" role="switch" class="toggle" aria-checked={checked} disabled={!onChange} onClick={() => onChange?.(!checked)}>
      <span class="toggle__track" aria-hidden="true" />
      {children}
    </button>
  );
}

export interface PressButtonProps {
  pressed: boolean;
  onChange: (pressed: boolean) => void;
  class: string;
  children: ComponentChildren;
}

/** A button that stays pressed while its setting is on, `aria-pressed` and marked active, in its caller's look. */
export function PressButton({ pressed, onChange, class: extra, children }: PressButtonProps) {
  return (
    <button type="button" class={extra} aria-pressed={pressed} data-active={pressed || undefined} onClick={() => onChange(!pressed)}>
      {children}
    </button>
  );
}

export interface SegmentedProps<T extends string> {
  /** The group's accessible name. */
  label: string;
  options: { value: T; children: ComponentChildren }[];
  value: T;
  onChange?: (value: T) => void;
  class?: string;
}

/** A segmented control: one choice of a few, as pressed buttons in one bordered group. */
export function Segmented<T extends string>({ label, options, value, onChange, class: extra }: SegmentedProps<T>) {
  return (
    <div class={['segmented', extra].filter(Boolean).join(' ')} role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" class="segmented__option" aria-pressed={option.value === value} onClick={() => onChange?.(option.value)}>
          {option.children}
        </button>
      ))}
    </div>
  );
}

export type SegmentedControlProps<T extends string> = SegmentedProps<T>;
export const SegmentedControl = Segmented;

/** A removable chip: a value in force, named "Remove …" for a screen reader, that a click removes. */
export function RemoveChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button type="button" class="filter-chip" aria-label={`Remove ${label}`} onClick={onRemove}>
      {label}
      <span aria-hidden="true"> ×</span>
    </button>
  );
}

export interface SortButtonProps {
  /** The direction it sorts in now, if its column is the sort. */
  direction?: 'asc' | 'desc';
  onClick: () => void;
  class: string;
  children: ComponentChildren;
}

/** A column header's sort button: its label, then an arrow for the direction while its column is the sort. */
export function SortButton({ direction, onClick, class: extra, children }: SortButtonProps) {
  return (
    <button type="button" class={extra} onClick={onClick}>
      {children}
      {direction !== undefined && <span aria-hidden="true">{direction === 'asc' ? ' ↑' : ' ↓'}</span>}
    </button>
  );
}
