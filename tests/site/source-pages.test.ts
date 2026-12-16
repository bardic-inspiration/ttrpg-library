// Source pages (docs/site/landing.md#source-pages): one per source in the contents sidebar, each with its
// line, type bar, and a section per type naming its first entries and linking to the type's page
// with Sources set to it.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import registryJson from '#config/types.json' with { type: 'json' };
import type { Registry } from '#site/lib/gallery/config.ts';
import type { ChapterGroup, SourceItem } from '#site/lib/shell/sidebar.ts';
import { loadContents } from '#site/lib/shell/sidebar-load.ts';
import { loadSourcePages, type SourcePage } from '#site/lib/landing/load.ts';
import type { LandingRecord } from '#site/lib/landing/landing.ts';
import { SECTION_ENTRIES, browseQuery, sourceDependencies, sourceLine, sourceSections, type SourceDependencies } from '#site/lib/landing/source-page.ts';
import { renderPreact } from '#tests/support/container.ts';

const registry = registryJson as unknown as Registry;
const source = (over: Partial<SourceItem>): SourceItem => ({ key: 'k', name: 'S', slug: 's', official: false, author: 'ann', count: 1, types: {}, ...over });

describe('source pages', () => {
  type Paths = { params: { ruleset: string; source: string }; props: { page: SourcePage } }[];
  const paths = async () =>
    (await ((await import('#site/pages/[ruleset]/sources/[source].astro')) as unknown as { getStaticPaths: () => unknown }).getStaticPaths()) as Paths;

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
    createdAt: '2026-01-01',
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

  it('computes included variant rules and external dependencies from requires links', () => {
    const empty = sourceDependencies(source({ key: 'empty' }), 'dnd-5e-2024', [rec('creature', 'Goblin', 'empty')], new Map());
    expect(empty).toEqual({ included: [], external: [] });

    const records: LandingRecord[] = [
      { ...rec('variant-rule', 'Hex Crawl', 'src-a'), keyLine: 'Replaces · Exploration · Moderate', source: 'Source A', author: 'ann' },
      { ...rec('variant-rule', 'Weather', 'src-b'), keyLine: 'Expands · Environment · Light', source: 'Source B', author: 'publisher' },
      { ...rec('encounter', 'Ambush', 'src-a'), source: 'Source A', author: 'ann' },
      { ...rec('map', 'Whispering Pines', 'src-a'), source: 'Source A', author: 'ann' },
      { ...rec('creature', 'Stalker', 'src-b'), source: 'Source B', author: 'publisher' },
    ];
    const links = new Map([
      ['dnd-5e-2024/variant-rule/hex crawl', {
        refs: [],
        refBy: [
          { path: 'requires[0]', key: 'encounter/ambush' },
          { path: 'requires[0]', key: 'creature/stalker' },
          { path: 'description', key: 'map/whispering pines' },
        ],
      }],
      ['dnd-5e-2024/encounter/ambush', {
        refs: [{ path: 'requires[0]', key: 'variant-rule/hex crawl' }, { path: 'requires[1]', key: 'variant-rule/weather' }],
        refBy: [],
      }],
      ['dnd-5e-2024/map/whispering pines', {
        refs: [{ path: 'requires[0]', key: 'variant-rule/weather' }],
        refBy: [],
      }],
    ]);

    const deps = sourceDependencies(source({ key: 'src-a' }), 'dnd-5e-2024', records, links);
    expect(deps).toEqual({
      included: [
        { name: 'Hex Crawl', path: 'dnd-5e-2024/variant-rule/hex crawl/', keyLine: 'Replaces · Exploration · Moderate', dependentCount: 2 },
      ],
      external: [
        {
          name: 'Weather',
          path: 'dnd-5e-2024/variant-rule/weather/',
          keyLine: 'Expands · Environment · Light',
          source: 'Source B',
          official: true,
          requiredBy: [
            { name: 'Ambush', path: 'dnd-5e-2024/encounter/ambush/', type: 'encounter', keyLine: 'encounter' },
            { name: 'Whispering Pines', path: 'dnd-5e-2024/map/whispering pines/', type: 'map', keyLine: 'map' },
          ],
        },
      ],
    });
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
  const route = (await import('#site/pages/[ruleset]/sources/[source].astro')) as unknown as {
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
    const page = loadSourcePages(registry, 'dnd-5e-2024').find((p) => p.source.slug === 'bardic-s-compendium-of-test-fixtures')!;
    const creatures = page.sections.find((s) => s.type === 'creature')!.count;
    expect(creatures).toBeGreaterThan(SECTION_ENTRIES);
    expect(own).toMatch(new RegExp(`<h2 class="section-heading__title" id="section-creature">Creatures</h2><span class="section-heading__description">${creatures}</span>`));
    expect([...own.matchAll(/<li class="entry-row"><a href="\/dnd-5e-2024\/creature\//g)]).toHaveLength(SECTION_ENTRIES);
    expect(own).toMatch(/<a class="section-heading__action" href="\/dnd-5e-2024\/creature\/\?f\.source=Bardic's%20Compendium%20of%20Test%20Fixtures">Browse in the Library/);
    expect(page.sections.some((s) => s.count <= SECTION_ENTRIES)).toBe(true);
    for (const { type, count } of page.sections) {
      const part = main.slice(main.indexOf(`<section class="source-page__section" data-type="${type}"`));
      expect(part.slice(0, part.indexOf('</section>')).includes('class="source-page__all"'), type).toBe(count > SECTION_ENTRIES);
    }
  });

  it('omits variant-rule dependency sections when a source has none, and renders them when present', async () => {
    const srd = await render('srd-5-2');
    expect(srd).not.toContain('Variant Rules in this Source');
    expect(srd).not.toContain('External Variant Rule Dependencies');

    const SourcePageComponent = (await import('#site/components/landing/SourcePage.astro')).default;
    const dependencies: SourceDependencies = {
      included: [
        { name: '3D6 Hex Crawl', path: 'dnd-5e-2024/variant-rule/3d6-hex-crawl/', keyLine: 'Replaces · Exploration · Moderate', dependentCount: 3 },
      ],
      external: [
        {
          name: 'Extreme Weather',
          path: 'dnd-5e-2024/variant-rule/extreme-weather/',
          keyLine: 'Expands · Environment · Light',
          source: 'Wilderness Supplement',
          official: false,
          requiredBy: [
            { name: 'Blizzard Ambush', path: 'dnd-5e-2024/encounter/blizzard-ambush/', type: 'encounter', keyLine: '500 XP' },
          ],
        },
      ],
    };
    const page: SourcePage = {
      source: source({ name: 'Campaign Source', slug: 'campaign-source', count: 1, types: { 'variant-rule': 1 } }),
      parts: [],
      sections: [],
      dependencies,
      pool: [],
    };
    const html = await container.renderToString(SourcePageComponent, {
      props: { page },
      request: new Request('https://bardic-inspiration.github.io/dnd-5e-2024/sources/campaign-source/'),
    });
    expect(html).toContain('Variant Rules in this Source');
    expect(html).toContain('3D6 Hex Crawl');
    expect(html).toContain('3 dependents');
    expect(html).toContain('External Variant Rule Dependencies');
    expect(html).toContain('Extreme Weather');
    expect(html).toContain('Wilderness Supplement');
    expect(html).toContain('Blizzard Ambush');
  });
});
