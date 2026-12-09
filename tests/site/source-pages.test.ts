// Source pages (docs/site.md#source-pages): one per source in the contents sidebar, each with its
// line, type bar, and a section per type naming its first entries and linking to the type's page
// with Sources set to it.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import registryJson from '../../config/types.json' with { type: 'json' };
import type { Registry } from '../../site/src/lib/gallery/config.ts';
import type { ChapterGroup, SourceItem } from '../../site/src/lib/contents.ts';
import { loadContents } from '../../site/src/lib/contents-load.ts';
import { loadSourcePages, type SourcePage } from '../../site/src/lib/landing-load.ts';
import type { LandingRecord } from '../../site/src/lib/landing.ts';
import { SECTION_ENTRIES, browseQuery, sourceLine, sourceSections } from '../../site/src/lib/source-page.ts';
import { renderPreact } from './container.ts';

const registry = registryJson as unknown as Registry;
const source = (over: Partial<SourceItem>): SourceItem => ({ key: 'k', name: 'S', slug: 's', official: false, author: 'ann', count: 1, types: {}, ...over });

describe('source pages', () => {
  type Paths = { params: { ruleset: string; source: string }; props: { page: SourcePage } }[];
  const paths = async () =>
    (await ((await import('../../site/src/pages/[ruleset]/sources/[source].astro')) as unknown as { getStaticPaths: () => unknown }).getStaticPaths()) as Paths;

  it('build one page for every source in each ruleset’s contents sidebar', async () => {
    const built = await paths();
    for (const ruleset of Object.keys(registry)) {
      const slugs = loadContents(registry, ruleset).sources.map((s) => s.slug);
      expect(built.filter((p) => p.params.ruleset === ruleset).map((p) => p.params.source)).toEqual(slugs);
    }
    expect(new Set(built.map((p) => `${p.params.ruleset}/${p.params.source}`)).size).toBe(built.length);
  });

  it('list module/library-anomalies, with no source, on Uncollected homebrew’s page by bardic-inspiration', async () => {
    const page = (await paths()).find((p) => p.params.source === 'uncollected-bardic-inspiration')!.props.page;
    expect(page.source).toMatchObject({ name: 'Uncollected homebrew', author: 'bardic-inspiration', official: false });
    const modules = page.sections.find((s) => s.type === 'module')!;
    expect(modules.entries.map((e) => e.path)).toContain('dnd-5e-2024/module/library-anomalies/');
  });

  it('count every entry of the source across its sections', () => {
    for (const page of loadSourcePages(registry, 'dnd-5e-2024')) {
      expect(page.sections.reduce((n, s) => n + s.count, 0), page.source.name).toBe(page.source.count);
      for (const section of page.sections) expect(section.entries.length, `${page.source.name}: ${section.type}`).toBe(Math.min(section.count, SECTION_ENTRIES));
    }
  });
});

describe('a source page’s data', () => {
  const groups: ChapterGroup[] = [
    { label: 'A', chapters: [{ type: 'spell', plural: 'Spells', count: 0 }, { type: 'creature', plural: 'Creatures', count: 0 }] },
    { label: 'More', chapters: [{ type: 'condition', plural: 'Conditions', count: 0 }] },
  ];
  const rec = (type: string, name: string, sourceKey = 'k'): LandingRecord => ({
    ruleset: 'dnd-5e-2024',
    type,
    id: name.toLowerCase(),
    name,
    path: `dnd-5e-2024/${type}/${name.toLowerCase()}/`,
    createdAt: null,
    source: 'S',
    sourceKey,
    author: 'publisher',
    keyLine: type,
  });

  it('gives a section per type in the chapters’ order, naming its first twelve entries by name and carrying all keys', () => {
    const creatures = Array.from({ length: 14 }, (_, i) => rec('creature', `C${String(i).padStart(2, '0')}`)).reverse();
    const sections = sourceSections(registry, 'dnd-5e-2024', groups, source({ types: { creature: 14, spell: 1 } }), [
      ...creatures,
      rec('spell', 'Zap'),
      rec('spell', 'Other', 'other-source'),
    ]);
    expect(sections.map((s) => [s.type, s.plural, s.count])).toEqual([
      ['spell', 'Spells', 1],
      ['creature', 'Creatures', 14],
    ]);
    expect(sections[0]!.entries).toEqual([{ name: 'Zap', path: 'dnd-5e-2024/spell/zap/', keyLine: 'spell' }]);
    expect(sections[1]!.entries.map((e) => e.name)).toEqual(Array.from({ length: SECTION_ENTRIES }, (_, i) => `C${String(i).padStart(2, '0')}`));
    expect(sections[1]!.keys).toEqual(Array.from({ length: 14 }, (_, i) => `dnd-5e-2024/creature/c${String(i).padStart(2, '0')}`));
    expect(sections[1]!.browse).toBe('dnd-5e-2024/creature/?f.author=ann');
  });

  it('sets Sources to the source alone when it browses the Library: Official, a homebrew source, or the Uncollected group’s author', () => {
    expect(browseQuery(source({ official: true, name: 'SRD 5.2', source: 'SRD 5.2', author: 'Wizards of the Coast' }))).toBe('f.author=publisher');
    expect(browseQuery(source({ official: true, name: 'D&D 5e', author: 'Wizards of the Coast' }))).toBe('f.author=publisher');
    expect(browseQuery(source({ name: "Bardic's Compendium", source: "Bardic's Compendium" }))).toBe("f.source=Bardic's%20Compendium");
    expect(browseQuery(source({ name: 'Uncollected homebrew', author: 'bardic-inspiration' }))).toBe('f.author=bardic-inspiration');
  });

  it('reads who it’s by, its entries, and its chapters', () => {
    expect(sourceLine(source({ author: 'Wizards of the Coast', count: 1200, types: { creature: 1000, spell: 200 } }))).toBe('by Wizards of the Coast · 1,200 entries in 2 chapters');
    expect(sourceLine(source({ count: 1, types: { spell: 1 } }))).toBe('by ann · 1 entry in 1 chapter');
  });
});

