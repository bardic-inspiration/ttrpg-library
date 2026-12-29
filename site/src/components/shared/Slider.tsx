// Slider (docs/site/components.md#component-reference): native range input with its label, optional ticks,
// and optional markers: a triangle and a short label above the track at a value, such as a character's level.
import './shared.css';

/** A point marked above the track. */
export interface SliderMarker {
  value: number;
  label: string;
}

/**
 * Where a marker sits along the track, as a CSS length: the thumb's center at `value`, inset half a
 * thumb at either end (`--slider-thumb-size`), so the marker lines up with the thumb at that value.
 */
export const markerPosition = (value: number, min: number, max: number): string =>
  `calc(var(--slider-thumb-size) / 2 + ${max > min ? (value - min) / (max - min) : 0} * (100% - var(--slider-thumb-size)))`;

export interface SliderProps {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  ticks?: (string | number)[];
  valueText?: string;
  /** Points marked above the track; none by default. */
  markers?: SliderMarker[];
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
  markers = [],
  onChange,
  disabled,
  class: extra,
}: SliderProps) {
  const numeric = ticks?.every((tick) => typeof tick === 'number');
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
        {markers.length > 0 && (
          <div class="slider__markers" aria-hidden="true">
            {markers.map((marker) => (
              <span
                key={`${marker.value}:${marker.label}`}
                class="slider__marker"
                data-value={marker.value}
                data-edge={marker.value - min < (max - min) / 6 ? 'start' : max - marker.value < (max - min) / 6 ? 'end' : undefined}
                style={{ insetInlineStart: markerPosition(marker.value, min, max) }}
              >
                {marker.label}
              </span>
            ))}
          </div>
        )}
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
          <div class="slider__ticks" data-numeric={numeric || undefined} aria-hidden="true">
            {ticks.map((tick) => (
              <span style={numeric && typeof tick === 'number' ? { insetInlineStart: markerPosition(tick, min, max) } : undefined}>{tick}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
