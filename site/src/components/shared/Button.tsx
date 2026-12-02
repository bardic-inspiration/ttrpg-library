// Buttons (docs/styling.md#shared-components "Buttons"): the fixed set of variants, and the menu
// button that opens a small menu of choices. Primary is a place's one main action, first in its row;
// secondary is every other action; icon is an icon alone, named by `label`; ghost has no border or
// ground until hovered, and with a `label` is an icon alone too. Any variant can carry a count badge.
import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import './shared.css';

export type ButtonVariant = 'primary' | 'secondary' | 'icon' | 'ghost';

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'class' | 'type' | 'label'> & {
  variant?: ButtonVariant;
  class?: string;
  /** The accessible name of an icon or ghost button whose content is only an icon. */
  label?: string;
  /** A count badge after the content, muted at zero. */
  count?: number;
  children: ComponentChildren;
};

/** A button's count badge: white on the accent, tabular, muted at zero. */
export const countBadge = (count: number) => <span class="button__count" data-count={count}>{count}</span>;

/** Whether a button is an icon alone, named by its label: an icon button, or a ghost button with a label. */
export const iconOnly = (variant: ButtonVariant, label?: string) => variant === 'icon' || (variant === 'ghost' && label !== undefined);

export const buttonClass = (variant: ButtonVariant, extra?: string, label?: string) =>
  ['button', `button--${variant}`, variant === 'ghost' && label !== undefined ? 'button--icon' : '', extra].filter(Boolean).join(' ');

export default function Button({ variant = 'secondary', class: extra, label, count, children, ...rest }: ButtonProps) {
  return (
    <button type="button" class={buttonClass(variant, extra, label)} {...(iconOnly(variant, label) && label ? { 'aria-label': label } : {})} {...rest}>
      {children}
      {count !== undefined && countBadge(count)}
    </button>
  );
}

export interface MenuItem {
  key: string;
  label: string;
  onSelect: () => void;
}

export interface MenuButtonProps {
  /** The menu's id, unique on the page. */
  id: string;
  /** The button's content. */
  children: ComponentChildren;
  /** The menu's accessible name. */
  menuLabel: string;
  items: MenuItem[];
  disabled?: boolean;
  /** Starts with the menu open; for tests and the style guide. */
  open?: boolean;
  class?: string;
}

/**
 * A secondary button that opens a menu below it. Choosing an item closes the menu, returns focus to
 * the button, and runs the item. Escape closes it and returns focus too, and it closes when focus
 * leaves it.
 */
export function MenuButton({ id, children, menuLabel, items, disabled = false, open: initial = false, class: extra }: MenuButtonProps) {
  const [open, setOpen] = useState(initial);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) toggle.current?.focus();
  };
  return (
    <div
      class={['menu-button', extra].filter(Boolean).join(' ')}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          close(true);
        }
      }}
      onFocusOut={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!next || !(event.currentTarget as HTMLElement).contains(next)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={toggle}
        class={buttonClass('secondary')}
        aria-expanded={open}
        aria-controls={id}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {children}
      </button>
      <ul id={id} class="menu-button__menu" aria-label={menuLabel} hidden={!open || disabled}>
        {items.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              class="menu-button__item"
              onClick={() => {
                close(true);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface PopoverButtonProps {
  /** The panel's id, unique on the page. */
  id: string;
  /** The button's accessible name, when its content is an icon and a number. */
  label?: string;
  /** The button's content. */
  children: ComponentChildren;
  /** The panel's accessible name. */
  panelLabel: string;
  /** The panel's content; `close` closes it, returning focus to the button when asked. */
  panel: (close: (refocus: boolean) => void) => ComponentChildren;
  open: boolean;
  onOpen: () => void;
  /** Called whenever the panel closes: by the button, Escape, focus leaving it, or `close`. */
  onClose: () => void;
  class?: string;
  panelClass?: string;
}

/**
 * A secondary button that opens a panel of controls below it, such as the cart menu. The caller
 * holds whether it's open. Escape closes it and returns focus to the button, and it closes when
 * focus leaves it.
 */
export function PopoverButton({ id, label, children, panelLabel, panel, open, onOpen, onClose, class: extra, panelClass }: PopoverButtonProps) {
  const toggle = useRef<HTMLButtonElement>(null);
  const close = (refocus: boolean) => {
    if (!open) return;
    onClose();
    if (refocus) toggle.current?.focus();
  };
  return (
    <div
      class={['popover', extra].filter(Boolean).join(' ')}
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
      <button
        type="button"
        ref={toggle}
        class={buttonClass('secondary', 'popover__toggle')}
        aria-expanded={open}
        aria-controls={id}
        {...(label ? { 'aria-label': label } : {})}
        onClick={() => (open ? close(false) : onOpen())}
      >
        {children}
      </button>
      <div id={id} class={['popover__panel', panelClass].filter(Boolean).join(' ')} role="group" aria-label={panelLabel} hidden={!open}>
        {panel(close)}
      </div>
    </div>
  );
}
