// Sheet (docs/site/components.md#component-reference "Sheet"): the raised page surface that holds a detail
// page's entry and a rules page's chapter, with one border, radius, shadow, and padding. Other attributes
// pass through to the element.
import type { ComponentChildren, HTMLAttributes } from 'preact';
import './shared.css';

export type SheetProps = Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'label' | 'children'> & {
  as?: 'article' | 'section' | 'div';
  class?: string;
  label?: string;
  children: ComponentChildren;
};

export default function Sheet({ as, class: extra, label, children, ...rest }: SheetProps) {
  const Tag = (as ?? 'article') as 'div';
  return (
    <Tag {...rest} class={['sheet', extra].filter(Boolean).join(' ')} aria-label={label}>
      {children}
    </Tag>
  );
}
