// Chip primitives for page forms (docs/site/create.md#page-forms): ToggleChip, CycleChip,
// AbilityChips, and what joins its picks, built on the shared Chip component.
import { useState } from 'preact/hooks';
import { Chip } from '#site/components/shared/Controls.tsx';
import ListPick from './ListPick.tsx';

export interface ToggleChipProps {
  /** Printed label and accessible name. */
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
  path?: string;
  class?: string;
}

/** A chip that turns one value on and off, with `aria-pressed`. */
export function ToggleChip({ label, value, onChange, path, class: extra }: ToggleChipProps) {
  return (
    <Chip
      as="toggle"
      tone="type"
      pressed={value}
      onChange={onChange}
      class={['page-chip', extra].filter(Boolean).join(' ')}
      data-control-path={path}
    >
      {label}
    </Chip>
  );
}

export interface CycleOption<T = string> {
  value: T;
  label: string;
}

export interface CycleChipProps<T = string> {
  /** Accessible name (e.g. "Hit die"). */
  label: string;
  value: T;
  options: readonly (T | CycleOption<T>)[];
  onChange: (next: T) => void;
  path?: string;
  class?: string;
}

/** A chip that cycles through a small list of values on click and announces its new value. */
export function CycleChip<T = string>({ label, value, options, onChange, path, class: extra }: CycleChipProps<T>) {
  const [announcement, setAnnouncement] = useState('');
  const normalized: CycleOption<T>[] = options.map((opt) =>
    typeof opt === 'object' && opt !== null && 'value' in opt ? (opt as CycleOption<T>) : { value: opt as T, label: String(opt) },
  );
  const index = Math.max(0, normalized.findIndex((opt) => opt.value === value));
  const current = normalized[index] ?? normalized[0];

  const cycle = () => {
    if (normalized.length === 0) return;
    const next = normalized[(index + 1) % normalized.length]!;
    onChange(next.value);
    setAnnouncement(`${label}: ${next.label}`);
  };

  return (
    <span class={['page-cycle-chip', extra].filter(Boolean).join(' ')}>
      <Chip
        as="toggle"
        tone="type"
        onPress={cycle}
        title={`${label}: ${current?.label ?? ''}`}
        data-control-path={path}
      >
        <span class="visually-hidden">{label}: </span>
        {current?.label ?? ''}
      </Chip>
      <span class="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </span>
    </span>
  );
}

export const ABILITIES = [
  { id: 'str', label: 'STR', name: 'Strength' },
  { id: 'dex', label: 'DEX', name: 'Dexterity' },
  { id: 'con', label: 'CON', name: 'Constitution' },
  { id: 'int', label: 'INT', name: 'Intelligence' },
  { id: 'wis', label: 'WIS', name: 'Wisdom' },
  { id: 'cha', label: 'CHA', name: 'Charisma' },
] as const;

export type AbilityId = (typeof ABILITIES)[number]['id'];

export interface AbilityChipsProps {
  /** Accessible group name. */
  label: string;
  value: readonly string[];
  onChange: (next: string[]) => void;
  /** Maximum number of abilities that may be selected. */
  max?: number;
  /** Optional join word printed beside the picks (e.g. "either one", "both"). */
  join?: string;
  path?: string;
  class?: string;
}

/** The six ability chips, with optional `max` picks and an optional join word. */
export function AbilityChips({ label, value, onChange, max, join, path, class: extra }: AbilityChipsProps) {
  const toggle = (id: string, pressed: boolean) => {
    if (pressed) {
      if (value.includes(id)) return;
      if (max !== undefined && value.length >= max) return;
      onChange([...value, id]);
    } else {
      onChange(value.filter((item) => item !== id));
    }
  };

  return (
    <div class={['page-ability-chips', extra].filter(Boolean).join(' ')} role="group" aria-label={label} data-control-path={path}>
      {ABILITIES.map((ab) => {
        const pressed = value.includes(ab.id);
        return (
          <Chip
            key={ab.id}
            as="toggle"
            tone="type"
            pressed={pressed}
            title={ab.name}
            onChange={(next) => toggle(ab.id, next)}
          >
            {ab.label}
          </Chip>
        );
      })}
      {join && <span class="page-ability-chips__join">{join}</span>}
    </div>
  );
}

export interface AbilityJoinProps {
  /** Accessible name of the "or" or "and". */
  label: string;
  abilities: readonly string[];
  value: 'or' | 'and';
  onChange: (join: 'or' | 'and') => void;
  path?: string;
}

/** Two or more picked abilities as they print, "Strength or Dexterity", whose "or" is a choice of "or" and "and". */
export function AbilityJoin({ label, abilities, value, onChange, path }: AbilityJoinProps) {
  const names = abilities.map((id) => ABILITIES.find((ability) => ability.id === id)?.name ?? id);
  return (
    <span class="page-ability-join">
      {names.length > 2 ? `${names.slice(0, -1).join(', ')},` : names[0]}{' '}
      <ListPick label={label} value={value} options={['or', 'and']} onChange={(join) => onChange(join as 'or' | 'and')} {...(path && { path })} />{' '}
      {names[names.length - 1]}
    </span>
  );
}

export interface ChipSetProps {
  /** Accessible group name. */
  label: string;
  options: readonly { value: string; label: string }[];
  value: readonly string[] | undefined;
  onChange: (next: string[]) => void;
  /** Accessible name of a box for a value the options don't list, such as a qualified damage type. */
  other?: string;
  path?: string;
}

/** A toggle per option, each value outside them as its own pressed chip, and a box to add one. */
export function ChipSet({ label, options, value = [], onChange, other, path }: ChipSetProps) {
  const [text, setText] = useState('');
  const known = new Set(options.map((option) => option.value));
  const all = [...options, ...value.filter((item) => !known.has(item)).map((item) => ({ value: item, label: item }))];
  const add = () => {
    const next = text.trim();
    if (next && !value.includes(next)) onChange([...value, next]);
    setText('');
  };
  return (
    <div class="page-chip-group" role="group" aria-label={label} data-control-path={path}>
      {all.map((option) => (
        <ToggleChip
          key={option.value}
          label={option.label}
          value={value.includes(option.value)}
          onChange={(on) => onChange(on ? [...value, option.value] : value.filter((item) => item !== option.value))}
        />
      ))}
      {other && (
        <input
          type="text"
          class="page-edit-text"
          aria-label={other}
          placeholder="Other…"
          value={text}
          onInput={(event) => setText(event.currentTarget.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            add();
          }}
        />
      )}
    </div>
  );
}
