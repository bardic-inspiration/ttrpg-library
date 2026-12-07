// Callout (docs/styling.md#shared-components): tinted inset note box with optional uppercase title.
// Uses <p> rather than heading tags so detail-page bodyHeadings() outline stays clean.
import type { ComponentChildren } from 'preact';
import './shared.css';

export interface CalloutProps {
  title?: string;
  class?: string;
  children: ComponentChildren;
}

export default function Callout({ title, class: extra, children }: CalloutProps) {
  return (
    <div class={['callout', extra].filter(Boolean).join(' ')}>
      {title !== undefined && title !== '' && <p class="callout__title">{title}</p>}
      <div class="callout__body">{children}</div>
    </div>
  );
}
