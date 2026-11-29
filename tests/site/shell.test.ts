import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import Base from '../../site/src/layouts/Base.astro';
import { redirectScript } from '../../site/src/lib/redirects.ts';

const ATTRIBUTION =
  'This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. This site adapts that material: it is reformatted for the web and its wording is composed from structured data.';

const PAGES = join(import.meta.dirname, '../../site/src/pages');

async function renderBase(props: Record<string, unknown>, path = '/ttrpg-library/about/', page: any = Base): Promise<string> {
  const container = await AstroContainer.create();
  // The layout's icons are Preact components rendered statically; the Preact
  // integration's own server renderer needs the site's Vite plugins.
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: async (Component, props) => ({ html: renderToString(h(Component as any, props as any)) }),
    },
  });
  return container.renderToString(page, { props, request: new Request(`https://bardic-inspiration.github.io${path}`) });
}

describe('site shell (docs/site.md#pages-and-navigation, docs/licensing.md)', () => {
  it('every page renders in the Base layout, except the print and capture fragments (docs/export.md#print, docs/export.md#png)', async () => {
    const pages = (await readdir(PAGES, { recursive: true })).filter((f) => f.endsWith('.astro'));
    expect(pages).toContain('about.astro');
    const partials: string[] = [];
    for (const page of pages) {
      const source = await readFile(join(PAGES, page), 'utf8');
      if (/^export const partial = true;$/m.test(source)) partials.push(page);
      else expect(source, page).toMatch(/import Base from '(\.\.\/)+layouts\/Base\.astro'/);
    }
    expect(partials.sort()).toEqual([join('capture', '[ruleset]', '[type]', '[id].astro'), join('print', '[ruleset]', '[type]', '[id].astro')]);
  });

  it('puts the SRD 5.2 statement in the README’s Attribution section, and nowhere in the page footer (docs/licensing.md#srd-attribution)', async () => {
    const readme = await readFile(join(import.meta.dirname, '../../README.md'), 'utf8');
    const section = readme.slice(readme.indexOf('## Attribution'));
    expect(section.replace(/^> ?/gm, '').replace(/\s+/g, ' ')).toContain(ATTRIBUTION);
    expect(section).toContain('[`ATTRIBUTION.md`](ATTRIBUTION.md)');
    const html = await renderBase({ title: 'Test' });
    expect(html.slice(html.indexOf('<footer'), html.indexOf('</footer>'))).not.toContain('System Reference Document');
  });

  it('ends every page with a footer of two links, Attribution and GitHub', async () => {
    const html = await renderBase({ title: 'Test' });
    const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
    const links = [...footer.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[2], m[1]]);
    expect(links).toEqual([
      ['Attribution', 'https://github.com/bardic-inspiration/ttrpg-library#attribution'],
      ['GitHub', 'https://github.com/bardic-inspiration/ttrpg-library'],
    ]);
  });

  it('heads every page with one row: the site name, then search off a Library, and no top bar (docs/site.md#page-header)', async () => {
    const html = await renderBase({ title: 'Test' });
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    expect(header).toMatch(/<a class="site-header__home[^"]*" href="\/dnd-5e-2024\/"[^>]*>TTRPG Library<\/a>[\s\S]*<div class="header-actions"><form class="header-search" role="search" action="\/dnd-5e-2024\/" method="get">/);
    expect(header).toContain('name="q"');
    expect(header).not.toContain('<nav');
    expect(header).not.toContain('About');
  });

  it('leaves the header search out on a ruleset’s Library', async () => {
    const html = await renderBase({ title: 'Test' }, '/dnd-5e-2024/');
    expect(html).not.toContain('header-search');
  });

  it('sends the old Rulesets page on to the home ruleset’s Library, which lists its rules pages (docs/site.md#redirects)', async () => {
    const page = (await import('../../site/src/pages/rulesets.astro')).default;
    const html = await renderBase({}, '/rulesets/', page);
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=/dnd-5e-2024/">');
  });

  it('opens the page’s own ruleset’s Library from search on its entries’ pages', async () => {
    const html = await renderBase({ title: 'Test' }, '/dnd-5e-2024/spell/fireball/');
    expect(html).toContain('action="/dnd-5e-2024/"');
  });

  it('writes Open Graph tags when a page gives them', async () => {
    const html = await renderBase({ title: 'Test', og: { title: 'Cinder Hound', description: 'A hound.', image: '/ttrpg-library/art.png', type: 'article' } });
    expect(html).toContain('<meta property="og:title" content="Cinder Hound">');
    expect(html).toContain('<meta property="og:description" content="A hound.">');
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('<meta property="og:image" content="https://bardic-inspiration.github.io/ttrpg-library/art.png">');
    expect(await renderBase({ title: 'Test' })).not.toContain('og:title');
  });

  it('sends the old About page on to the README’s Attribution section (docs/site.md#redirects)', async () => {
    const page = (await import('../../site/src/pages/about.astro')).default;
    const html = await renderBase({}, '/about/', page);
    const to = 'https://github.com/bardic-inspiration/ttrpg-library#attribution';
    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=${to}">`);
    expect(html).toContain(`<link rel="canonical" href="${to}">`);
    expect(html).toContain(`location.replace(${JSON.stringify(to)});`);
  });

  it('sends a moved page on, adding its query and keeping its fragment (docs/site.md#redirects)', async () => {
    const to = '/ttrpg-library/dnd-5e-2024/item/wand-of-wonder/';
    const html = await renderBase({ title: 'Test', redirect: to });
    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=${to}">`);
    expect(html).toContain(`<link rel="canonical" href="https://bardic-inspiration.github.io${to}">`);
    expect(html).toContain(redirectScript(to));
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(await renderBase({ title: 'Test' })).not.toContain('http-equiv="refresh"');
  });
});
