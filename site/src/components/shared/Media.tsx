// The one frame for art and thumbnails (docs/site/components.md#component-reference "Media"): an entry's art
// on its page and in its PNG export, on a Library card, and beside a link; a map's diagram in a
// small inset box. Rendered statically, from Astro or inside a card. `art` is the picture at the
// art ratio, taking the entry name as its alt text; `thumbnail` is a smaller, decorative frame, and
// is hidden from assistive technology when it's `decorative`. A thumbnail holds a map's diagram,
// whose labels it hides as too small to read, or a picture.
import './media.css';

export interface MediaProps {
  variant: 'art' | 'thumbnail';
  /** The picture's URL. */
  src?: string;
  /** A map's diagram, already checked and rewritten by the build (lib/diagram/markup.ts). */
  diagram?: string;
  /** The entry's name, the picture's alt text. */
  name: string;
  /** A picture that only decorates the text beside it: no alt text, hidden from assistive technology. */
  decorative?: boolean;
  /** Whether the picture loads when it nears the screen. */
  lazy?: boolean;
}

export default function Media({ variant, src, diagram, name, decorative = false, lazy = false }: MediaProps) {
  if (diagram !== undefined) {
    return <span class={`media media--${variant} media--diagram`} aria-hidden={decorative ? 'true' : undefined} dangerouslySetInnerHTML={{ __html: diagram }} />;
  }
  if (src === undefined) return null;
  return <img class={`media media--${variant}`} src={src} alt={decorative ? '' : name} loading={lazy ? 'lazy' : undefined} />;
}
