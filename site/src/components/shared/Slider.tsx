// Slider (docs/site/components.md#component-reference): native range input with its label and optional ticks.
import './shared.css';

export interface SliderProps {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  ticks?: (string | number)[];
  valueText?: string;
  onChange?: (value: number) => void;
  disabled?: boolean;
  class?: string;
}

export default function Slider({
  id,
  label,
  min,
  max,
  step,
  value,
  ticks,
  valueText,
  onChange,
  disabled,
  class: extra,
}: SliderProps) {
  const handle = (event: Event) => {
    const next = Number((event.currentTarget as HTMLInputElement).value);
    if (!Number.isNaN(next)) onChange?.(next);
  };

  return (
    <div class={['slider', extra].filter(Boolean).join(' ')}>
      <label class="slider__label" for={id}>
        {label}
      </label>
      <div class="slider__control">
        <input
          id={id}
          class="slider__input"
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={valueText}
          disabled={disabled || undefined}
          onInput={handle}
          onChange={handle}
        />
        {ticks && ticks.length > 0 && (
          <div class="slider__ticks" aria-hidden="true">
            {ticks.map((tick) => (
              <span>{tick}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
