// Buttons (docs/site/components.md#component-reference "Buttons"): the fixed set of variants. Primary is a place's one main action, first in its row;
// secondary is every other action; icon is an icon alone, named by `label`; ghost has no border or
// ground until hovered, and with a `label` is an icon alone too; link reads as a link in running
// text, a minor action set apart from the buttons beside it. Any variant can carry a count badge.
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentChildren } from 'preact';
import './shared.css';
import Count from './Count.tsx';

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
export const countBadge = (count: number) => <Count value={count} />;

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

export type LinkButtonProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'class' | 'label' | 'role'> & {
  variant?: ButtonVariant;
  class?: string;
  label?: string;
  href: string;
  children: ComponentChildren;
};

/** A button that navigates: Button's look on a link, as a pager's previous and next. */
export function LinkButton({ variant = 'secondary', class: extra, label, children, ...rest }: LinkButtonProps) {
  return (
    <a class={buttonClass(variant, extra, label)} {...(iconOnly(variant, label) && label ? { 'aria-label': label } : {})} {...rest}>
      {children}
    </a>
  );
}
