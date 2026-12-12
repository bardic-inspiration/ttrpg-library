// Copy link (docs/site/components.md#component-reference "CopyLinkButton"): the one helper behind every
// copy-link control. It copies a URL and confirms or reports refusal in the toast. A control's
// `target` is the page's own section id or a full href; `copyHref` makes either one a URL.

import { showToast } from './toast.ts';

/** A clipboard that can take text, as `navigator.clipboard` does. */
export type Clipboard = { writeText(text: string): Promise<void> };

/** The URL a copy-link target names: an href as given, a section id as a link into this page, none as this page. */
export function copyHref(
  target?: string,
  here: { href: string; origin: string; pathname: string } = typeof location === 'undefined' ? { href: '', origin: '', pathname: '' } : location,
): string {
  if (target === undefined) return here.href;
  return /[/:]/.test(target) ? target : `${here.origin}${here.pathname}#${target}`;
}

/** Copies `href` and confirms in the toast ("Link copied", or "Link to Grappled copied" with a `title`). */
export async function copyLink(
  href: string,
  title?: string,
  clipboard: Clipboard | undefined = typeof navigator === 'undefined' ? undefined : navigator.clipboard,
  toast: (message: string) => void = showToast,
): Promise<boolean> {
  if (!clipboard?.writeText) {
    toast("Copying isn't allowed here");
    return false;
  }
  try {
    await clipboard.writeText(href);
    toast(title ? `Link to ${title} copied` : 'Link copied');
    return true;
  } catch {
    toast("Copying isn't allowed here");
    return false;
  }
}

/**
 * Wires the copy-link buttons in static markup (`data-copy-id` for a section of this page,
 * `data-copy-href` for a full URL) through one listener on `root`. A button its own island
 * handles has already prevented the default, and is skipped.
 */
export function initCopyLinks(root: HTMLElement): void {
  root.addEventListener('click', (event) => {
    if (event.defaultPrevented) return;
    const button = (event.target instanceof Element ? event.target : null)?.closest<HTMLElement>('[data-copy-id], [data-copy-href]');
    if (!button) return;
    const target = button.getAttribute('data-copy-id') ?? button.getAttribute('data-copy-href') ?? undefined;
    const title = button.getAttribute('data-copy-title') ?? undefined;
    if (target) void copyLink(copyHref(target), title);
  });
}
