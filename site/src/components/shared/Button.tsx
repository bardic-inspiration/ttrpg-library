// Buttons (docs/styling.md#shared-components "Buttons"): the fixed set of variants. Primary is a place's one main action, first in its row;
// secondary is every other action; icon is an icon alone, named by `label`; ghost has no border or
// ground until hovered, and with a `label` is an icon alone too; link reads as a link in running
// text, a minor action set apart from the buttons beside it. Any variant can carry a count badge.
import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import './shared.css';

export type ButtonVariant = 'primary' | 'secondary' | 'icon' | 'ghost' | 'link';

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
