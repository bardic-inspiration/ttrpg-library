import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import GalleryPlaceholder from '#site/components/gallery/GalleryPlaceholder.tsx';

describe('the list while the library loads (docs/site/gallery.md#gallery "Loading")', () => {
  it('stands in the toolbar and the empty active filters bar, so the results don’t move when it arrives', () => {
    const html = renderToString(h(GalleryPlaceholder, { type: 'class', hero: () => undefined }));
    expect(html).toMatch(/class="toolbar .*class="active-filters" data-empty.*gallery-placeholder__rows/);
  });
});
