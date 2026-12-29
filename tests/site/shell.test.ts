import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import Base from '#site/layouts/Base.astro';
import { redirectScript } from '#site/lib/data/redirects.ts';
import { renderPreact } from '#tests/support/container.ts';

const ATTRIBUTION =
  'This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode. This site adapts that material: it is reformatted for the web and its wording is composed from structured data.';

const PAGES = join(import.meta.dirname, '../../site/src/pages');

/** The contents sidebar of a rendered page. */
const contents = (html: string) => html.slice(html.indexOf('<nav id="contents"'), html.indexOf('</nav>', html.indexOf('<nav id="contents"')) + 6);

async function renderBase(props: Record<string, unknown>, path = '/about/', page: any = Base): Promise<string> {
  const container = await AstroContainer.create();
  // The layout's icons are Preact components rendered statically; the Preact
  // integration's own server renderer needs the site's Vite plugins.
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  return container.renderToString(page, { props, request: new Request(`https://library5e.com${path}`) });
}

describe('site shell (docs/site.md#pages-and-navigation, docs/licensing.md)', () => {
  it('every page renders in the Base layout, except the print, capture, and preview fragments (docs/export.md#print, docs/export.md#png, docs/site/gallery.md#gallery)', async () => {
    const pages = (await readdir(PAGES, { recursive: true })).filter((f) => f.endsWith('.astro'));
    expect(pages).toContain('about.astro');
    const partials: string[] = [];
    for (const page of pages) {
      const source = await readFile(join(PAGES, page), 'utf8');
      if (/^export const partial = true;$/m.test(source)) partials.push(page);
      else expect(source, page).toMatch(/import Base from '(#site\/|(\.\.\/)+)layouts\/Base\.astro'/);
    }
    expect(partials.sort()).toEqual([join('capture', '[ruleset]', '[type]', '[id].astro'), join('preview', '[ruleset]', '[type]', '[id].astro'), join('print', '[ruleset]', '[type]', '[id].astro')]);
  });

  it('puts the SRD 5.2 statement in the README’s Attribution section, and nowhere in the contents sidebar (docs/licensing.md#srd-attribution)', async () => {
    const readme = await readFile(join(import.meta.dirname, '../../README.md'), 'utf8');
    const section = readme.slice(readme.indexOf('## Attribution'));
    expect(section.replace(/^> ?/gm, '').replace(/\s+/g, ' ')).toContain(ATTRIBUTION);
    expect(section).toContain('[`ATTRIBUTION.md`](ATTRIBUTION.md)');
    expect(contents(await renderBase({ title: 'Test' }))).not.toContain('System Reference Document');
  });

  it('has no site footer: Attribution and GitHub sit at the foot of the contents sidebar (docs/site/shell.md#contents-sidebar)', async () => {
    const html = await renderBase({ title: 'Test' });
    expect(html).not.toContain('<footer');
    const foot = contents(html).slice(contents(html).indexOf('contents__foot'));
    const links = [...foot.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((m) => [m[2], m[1]]);
    expect(links).toEqual([
      ['Attribution', 'https://github.com/bardic-inspiration/ttrpg-library#attribution'],
      ['GitHub', 'https://github.com/bardic-inspiration/ttrpg-library'],
    ]);
  });

  it('frames every page: the contents sidebar, then the main column with the top bar and the page (docs/site/shell.md#the-frame)', async () => {
    const html = await renderBase({ title: 'Test' });
    expect(html).toMatch(/<div class="shell"><nav id="contents" class="contents"[^>]*aria-label="Contents"[\s\S]*<\/nav>\s*<div class="shell__scrim" hidden><\/div>\s*<div class="shell__main"><header class="site-header">[\s\S]*<\/header>\s*<main class="site-main">/);
  });

  it('preloads the shell font once on visible pages and never on redirects', async () => {
    const html = await renderBase({ title: 'Test' });
    const fonts = html.match(/<link [^>]*as="font"[^>]*>/g) ?? [];
    expect(fonts).toHaveLength(1);
    expect(fonts[0]).toContain('rel="preload"');
    expect(fonts[0]).toContain('alegreya-sans-latin-400-normal');
    expect(fonts[0]).toContain('crossorigin');
    expect(await renderBase({ title: 'Test', redirect: '/profile/' })).not.toContain('as="font"');
  });

  it('starts every page with a link past the shell, to the content (docs/site/shell.md#the-frame)', async () => {
    const html = await renderBase({ title: 'Test' });
    expect(html).toMatch(/<body>\s*<a class="skip-link visually-hidden" href="#main">Skip to content<\/a>/);
    expect(html).toMatch(/<div class="site-main__inner" id="main" tabindex="-1">/);
  });

  it('heads the main column with the top bar: the menu button, hidden until the drawer script runs, then search, which opens the defaultType page (docs/site/shell.md#page-header)', async () => {
    const html = await renderBase({ title: 'Test' });
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    expect(header).toMatch(/<button type="button" class="button button--ghost button--icon site-header__menu" aria-label="Contents" aria-controls="contents" hidden>/);
    expect(header).toMatch(/<div class="header-actions"><form action="\/dnd-5e-2024\/creature\/" method="get" class="site-search header-search" role="search">/);
    expect(header).toContain('name="q"');
    expect(header).not.toContain('TTRPG Library');
    expect(header).not.toContain('<nav');
  });

  it('heads the sidebar with the site name and the ruleset, both linking to its landing page, then Library home', async () => {
    const nav = contents(await renderBase({ title: 'Test' }));
    expect(nav).toMatch(/<a class="contents__brand"[^>]*href="\/dnd-5e-2024\/"[^>]*>\s*<img class="contents__logo"[^>]*alt="Library 5e"/);
    expect(nav).toMatch(/<a class="contents__link"[^>]*href="\/dnd-5e-2024\/"[^>]*>Library home<\/a>/);
  });

  it('lists the chapters by the registry’s groups, then Variant Rules, each type by its plural with its count and swatch', async () => {
    const nav = contents(await renderBase({ title: 'Test' }));
    const headings = [...nav.matchAll(/<h2 class="contents__heading"[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    expect(headings).toEqual(['Bestiary &amp; magic', 'Character options', 'Adventures', 'Variant Rules', 'Rules', 'Sources']);
    expect(nav).toMatch(/<li data-type="creature"[^>]*><a class="contents__link"[^>]*href="\/dnd-5e-2024\/creature\/"[^>]*>\s*<span class="contents__swatch"[^>]*aria-hidden="true"[^>]*><\/span>\s*<span class="contents__label"[^>]*>Creatures<\/span>\s*<span class="count count--plain"[^>]*>\d+<span class="visually-hidden"[^>]*> entries<\/span>/);
    const more = nav.slice(nav.indexOf('>Variant Rules<'), nav.indexOf('>Rules<'));
    expect(more).toContain('>Conditions<');
  });

  it('lists the rules pages with their section counts, replacing the Library menu’s Rules list', async () => {
    const nav = contents(await renderBase({ title: 'Test' }));
    const rules = nav.slice(nav.indexOf('>Rules<'), nav.indexOf('>Sources<'));
    expect(rules).toMatch(/href="\/dnd-5e-2024\/rules\/glossary\/"[^>]*>\s*<span class="contents__label"[^>]*>Glossary<\/span>\s*<span class="count count--plain"[^>]*>\d+ sections<\/span>/);
    expect(rules).not.toContain('Extensions');
  });

  it('lists the sources, official first, each with its status, author, and count', async () => {
    const nav = contents(await renderBase({ title: 'Test' }));
    const sources = [...nav.slice(nav.indexOf('>Sources<')).matchAll(/<span class="contents__label"[^>]*>([^<]*)<\/span>[\s\S]*?<span class="contents__by"[^>]*>([^<]*)<\/span>/g)].map((m) => [m[1], m[2]]);
    // The SRD's own conditions and equipment, with no source, count under SRD 5.2.
    expect(sources.filter(([, by]) => by!.startsWith('Official'))).toEqual([['SRD 5.2', 'Official · Wizards of the Coast']]);
    expect(sources[0]).toEqual(['SRD 5.2', 'Official · Wizards of the Coast']);
    expect(sources).toContainEqual(['Bardic&#39;s Compendium of Test Fixtures', 'Homebrew · bardic-inspiration']);
    expect(sources).toContainEqual(['Uncollected homebrew', 'Homebrew · bardic-inspiration']);
  });

  it('links each source to its page (docs/site/landing.md#source-pages)', async () => {
    const nav = contents(await renderBase({ title: 'Test' }));
    const links = [...nav.slice(nav.indexOf('>Sources<')).matchAll(/<a class="contents__link" href="([^"]*)"[^>]*>\s*<span class="contents__label"[^>]*>([^<]*)</g)].map((m) => [m[2], m[1]]);
    expect(links).toContainEqual(['SRD 5.2', '/dnd-5e-2024/sources/srd-5-2/']);
    expect(links).toContainEqual(['Uncollected homebrew', '/dnd-5e-2024/sources/uncollected-bardic-inspiration/']);
  });

  it.each([
    ['/dnd-5e-2024/', '/dnd-5e-2024/', 'Library home'],
    ['/dnd-5e-2024/creature/adult-black-dragon/', '/dnd-5e-2024/creature/', 'Creatures'],
    ['/dnd-5e-2024/rules/glossary/', '/dnd-5e-2024/rules/glossary/', 'Glossary'],
    ['/dnd-5e-2024/sources/srd-5-2/', '/dnd-5e-2024/sources/srd-5-2/', 'SRD 5.2'],
  ])('marks the current page’s link on %s', async (path, href, label) => {
    const nav = contents(await renderBase({ title: 'Test', crumb: label }, path));
    const current = [...nav.matchAll(/<a [^>]*aria-current="page"[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);
    expect(current).toHaveLength(1);
    expect(current[0]).toContain(`href="${href}"`);
    expect(current[0]).toContain(label);
  });

  it('marks no link current on a page outside a ruleset', async () => {
    expect(contents(await renderBase({ title: 'Test' }))).not.toContain('aria-current');
  });

  it('leaves the header search out on a landing page, and shows it on a type’s page', async () => {
    const landing = await renderBase({ title: 'Test' }, '/dnd-5e-2024/');
    expect(landing).not.toContain('header-search');
    const typePage = await renderBase({ title: 'Test', crumb: 'Spells' }, '/dnd-5e-2024/spell/');
    expect(typePage).toContain('header-search');
  });

  it('sends the old Rulesets page on to the Rules section of the home ruleset’s landing page (docs/site.md#redirects)', async () => {
    const page = (await import('#site/pages/rulesets.astro')).default;
    const html = await renderBase({}, '/rulesets/', page);
    expect(html).toContain('<meta http-equiv="refresh" content="0; url=/dnd-5e-2024/#rules">');
    expect(html).toContain('location.replace("/dnd-5e-2024/#rules");');
  });

  it('opens the page’s own ruleset’s defaultType page from search on its entries’ pages', async () => {
    const html = await renderBase({ title: 'Test', crumb: 'Fireball' }, '/dnd-5e-2024/spell/fireball/');
    expect(html).toContain('action="/dnd-5e-2024/creature/"');
  });

  it('writes Open Graph tags when a page gives them', async () => {
    const html = await renderBase({ title: 'Test', og: { title: 'Cinder Hound', description: 'A hound.', image: '/art.png', type: 'article' } });
    expect(html).toContain('<meta property="og:title" content="Cinder Hound">');
    expect(html).toContain('<meta property="og:description" content="A hound.">');
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toContain('<meta property="og:image" content="https://library5e.com/art.png">');
    expect(await renderBase({ title: 'Test' })).not.toContain('og:title');
  });

  it('sends the old About page on to the README’s Attribution section (docs/site.md#redirects)', async () => {
    const page = (await import('#site/pages/about.astro')).default;
    const html = await renderBase({}, '/about/', page);
    const to = 'https://github.com/bardic-inspiration/ttrpg-library#attribution';
    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=${to}">`);
    expect(html).toContain(`<link rel="canonical" href="${to}">`);
    expect(html).toContain(`location.replace(${JSON.stringify(to)});`);
  });

  it('sends a moved page on, adding its query and keeping its fragment (docs/site.md#redirects)', async () => {
    const to = '/dnd-5e-2024/item/wand-of-wonder/';
    const html = await renderBase({ title: 'Test', redirect: to });
    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=${to}">`);
    expect(html).toContain(`<link rel="canonical" href="https://library5e.com${to}">`);
    expect(html).toContain(redirectScript(to));
    expect(html).toContain('<meta name="robots" content="noindex">');
    expect(await renderBase({ title: 'Test' })).not.toContain('http-equiv="refresh"');
  });

  it('offsets anchor scrolling on html below the sticky top bar without double-offsetting sections (docs/site/shell.md#the-frame)', async () => {
    const { readTokens } = await import('#site/styleguide/design-tokens.ts');
    const layout = await readFile(join(import.meta.dirname, '../../site/src/styles/layout.css'), 'utf8');
    const tokens = await readFile(join(import.meta.dirname, '../../site/src/styles/tokens/components.css'), 'utf8');
    const rulesPage = await readFile(join(import.meta.dirname, '../../site/src/components/rules/RulesPage.astro'), 'utf8');
    const entrySheet = await readFile(join(import.meta.dirname, '../../site/src/components/detail/EntrySheet.astro'), 'utf8');

    expect(layout).toMatch(/html\s*\{[^}]*scroll-padding-block-start:\s*var\(--header-scroll-padding\)/);
    const decls = readTokens(tokens).filter((d) => d.name === '--header-scroll-padding');
    expect(decls.map((d) => d.value)).toEqual(['calc(var(--top-bar-block-size) + var(--space-s))']);
    expect(rulesPage).not.toMatch(/scroll-margin[^;]*--top-bar-block-size/);
    expect(entrySheet).not.toMatch(/scroll-margin[^;]*--top-bar-block-size/);
  });
});
