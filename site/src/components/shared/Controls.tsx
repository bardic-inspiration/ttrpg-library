// The checkbox, chip, toggle, range slider, and searchable multi-select controls
// (docs/styling.md#shared-components "Controls").
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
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

export interface ChipProps {
  pressed: boolean;
  onChange?: (pressed: boolean) => void;
  children: ComponentChildren;
  class?: string;
  /** Rarity key (`data-rarity`) for accent coloring on rarity chips. */
  rarity?: string;
  /** Spell school key (`data-school`) for accent coloring on school chips. */
  school?: string;
  title?: string;
}

/** A pressable chip, `aria-pressed` while it's on. */
export function Chip({ pressed, onChange, children, class: extra, rarity, school, title }: ChipProps) {
  return (
    <button
      type="button"
      class={['chip', extra].filter(Boolean).join(' ')}
      aria-pressed={pressed}
      data-rarity={rarity}
      data-school={school}
      title={title}
      disabled={!onChange}
      onClick={() => onChange?.(!pressed)}
    >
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

export interface RangeSliderProps {
  id: string;
  label: string;
  /** Sorted discrete numeric stops. */
  stops: number[];
  /** Current active minimum, or undefined when at the lowest stop. */
  min: number | undefined;
  /** Current active maximum, or undefined when at the highest stop. */
  max: number | undefined;
  /** Formats a stop value for display and aria-valuetext. */
  format: (n: number) => string;
  onChange: (min: number | undefined, max: number | undefined) => void;
}

const nearestIndex = (stops: number[], value: number | undefined, fallback: number): number => {
  if (value === undefined || stops.length === 0) return fallback;
  let best = 0;
  let dist = Math.abs(stops[0]! - value);
  for (let i = 1; i < stops.length; i++) {
    const d = Math.abs(stops[i]! - value);
    if (d < dist) {
      best = i;
      dist = d;
    }
  }
  return best;
};

/**
 * A two-grip min/max range slider over discrete sorted stops. Moving either thumb updates the
 * range immediately; returning both thumbs to the outer stops clears the filter.
 */
export function RangeSlider({ id, label, stops, min, max, format, onChange }: RangeSliderProps) {
  const last = Math.max(0, stops.length - 1);
  const rawMin = nearestIndex(stops, min, 0);
  const rawMax = nearestIndex(stops, max, last);
  const minIdx = Math.min(rawMin, rawMax);
  const maxIdx = Math.max(rawMin, rawMax);
  const minVal = stops[minIdx] ?? 0;
  const maxVal = stops[maxIdx] ?? 0;
  const startPct = last === 0 ? 0 : (minIdx / last) * 100;
  const endPct = last === 0 ? 100 : (maxIdx / last) * 100;

  const commit = (nextMinIdx: number, nextMaxIdx: number) => {
    const nextMin = nextMinIdx <= 0 ? undefined : stops[nextMinIdx];
    const nextMax = nextMaxIdx >= last ? undefined : stops[nextMaxIdx];
    onChange(nextMin, nextMax);
  };

  return (
    <div class="range-slider">
      <div class="range-slider__readout" aria-hidden="true">
        <span>{format(minVal)}</span>
        <span>{format(maxVal)}</span>
      </div>
      <div
        class="range-slider__track"
        style={{
          '--range-start': `${startPct}%`,
          '--range-end': `${endPct}%`,
        }}
      >
        <div class="range-slider__fill" aria-hidden="true" />
        <input
          id={`${id}-min`}
          class="range-slider__input range-slider__input--min"
          type="range"
          min={0}
          max={last}
          step={1}
          value={minIdx}
          disabled={last === 0}
          aria-label={`Minimum ${label}`}
          aria-valuetext={format(minVal)}
          onInput={(e) => {
            const next = Math.min(Number((e.currentTarget as HTMLInputElement).value), maxIdx);
            commit(next, maxIdx);
          }}
        />
        <input
          id={`${id}-max`}
          class="range-slider__input range-slider__input--max"
          type="range"
          min={0}
          max={last}
          step={1}
          value={maxIdx}
          disabled={last === 0}
          aria-label={`Maximum ${label}`}
          aria-valuetext={format(maxVal)}
          onInput={(e) => {
            const next = Math.max(Number((e.currentTarget as HTMLInputElement).value), minIdx);
            commit(minIdx, next);
          }}
        />
      </div>
    </div>
  );
}

export interface MultiSelectOption {
  key: string;
  label: string;
  count: number;
  selected: boolean;
}

export interface MultiSelectProps {
  id: string;
  label: string;
  options: MultiSelectOption[];
  onToggle: (key: string) => void;
  /** Compact inline layout: label and dropdown trigger sit on one row. */
  inline?: boolean;
  /** Placeholder shown on the trigger when nothing is selected. */
  placeholder?: string;
}

/**
 * A searchable dropdown of checkboxes styled to match native `<select>` controls. Clicking or
 * tapping opens the panel with a search field at the top; each option sits on one non-wrapping
 * line that truncates and scrolls horizontally on hover if needed.
 */
export function MultiSelect({ id, label, options, onToggle, inline = false, placeholder = 'Any' }: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const chosen = options.filter((o) => o.selected);
  const fold = (s: string) => s.trim().toLowerCase();
  const filtered = query.trim() === '' ? options : options.filter((o) => fold(o.label).includes(fold(query)));

  useEffect(() => {
    if (open) searchRef.current?.focus();
    else setQuery('');
  }, [open]);

  const close = (refocus: boolean) => {
    if (!open) return;
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  const summary =
    chosen.length === 0 ? placeholder : chosen.length === 1 ? chosen[0]!.label : `${chosen.length} selected`;

  return (
    <div
      class={['multiselect', inline && 'multiselect--inline'].filter(Boolean).join(' ')}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close(true);
        }
      }}
      onFocusOut={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!next || !(event.currentTarget as HTMLElement).contains(next)) close(false);
      }}
    >
      <label class={inline ? 'multiselect__label' : 'menu__label'} for={`${id}-trigger`}>
        {label}
      </label>
      <div class="multiselect__control">
        <button
          ref={triggerRef}
          id={`${id}-trigger`}
          type="button"
          class="multiselect__trigger"
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => setOpen(!open)}
        >
          <span class="multiselect__summary">{summary}</span>
          <span class="multiselect__caret" aria-hidden="true" />
        </button>
        <div id={`${id}-panel`} class="multiselect__panel" role="group" aria-label={label} hidden={!open}>
          <input
            ref={searchRef}
            id={`${id}-search`}
            class="multiselect__search"
            type="search"
            placeholder={`Search ${label.toLowerCase()}…`}
            aria-label={`Search ${label}`}
            value={query}
            onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)}
          />
          {filtered.length > 0 ? (
            <ul class="multiselect__list">
              {filtered.map((opt) => (
                <li key={opt.key} class="multiselect__item">
                  <Checkbox id={`${id}-opt-${opt.key.replace(/[^a-z0-9-]/gi, '-')}`} checked={opt.selected} onChange={() => onToggle(opt.key)}>
                    <span class="multiselect__text">{opt.label}</span>{' '}
                    <span class="menu__count">
                      ({opt.count}
                      <span class="visually-hidden"> {opt.count === 1 ? 'entry' : 'entries'}</span>)
                    </span>
                  </Checkbox>
                </li>
              ))}
            </ul>
          ) : (
            <p class="multiselect__empty">No matches</p>
          )}
        </div>
      </div>
    </div>
  );
}
