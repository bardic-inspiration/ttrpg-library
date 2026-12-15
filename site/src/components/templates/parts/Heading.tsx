// A heading at a level chosen by the page, so a template nests under the
// page's own headings (h1 on a detail page, deeper on the style guide).
import type { ComponentChildren } from 'preact';

interface Props {
  level: number;
  id?: string;
  class?: string;
  children?: ComponentChildren;
}

export default function Heading({ level, id, class: className, children }: Props) {
  const Tag = `h${Math.min(Math.max(level, 1), 6)}` as 'h1';
  return (
    <Tag id={id} class={className}>
      {children}
    </Tag>
  );
}
