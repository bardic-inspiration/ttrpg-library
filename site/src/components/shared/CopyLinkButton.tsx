// CopyLinkButton (docs/site/components.md#component-reference "CopyLinkButton"): the one copy-link control.
// `target` is a section id on this page or a full href (none copies this page's URL), `title`
// names what is copied in the toast, and `variant` is an icon alone (a section's heading) or a
// labeled button. An island copies on click; rendered statically from Astro, the button carries
// `data-copy-id` or `data-copy-href` for `initCopyLinks` to handle.
import LinkIcon from '#site/icons/Link.tsx';
import { copyHref, copyLink } from '#site/lib/shared/copy-link.ts';
import Button, { type ButtonVariant } from './Button.tsx';

export interface CopyLinkButtonProps {
  target?: string;
  title?: string;
  variant?: 'icon' | 'labeled';
  /** The button's look; a ghost button by default. */
  buttonVariant?: ButtonVariant;
  /** The accessible name of the icon, or of a labeled button whose name is more than its text. */
  label?: string;
  class?: string;
}

export default function CopyLinkButton({ target, title, variant = 'icon', buttonVariant = 'ghost', label = 'Copy link', class: extra }: CopyLinkButtonProps) {
  const isHref = target !== undefined && /[/:]/.test(target);
  const data = {
    ...(target !== undefined && { [isHref ? 'data-copy-href' : 'data-copy-id']: target }),
    ...(title !== undefined && { 'data-copy-title': title }),
  };
  const onClick = (event: Event) => {
    event.preventDefault();
    void copyLink(copyHref(target), title);
  };
  return variant === 'icon' ? (
    <Button variant="ghost" class={extra} label={label} onClick={onClick} {...data}>
      <LinkIcon />
    </Button>
  ) : (
    <Button variant={buttonVariant} class={extra} {...(label !== 'Copy link' && { 'aria-label': label })} onClick={onClick} {...data}>
      <LinkIcon />
      <span class="button__label">Copy link</span>
    </Button>
  );
}
