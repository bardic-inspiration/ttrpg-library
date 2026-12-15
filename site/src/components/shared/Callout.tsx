// Callout (docs/site/components.md#component-reference): a boxed passage. `note` is the tinted inset note box,
// its title in the entry's accent. `read-aloud` is the italic boxed text a part reads aloud, with an
// accent bar. Its title is a <p>, not a heading, so a detail page's outline stays clean.
import type { ComponentChildren } from 'preact';
import './shared.css';

interface Props {
  variant?: 'note' | 'read-aloud';
  title?: string;
  class?: string;
  children?: ComponentChildren;
}

export default function Callout({ variant = 'note', title, class: extra, children }: Props) {
  const classes = ['callout', variant === 'read-aloud' && 'callout--read-aloud', extra].filter(Boolean).join(' ');
  return (
    <div class={classes}>
      {title !== undefined && title !== '' && <p class="callout__title">{title}</p>}
      <div class="callout__body">{children}</div>
    </div>
  );
}
