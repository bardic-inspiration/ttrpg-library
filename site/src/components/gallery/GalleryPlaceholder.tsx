// What a list shows until library.json arrives (docs/site/gallery.md#gallery "Loading"): its hero,
// then blank blocks the size of the toolbar, the empty active filters bar, and the rows, so the page doesn't jump.
import type { ComponentChildren, VNode } from 'preact';

export interface GalleryPlaceholderProps {
  type?: string | undefined;
  hero: (summary: ComponentChildren, corner?: ComponentChildren) => VNode | undefined | '' | false;
}

const blocks = (count: number, kind: string) =>
  Array.from({ length: count }, (_, i) => <span key={i} class={`gallery-placeholder__block gallery-placeholder__block--${kind}`} />);

export default function GalleryPlaceholder({ type, hero }: GalleryPlaceholderProps) {
  const corner = (
    <div class="page-hero__buttons gallery-placeholder" aria-hidden="true">
      {blocks(1, 'corner')}
    </div>
  );
  return (
    <div class="gallery type-list" data-type={type}>
      <div class="type-list__sheet">
        {hero(<>&nbsp;</>, corner)}
        <div class="toolbar gallery-placeholder__toolbar" aria-hidden="true">
          {blocks(1, 'field')}
          {blocks(1, 'sort')}
          <div class="gallery-placeholder__filters">{blocks(6, 'filter')}</div>
        </div>
        <div class="active-filters" data-empty="" aria-hidden="true" />
        <div class="gallery-placeholder__rows" aria-hidden="true">{blocks(8, 'row')}</div>
        <p class="visually-hidden" role="status">Loading the library…</p>
      </div>
    </div>
  );
}
