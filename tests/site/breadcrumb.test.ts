// Breadcrumbs (docs/site/shell.md#breadcrumbs): every page below a ruleset's landing page opens with one
// `nav` labelled "Breadcrumb", every item but the current page a link.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import registryJson from '#config/types.json' with { type: 'json' };
import Base from '#site/layouts/Base.astro';
import { LIBRARY, breadcrumbTrail, siteTrail } from '#site/lib/shell/breadcrumb.ts';
import type { Registry } from '#site/lib/gallery/config.ts';
import { renderPreact } from '#tests/support/container.ts';

const registry = registryJson as unknown as Registry;
const RULESET_PAGES = join(import.meta.dirname, '../../site/src/pages/[ruleset]');

describe('breadcrumbTrail', () => {
  const library = { label: LIBRARY, path: 'dnd-5e-2024/' };

  it.each([
    ['dnd-5e-2024/creature/', 'Creatures', [library, { label: 'Creatures' }]],
    ['dnd-5e-2024/creature/adult-black-dragon/', 'Adult Black Dragon', [library, { label: 'Creatures', path: 'dnd-5e-2024/creature/' }, { label: 'Adult Black Dragon' }]],
    ['dnd-5e-2024/rules/glossary/', 'Glossary', [library, { label: 'Rules', path: 'dnd-5e-2024/#rules' }, { label: 'Glossary' }]],
    ['dnd-5e-2024/sources/srd-5-2/', 'SRD 5.2', [library, { label: 'Sources', path: 'dnd-5e-2024/#sources' }, { label: 'SRD 5.2' }]],
  ])('reads %s', (path, current, trail) => {
    expect(breadcrumbTrail(registry, path, current)).toEqual(trail);
  });

  it.each(['', 'dnd-5e-2024/', 'about/', 'print/', 'styleguide/', 'dnd-5e-2024/rules/', 'dnd-5e-2024/sources/', 'dnd-5e-2024/gone/', 'dnd-5e-2024/creature/a/b/', 'other/creature/'])(
    'has none for %s, which isn’t below a landing page',
    (path) => {
      expect(breadcrumbTrail(registry, path, 'X')).toBeUndefined();
    },
  );

  it('starts an account or policy page’s at the home ruleset’s Library', () => {
    expect(siteTrail(registry, 'Profile')).toEqual([library, { label: 'Profile' }]);
  });

  it('has no type keyed rules or sources, whose routes those are', () => {
    for (const config of Object.values(registry)) for (const route of ['rules', 'sources']) expect(Object.hasOwn(config.types, route), route).toBe(false);
  });
});

describe('every page below the landing page', () => {
  type Paths = { params: Record<string, string>; props: Record<string, unknown> }[];
  const routes = {
    'type pages': ['[type]/index.astro', (p: Paths[number]) => `${p.params.ruleset}/${p.params.type}/`],
    'detail pages': ['[type]/[id].astro', (p: Paths[number]) => `${p.params.ruleset}/${p.params.type}/${p.params.id}/`],
    'rules pages': ['rules/[page].astro', (p: Paths[number]) => `${p.params.ruleset}/rules/${p.params.page}/`],
    'create pages': ['create/[type].astro', (p: Paths[number]) => `${p.params.ruleset}/create/${p.params.type}/`],
    'source pages': ['sources/[source].astro', (p: Paths[number]) => `${p.params.ruleset}/sources/${p.params.source}/`],
  } as const;

  it('is one of these routes, and each gives Base its crumb', async () => {
    const files = (await readdir(RULESET_PAGES, { recursive: true })).filter((f) => f.endsWith('.astro') && f !== 'index.astro');
    expect(files.map((f) => f.split('\\').join('/')).sort()).toEqual(Object.values(routes).map(([file]) => file).sort());
    for (const file of files) expect(await readFile(join(RULESET_PAGES, file), 'utf8'), file).toMatch(/<Base\b[^>]*\scrumb=/);
  });

  it.each(Object.entries(routes))('has a breadcrumb on its %s, each item but the last a link', async (_, [file, pathOf]) => {
    const page = (await import(join(RULESET_PAGES, file))) as { getStaticPaths: () => unknown };
    const paths = (await page.getStaticPaths()) as Paths;
    const built = paths.filter((p) => p.props.moved === undefined);
    expect(built.length).toBeGreaterThan(0);
    for (const p of built) {
      const trail = breadcrumbTrail(registry, pathOf(p), 'Here');
      expect(trail, pathOf(p)).toBeDefined();
      expect(trail!.slice(0, -1).every((c) => c.path !== undefined), pathOf(p)).toBe(true);
      expect(trail!.at(-1), pathOf(p)).toEqual({ label: 'Here' });
    }
  }, 60_000);
});

describe('the rendered breadcrumb', async () => {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  const render = (path: string, props: Record<string, unknown>) =>
    container.renderToString(Base, { props: { title: 'Test', ...props }, request: new Request(`https://bardic-inspiration.github.io${path}`) });
  const navs = (html: string) => [...html.matchAll(/<nav class="breadcrumb"[^>]*aria-label="Breadcrumb"[^>]*>([\s\S]*?)<\/nav>/g)].map((m) => m[1]!);

  it('opens a detail page with one breadcrumb, Library › Creatures › Adult Black Dragon, each a link but the last', async () => {
    const html = await render('/dnd-5e-2024/creature/adult-black-dragon/', { crumb: 'Adult Black Dragon' });
    const [nav, ...rest] = navs(html);
    expect(rest).toHaveLength(0);
    const items = [...nav!.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1]!);
    expect(items).toHaveLength(3);
    expect(items[0]).toMatch(/<a href="\/dnd-5e-2024\/"[^>]*>Library<\/a>/);
    expect(items[1]).toMatch(/<a href="\/dnd-5e-2024\/creature\/"[^>]*>.*Creatures<\/a>/);
    expect(items[2]).toMatch(/<span aria-current="page"[^>]*>Adult Black Dragon<\/span>/);
    expect(items[2]).not.toContain('<a ');
    for (const item of items.slice(0, -1)) {
      expect(item).toMatch(/<\/a>\s*<span class="breadcrumb__separator"[^>]*aria-hidden="true"[^>]*>\/<\/span>\s*$/);
    }
    expect(items[2]).not.toContain('breadcrumb__separator');
    expect(nav).toMatch(/^\s*<ol/);
    // The breadcrumb opens the page.
    expect(html.indexOf('class="breadcrumb"')).toBeGreaterThan(html.indexOf('<main'));
  });

  it('links Rules and Sources to the landing page’s sections', async () => {
    expect(navs(await render('/dnd-5e-2024/rules/glossary/', { crumb: 'Glossary' }))[0]).toContain('href="/dnd-5e-2024/#rules"');
    expect(navs(await render('/dnd-5e-2024/sources/srd-5-2/', { crumb: 'SRD 5.2' }))[0]).toContain('href="/dnd-5e-2024/#sources"');
  });

  it('is left off the landing page, pages outside a ruleset, and redirect pages', async () => {
    expect(navs(await render('/dnd-5e-2024/', {}))).toEqual([]);
    expect(navs(await render('/about/', {}))).toEqual([]);
    expect(navs(await render('/dnd-5e-2024/magic-item/', { redirect: '/dnd-5e-2024/item/' }))).toEqual([]);
  });

  it('fails the build of a page below a landing page that gives no crumb', async () => {
    await expect(render('/dnd-5e-2024/creature/', {})).rejects.toThrow('crumb');
  });
});
