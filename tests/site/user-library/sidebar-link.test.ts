// The sidebar's Your library link (docs/site/shell.md#contents-sidebar).
import { describe, expect, it } from 'vitest';
import Sidebar from '#site/components/shell/Sidebar.astro';
import type { Registry } from '#site/lib/gallery/config.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { createContainer } from '#tests/support/container.ts';

const registry = registryJson as unknown as Registry;

describe('the sidebar', () => {
  it('links Your library after Library home, current on its page', async () => {
    const container = await createContainer();
    const html = await container.renderToString(Sidebar, { props: { registry, ruleset: 'dnd-5e-2024', path: 'your-library/' } });
    expect(html.match(/href="[^"]*your-library\/"/g)).toHaveLength(1);
    expect(html).toMatch(/href="[^"]*your-library\/"[^>]*>\s*<span[^>]*>Your library<\/span>/);
    expect(html.indexOf('Library home')).toBeLessThan(html.indexOf('Your library'));
    expect(html).toMatch(/href="[^"]*your-library\/"[^>]*aria-current="page"/);
    const elsewhere = await container.renderToString(Sidebar, { props: { registry, ruleset: 'dnd-5e-2024', path: 'dnd-5e-2024/' } });
    expect(elsewhere).not.toMatch(/href="[^"]*your-library\/"[^>]*aria-current="page"/);
  });
});
