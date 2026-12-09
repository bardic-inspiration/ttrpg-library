// Sheet for Preact pages (docs/styling.md#shared-components "Sheet"): the same surface as Sheet.astro.
import type { ComponentChildren } from 'preact';
import './shared.css';

export interface SheetProps {
  as?: 'article' | 'section' | 'div';
  class?: string;
  label?: string;
  children: ComponentChildren;
}

export default function Sheet({ as: Tag = 'article', class: extra, label, children }: SheetProps) {
  return (
    <Tag class={['sheet', extra].filter(Boolean).join(' ')} aria-label={label}>
      {children}
    </Tag>
  );
}
