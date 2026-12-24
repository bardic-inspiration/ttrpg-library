// The parts every editor card and margin panel is laid out with (docs/site/create.md#page-forms): `Fields` lines up labels beside
// their controls, `Field` is one of them, `Row` is one item of a list with its × at the end, `RemoveButton` is that ×, and `Optional`
// is a value an entry may leave out.
import { itemOf, keepFocus } from '#site/components/shared/focus.ts';
import type { ComponentChildren } from 'preact';
import Button from '#site/components/shared/Button.tsx';
import CloseIcon from '#site/icons/Close.tsx';
import GhostAdd from './GhostAdd.tsx';

export interface FieldProps {
  /** The printed label. The control inside carries its own accessible name. */
  label: string;
  /** The label sits over the control, which takes the full width: prose, and a list of rows. */
  stacked?: boolean;
  path?: string;
  children: ComponentChildren;
}

/** A label and its control. */
export function Field({ label, stacked, path, children }: FieldProps) {
  return (
    <div class="page-field" data-stacked={stacked ? 'true' : undefined} data-control-path={path}>
      <span class="page-field__label" aria-hidden="true">
        {label}
      </span>
      <div class="page-field__control">{children}</div>
    </div>
  );
}

/** A card's fields, their labels in one column. */
export function Fields({ class: extra, children }: { class?: string; children: ComponentChildren }) {
  return <div class={extra ? `page-fields ${extra}` : 'page-fields'}>{children}</div>;
}

/** The × that takes out a row, a part, or a value; `label` says which. */
export function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="ghost" class="page-remove"
      label={label}
      onClick={(event: Event) => {
        keepFocus(itemOf(event.currentTarget as Element));
        onClick();
      }}
    >
      <CloseIcon />
    </Button>
  );
}

export interface MoveButtonsProps {
  /** What moves, named by its place, such as "damage 2". */
  name: (index: number) => string;
  index: number;
  count: number;
  onMove: (to: number) => void;
  /** A way the item can't go, where it would lose a part. */
  blocked?: { earlier?: boolean; later?: boolean };
  /** The item is a row that moves under the buttons, so focus goes with it. */
  follow?: boolean;
}

/** ↑ and ↓, for a list whose order is printed. */
export function MoveButtons({ name, index, count, onMove, blocked, follow }: MoveButtonsProps) {
  const button = (word: 'Earlier' | 'Later', to: number, disabled: boolean | undefined) => (
    <Button
      variant="ghost"
      label={`${word}: ${name(index)}`}
      disabled={to < 0 || to >= count || disabled}
      onClick={() => {
        onMove(to);
        if (!follow) return;
        const other = word === 'Earlier' ? 'Later' : 'Earlier';
        setTimeout(() => [word, other].map((each) => document.querySelector<HTMLButtonElement>(`[aria-label="${each}: ${name(to)}"]:not(:disabled)`)).find(Boolean)?.focus(), 50);
      }}
    >
      {word === 'Earlier' ? '↑' : '↓'}
    </Button>
  );
  return (
    <>
      {button('Earlier', index - 1, blocked?.earlier)}
      {button('Later', index + 1, blocked?.later)}
    </>
  );
}

export interface RowProps {
  children: ComponentChildren;
  /** What the row's × removes; a row that stays has none. */
  remove?: string;
  onRemove?: () => void;
}

/** One item of a list: its controls on a line, then its ×. */
export function Row({ children, remove, onRemove }: RowProps) {
  return (
    <div class="page-row">
      <div class="page-row__controls">{children}</div>
      {remove && onRemove && <RemoveButton label={remove} onClick={onRemove} />}
    </div>
  );
}

export interface OptionalProps {
  /** What the value is, as its add names it: "Weight". */
  label: string;
  /** Whether the entry holds it. */
  present: boolean;
  onAdd: () => void;
  onRemove: () => void;
  /** Prose: its box takes the width, with the × beside it. */
  stacked?: boolean;
  /** Control path of the add, so a problem that the value is missing leads here. */
  path?: string;
  /** The value's controls. */
  children: ComponentChildren;
}

/** A value an entry may leave out: a faint add while it does, then its controls and an ×. */
export function Optional({ label, present, onAdd, onRemove, stacked, path, children }: OptionalProps) {
  if (!present) return <GhostAdd label={label} path={path} onAdd={onAdd} />;
  const remove = <RemoveButton label={`Remove ${label.toLowerCase()}`} onClick={onRemove} />;
  if (stacked) {
    return (
      <div class="page-optional-text">
        {children}
        {remove}
      </div>
    );
  }
  return (
    <span class="page-inline-group">
      {children}
      {remove}
    </span>
  );
}
