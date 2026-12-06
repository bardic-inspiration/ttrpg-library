// Shared AstroContainer helper for tests rendering components that include Preact islands.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';

export async function createContainer() {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: async (Component, props) => ({ html: renderToString(h(Component as any, props as any)) }),
    },
  });
  return container;
}
