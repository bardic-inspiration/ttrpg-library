// Shared AstroContainer helper for tests rendering components that include Preact islands.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';

/**
 * Renders a Preact component to markup. Slotted Astro markup reaches the component as `children`
 * (the default slot) and as a prop per named slot, and lands in the output as it is, with no wrapper.
 */
export const renderPreact = async (Component: unknown, props: unknown, slots?: Record<string, string>) => {
  const raw = (html: string) => h('astro-slot', { dangerouslySetInnerHTML: { __html: html } });
  const { default: children, ...named } = slots ?? {};
  const slotProps = Object.fromEntries(Object.entries(named).map(([name, html]) => [name, raw(html)]));
  const html = renderToString(h(Component as never, { ...(props as object), ...slotProps } as never, children === undefined ? undefined : raw(children)));
  return { html: html.replace(/<\/?astro-slot>/g, '') };
};

export async function createContainer() {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  return container;
}
