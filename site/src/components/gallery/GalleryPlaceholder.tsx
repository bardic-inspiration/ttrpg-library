// What a list shows until library.json arrives (docs/site/gallery.md#gallery "Loading"): its hero,
// then blank blocks the size of the toolbar, the active filters bar when reserved, and the rows, so the page doesn't jump.
import type { ComponentChildren, VNode } from 'preact';

export interface GalleryPlaceholderProps {
  type?: string | undefined;
  narrowed?: boolean;
  hero: (summary: ComponentChildren, corner?: ComponentChildren) => VNode | undefined | '' | false;
}

const blocks = (count: number, kind: string) =>
  Array.from({ length: count }, (_, i) => <span key={i} class={`gallery-placeholder__block gallery-placeholder__block--${kind}`} />);

export default function GalleryPlaceholder({ type, hero, narrowed }: GalleryPlaceholderProps) {
  // The static build has no query. Hydration reuses its attributes, so reconcile the bar
  // with the browser's parsed URL as soon as the placeholder attaches.
  const reserve = (bar: HTMLDivElement | null) => {
    bar?.toggleAttribute('data-empty', !narrowed);
  };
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
        <div ref={reserve} class="active-filters" data-empty={narrowed ? undefined : ''} aria-hidden="true" />
        <div class="gallery-placeholder__rows" aria-hidden="true">{blocks(8, 'row')}</div>
        <p class="visually-hidden" role="status">Loading the library…</p>
      </div>
    </div>
  );
}
