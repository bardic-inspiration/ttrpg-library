// Chip primitives for page forms (docs/site/create.md#page-forms): ToggleChip, CycleChip,
// ChipSet, AbilityChips, and what joins the abilities picked, built on the shared Chip component.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Chip } from '#site/components/shared/Controls.tsx';
import ListPick from './ListPick.tsx';
import type { Ability } from '#rulesets/dnd-5e-2024/types.ts';
import { name as vocabularyName, valuesOf } from '#site/rulesets/dnd-5e-2024/lib/wording.ts';

export interface ToggleChipProps {
  /** Printed label and accessible name. */
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
  path?: string;
  /** What a label cut short stands for, such as an ability's full name. */
  title?: string;
}

/** A chip that turns one value on and off, with `aria-pressed`. */
export function ToggleChip({ label, value, onChange, path, title }: ToggleChipProps) {
  return (
    <Chip
      as="toggle"
      tone="type"
      pressed={value}
      onChange={onChange}
      class="page-chip"
      data-control-path={path}
      {...(title && { title })}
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
  /** What the chip is for, where its value doesn't say; the label and value without one. */
  title?: string;
}

/** A chip that cycles through a small list of values on click and announces its new value. */
export function CycleChip<T = string>({ label, value, options, onChange, path, title }: CycleChipProps<T>) {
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
    <span class="page-cycle-chip">
      <Chip
        as="toggle"
        tone="type"
        onPress={cycle}
        title={title ?? `${label}: ${current?.label ?? ''}`}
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

export const ABILITIES = valuesOf<Ability>('ability').map((id) => ({ id, label: id.toUpperCase(), name: vocabularyName('ability', id) }));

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
}

/** The six abilities as a set of chips, cut short on the chip. */
export function AbilityChips({ join, ...props }: AbilityChipsProps) {
  return (
    <ChipSet {...props} class="page-ability-chips" options={ABILITIES.map((ab) => ({ value: ab.id, label: ab.label, title: ab.name }))}>
      {join && <span class="page-ability-chips__join">{join}</span>}
    </ChipSet>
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
  /** The choices, in the order the picks are kept in. */
  options: readonly { value: string; label: string; title?: string }[];
  value: readonly string[] | undefined;
  onChange: (next: string[]) => void;
  /** The most that may be picked: a chip pressed past it stays off. */
  max?: number;
  /** Accessible name of a box for a value the options don't list, such as a qualified damage type. */
  other?: string;
  path?: string;
  class?: string;
  /** Printed after the chips. */
  children?: ComponentChildren;
}

/**
 * A toggle per option, each value outside them as its own pressed chip, and a box to add one. The picks are given in the
 * options' order, whatever the order pressed, with those outside the options after them.
 */
export function ChipSet({ label, options, value = [], onChange, max, other, path, class: layout = 'page-chip-group', children }: ChipSetProps) {
  const [text, setText] = useState('');
  const known = new Set(options.map((option) => option.value));
  const all = [...options, ...value.filter((item) => !known.has(item)).map((item) => ({ value: item, label: item, title: undefined }))];
  const place = (item: string) => (known.has(item) ? options.findIndex((option) => option.value === item) : options.length);
  const pick = (item: string) => {
    if (value.includes(item) || (max !== undefined && value.length >= max)) return;
    onChange([...value, item].sort((a, b) => place(a) - place(b)));
  };
  const add = () => {
    const next = text.trim();
    if (next) pick(next);
    setText('');
  };
  return (
    <div class={layout} role="group" aria-label={label} data-control-path={path}>
      {all.map((option) => (
        <ToggleChip
          key={option.value}
          label={option.label}
          value={value.includes(option.value)}
          onChange={(on) => (on ? pick(option.value) : onChange(value.filter((item) => item !== option.value)))}
          {...(option.title && { title: option.title })}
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
      {children}
    </div>
  );
}
