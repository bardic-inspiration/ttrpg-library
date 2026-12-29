// @vitest-environment happy-dom
import { h, hydrate, render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import GalleryPlaceholder from '#site/components/gallery/GalleryPlaceholder.tsx';

describe('the list while the library loads (docs/site/gallery.md#gallery "Loading")', () => {
  it('reserves room when the browser hydrates the static page with an active query', () => {
    const root = document.createElement('div');
    const props = { type: 'spell', hero: () => undefined };
    root.innerHTML = renderToString(h(GalleryPlaceholder, props));
    const bar = root.querySelector('.active-filters')!;
    expect(bar.hasAttribute('data-empty')).toBe(true);
    act(() => hydrate(h(GalleryPlaceholder, { ...props, narrowed: true }), root));
    expect(root.querySelector('.active-filters')!.hasAttribute('data-empty')).toBe(false);
    expect(root.querySelector('[role="status"]')).not.toBeNull();
    act(() => render(null, root));
  });

  it('stands in the toolbar and the empty active filters bar, so the results don’t move when it arrives', () => {
    const html = renderToString(h(GalleryPlaceholder, { type: 'class', hero: () => undefined }));
    expect(html).toMatch(/class="toolbar .*class="active-filters" data-empty.*gallery-placeholder__rows/);
  });
});