describe('a rendered source page', async () => {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  const route = (await import('../../site/src/pages/[ruleset]/sources/[source].astro')) as unknown as {
    default: Parameters<typeof container.renderToString>[0];
    getStaticPaths: () => unknown;
  };
  const render = async (slug: string) => {
    const path = ((await route.getStaticPaths()) as { params: { ruleset: string; source: string }; props: Record<string, unknown> }[]).find((p) => p.params.source === slug)!;
    const html = await container.renderToString(route.default, { params: path.params, props: path.props, request: new Request(`https://bardic-inspiration.github.io/dnd-5e-2024/sources/${slug}/`) });
    return html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  };

  it('opens with its status tag, its name as the h1, who it’s by with its counts, and its type bar', async () => {
    const main = await render('srd-5-2');
    expect(main).toMatch(/<span class="tag tag--status tag--official"[^>]*>Official<\/span>\s*<h1 class="source-summary__name"[^>]*>SRD 5\.2<\/h1>\s*<p class="source-summary__line"[^>]*>by Wizards of the Coast · [\d,]+ entries in \d+ chapters<\/p>/);
    expect(main).toMatch(/<span class="type-bar" aria-hidden="true"/);
    expect([...main.matchAll(/<h1\b/g)]).toHaveLength(1);
  });

  it('gives creature/aboleth its key line under Creatures’ section head, and See all 329 under the twelve rows', async () => {
    const main = (await render('srd-5-2')).replace(/ data-astro-cid-\w+/g, '');
    const section = main.slice(main.indexOf('<section class="source-page__section" data-type="creature"'));
    const own = section.slice(0, section.indexOf('</section>'));
    expect(own).toMatch(
      /<div class="section-heading section-heading--page section-heading--accent"><h2 class="section-heading__title" id="section-creature">Creatures<\/h2><span class="section-heading__description">329<\/span><a class="section-heading__action" href="\/dnd-5e-2024\/creature\/\?f\.author=publisher">Browse in the Library<span class="visually-hidden">: Creatures<\/span>/,
    );
    expect(own).toContain('<li class="entry-row"><a href="/dnd-5e-2024/creature/aboleth/"><span class="entry-row__name">Aboleth</span><span class="entry-row__key">CR 10 · Aberration</span></a></li>');
    expect([...own.matchAll(/<li class="entry-row">/g)]).toHaveLength(SECTION_ENTRIES);
    expect(own).not.toContain('entry-row__line');
    expect(own).toMatch(/<\/ul>\s*<a class="source-page__all" href="\/dnd-5e-2024\/creature\/\?f\.author=publisher">See all 329<span class="visually-hidden"> Creatures<\/span><\/a>/);
  });

  it('gives each type a section with its count, its entries, and Browse in the Library on this source, and no See all at twelve or fewer', async () => {
    const main = (await render('bardic-s-compendium-of-test-fixtures')).replace(/ data-astro-cid-\w+/g, '');
    expect(main).toContain('<span class="tag tag--status tag--homebrew">Homebrew</span>');
    const section = main.slice(main.indexOf('<section class="source-page__section" data-type="creature"'));
    const own = section.slice(0, section.indexOf('</section>'));
    expect(own).toMatch(/<h2 class="section-heading__title" id="section-creature">Creatures<\/h2><span class="section-heading__description">73<\/span>/);
    expect([...own.matchAll(/<li class="entry-row"><a href="\/dnd-5e-2024\/creature\//g)]).toHaveLength(SECTION_ENTRIES);
    expect(own).toMatch(/<a class="section-heading__action" href="\/dnd-5e-2024\/creature\/\?f\.source=Bardic's%20Compendium%20of%20Test%20Fixtures">Browse in the Library/);
    const page = loadSourcePages(registry, 'dnd-5e-2024').find((p) => p.source.slug === 'bardic-s-compendium-of-test-fixtures')!;
    expect(page.sections.some((s) => s.count <= SECTION_ENTRIES)).toBe(true);
    for (const { type, count } of page.sections) {
      const part = main.slice(main.indexOf(`<section class="source-page__section" data-type="${type}"`));
      expect(part.slice(0, part.indexOf('</section>')).includes('class="source-page__all"'), type).toBe(count > SECTION_ENTRIES);
    }
  });
});
