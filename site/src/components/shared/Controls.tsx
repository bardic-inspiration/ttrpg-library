// The checkbox, chip, and toggle controls (docs/site/components.md#component-reference "Controls"). A checkbox
// is one of a list of independent choices; a chip is one value of a small range, shown as the value
// alone; a toggle is one setting of the view, on or off by itself.
import type { ComponentChildren } from 'preact';
import Count from './Count.tsx';
import { passedAttrs } from './Tag.tsx';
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
  /** How it behaves: `toggle` presses on and off, `link` goes to `href`, `removable` is a value in force a click removes, `static` is a plain mark. */
  as?: 'toggle' | 'link' | 'removable' | 'static';
  /** Its color: `rule` for a rule's term, `type` in the nearest data-type accent, `neutral` in ink, `suggestion` an outline and tint in the type accent, for what the create forms suggest. */
  tone?: 'rule' | 'type' | 'neutral' | 'suggestion';
  /** Its shape: `pill` (the default), or `tag`, a card-stock tag the width of its cell, its dyed end and tail drawn around the text. */
  layout?: 'pill' | 'tag';
  href?: string;
  pressed?: boolean;
  onChange?: (pressed: boolean) => void;
  onRemove?: () => void;
  /** With `as="toggle"` and no `pressed`: a button that acts when clicked, not one that stays on. */
  onPress?: () => void;
  count?: number;
  /** Markup for a chip whose text holds links or emphasis, from data the build has rendered. */
  html?: string;
  /** Plain text, as Astro passes it: Astro passes no children to Preact. */
  text?: string;
  class?: string;
  title?: string;
  children?: ComponentChildren;
  [attr: `data-${string}`]: string | undefined;
}

/**
 * A chip: one value as a pill. A toggle is `aria-pressed` while on; a removable chip is named
 * "Remove …" for a screen reader.
 */
export function Chip({ as = 'toggle', tone = 'neutral', layout = 'pill', href, pressed, onChange, onRemove, onPress, count, html, text, class: extra, title, children, ...rest }: ChipProps) {
  const cls = ['chip', `chip--${tone}`, layout === 'tag' && 'chip--tag', extra].filter(Boolean).join(' ');
  const content = html !== undefined ? <span dangerouslySetInnerHTML={{ __html: html }} /> : (children ?? text);
  const body =
    layout === 'tag' ? (
      <>
        <span class="chip__end" aria-hidden="true" />
        <span class="chip__label">{content}</span>
        <span class="chip__tail" aria-hidden="true" />
      </>
    ) : (
      content
    );
  const tail = count !== undefined && <Count value={count} variant="plain" />;
  if (as === 'link')
    return (
      <a class={cls} href={href} title={title} {...passedAttrs(rest)}>
        {body}
        {tail}
      </a>
    );
  if (as === 'static')
    return (
      <span class={cls} title={title} {...passedAttrs(rest)}>
        {body}
        {tail}
      </span>
    );
  if (as === 'removable') {
    const name = typeof content === 'string' ? content : (title ?? '');
    return (
      <button type="button" class={cls} aria-label={`Remove ${name}`} onClick={onRemove} {...passedAttrs(rest)}>
        {body}
        <span aria-hidden="true"> ×</span>
      </button>
    );
  }
  if (pressed === undefined)
    return (
      <button type="button" class={cls} title={title} onClick={onPress} {...passedAttrs(rest)}>
        {body}
        {tail}
      </button>
    );
  return (
    <button type="button" class={cls} aria-pressed={pressed} disabled={!onChange} title={title} onClick={() => onChange?.(!pressed)} {...passedAttrs(rest)}>
      {body}
      {tail}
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
