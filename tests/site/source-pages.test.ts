// Source pages (docs/site/landing.md#source-pages): one per source in the contents sidebar, each with its
// description and a section per type: a row of its cards, and a link to the type's page with Sources
// set to it.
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
import { SECTION_ENTRIES, browseQuery, sectionDigest, sourceDependencies, sourceSections, type SourceDependencies } from '#site/lib/landing/source-page.ts';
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
    expect(modules.keys).toContain('dnd-5e-2024/module/library-anomalies');
  });

  it('count every entry of the source across its sections', () => {
    for (const page of loadSourcePages(registry, 'dnd-5e-2024')) {
      expect(page.sections.reduce((n, s) => n + s.count, 0), page.source.name).toBe(page.source.count);
      for (const { type, count, cards, keys } of page.sections) {
        const label = `${page.source.name}: ${type}`;
        const shown = cards.map((c) => `${c.record.ruleset}/${c.record.type}/${c.record.id}`);
        expect(cards, label).toHaveLength(Math.min(count, SECTION_ENTRIES));
        expect(new Set(shown).size, label).toBe(cards.length);
        for (const key of shown) expect(keys, label).toContain(key);
      }
    }
  });

  it('take their descriptions from the registry’s sources, each naming a source that has entries', () => {
    for (const ruleset of Object.keys(registry)) {
      const pages = loadSourcePages(registry, ruleset);
      for (const [name, { description }] of Object.entries(registry[ruleset]!.sources ?? {})) {
        const named = pages.filter((p) => p.source.name === name);
        expect(named.length, name).toBeGreaterThan(0);
        for (const page of named) expect(page.description).toBe(description);
      }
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

  it('gives a section per type in the chapters’ order, carrying all its keys by name', () => {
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
    expect(sections[0]!.keys).toEqual(['dnd-5e-2024/spell/zap']);
    expect(sections[1]!.keys).toEqual(Array.from({ length: 14 }, (_, i) => `dnd-5e-2024/creature/c${String(i).padStart(2, '0')}`));
    expect(sections[1]!.browse).toBe('dnd-5e-2024/creature/?f.author=ann');
  });

  it('sets Sources to the source alone when it browses the Library: Official, a homebrew source, or the Uncollected group’s author', () => {
    expect(browseQuery(source({ official: true, name: 'SRD 5.2', source: 'SRD 5.2', author: 'Wizards of the Coast' }))).toBe('f.author=publisher');
    expect(browseQuery(source({ official: true, name: 'D&D 5e', author: 'Wizards of the Coast' }))).toBe('f.author=publisher');
    expect(browseQuery(source({ name: "Bardic's Compendium", source: "Bardic's Compendium" }))).toBe("f.source=Bardic's%20Compendium");
    expect(browseQuery(source({ name: 'Uncollected homebrew', author: 'bardic-inspiration' }))).toBe('f.author=bardic-inspiration');
  });

  it('reads a section’s entries as a set: its range, and the values most of them share', () => {
    const cr = { path: 'cr', label: 'CR', kind: 'range' as const, format: 'cr' };
    const kind = { path: 'kind', label: 'Kind', kind: 'enum' as const };
    const level = { path: 'level', label: 'Level', kind: 'range' as const, format: 'spell-level' };
    const rarity = { path: 'rarity', label: 'Rarity', kind: 'enum' as const, order: ['common', 'rare', 'legendary'] };
    const fields = [cr, kind, level, rarity];
    const creatures = (...kinds: string[]) => kinds.map((k, i) => ({ cr: [17, 0.125, 2, 5, 9][i], kind: k }));
    const digest = { range: 'cr', common: 'kind' };
    expect(sectionDigest(digest, fields, creatures('Fey', 'Undead', 'Fey', 'Undead', 'Beast'))).toBe('CR 1/8 to 17, mostly Fey and Undead');
    expect(sectionDigest(digest, fields, creatures('Fey', 'Undead'))).toBe('CR 1/8 to 17, Fey and Undead');
    expect(sectionDigest(digest, fields, creatures('A', 'B', 'C', 'D', 'E'))).toBe('CR 1/8 to 17');
    expect(sectionDigest({ range: 'level' }, fields, [{ level: 6 }, { level: 0 }])).toBe('Cantrip to Level 6');
    expect(sectionDigest({ range: 'level' }, fields, [{ level: 6 }, { level: 1 }])).toBe('Level 1 to 6');
    expect(sectionDigest({ range: 'rarity' }, fields, [{ rarity: 'legendary' }, { rarity: 'common' }, { rarity: 'rare' }])).toBe('common to legendary');
  });

  it('gives no digest for one entry, one value, or a type without one, and fails on a path that isn’t a facet', () => {
    const fields = [{ path: 'level', label: 'Level', kind: 'range' as const }];
    expect(sectionDigest({ range: 'level' }, fields, [{ level: 1 }])).toBeUndefined();
    expect(sectionDigest({ range: 'level' }, fields, [{ level: 1 }, { level: 1 }])).toBeUndefined();
    expect(sectionDigest(undefined, fields, [{ level: 1 }, { level: 2 }])).toBeUndefined();
    expect(() => sectionDigest({ range: 'nope' }, fields, [{ level: 1 }, { level: 2 }])).toThrow(/nope/);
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

  it('opens with its status, its name as the h1, who it’s by, and its description', async () => {
    const main = (await render('srd-5-2')).replace(/ data-astro-cid-\w+/g, '');
    expect(main).toMatch(/Official source<\/p>\s*<div class="page-hero__intro">\s*<h1 class="page-hero__name">SRD 5\.2<\/h1>\s*<p class="page-hero__subtitle">by Wizards of the Coast<\/p>\s*<p class="page-hero__summary">/);
    expect(main).toContain(registry['dnd-5e-2024']!.sources!['SRD 5.2']!.description);
    expect([...main.matchAll(/<h1\b/g)]).toHaveLength(1);
    expect(await render('bardic-s-compendium-of-test-fixtures')).toContain('Homebrew source</p>');
  });

  it('gives each type a section with a row of its cards, and All <n> on this source when it has more than one', async () => {
    const slug = 'chains-of-kharaxis';
    const main = (await render(slug)).replace(/ data-astro-cid-\w+/g, '');
    const page = loadSourcePages(registry, 'dnd-5e-2024').find((p) => p.source.slug === slug)!;
    expect(page.sections.some((s) => s.count === 1)).toBe(true);
    expect(page.sections.some((s) => s.count > SECTION_ENTRIES)).toBe(true);
    for (const { type, plural, count } of page.sections) {
      const part = main.slice(main.indexOf(`<section class="source-page__section" data-type="${type}"`));
      const own = part.slice(0, part.indexOf('</ul>'));
      expect(own, type).toContain(`id="section-${type}">${plural}</h2>`);
      expect([...own.matchAll(/<article class="card /g)], type).toHaveLength(Math.min(count, SECTION_ENTRIES));
      expect(own, type).not.toContain('card__source');
      const all = `href="/dnd-5e-2024/${type}/?f.source=Chains%20of%20Kharaxis">All ${count}<`;
      expect(own.includes(all), type).toBe(count > 1);
    }
  });

  it('says on a variant rule’s card how many entries use it', async () => {
    const page = loadSourcePages(registry, 'dnd-5e-2024').find((p) => p.source.slug === 'bardic-s-5e-variants')!;
    const used = page.dependencies.included.filter((rule) => rule.dependentCount > 0);
    expect(used.length).toBeGreaterThan(0);
    const cards = page.sections.find((s) => s.type === 'variant-rule')!.cards;
    for (const rule of page.dependencies.included) {
      const note = cards.find((c) => c.record.name === rule.name)!.note;
      expect(note, rule.name).toBe(rule.dependentCount > 0 ? `Used by ${rule.dependentCount} ${rule.dependentCount === 1 ? 'entry' : 'entries'}` : undefined);
    }
  });

  it('lists the rules a source needs from other sources, and leaves the section out when it needs none', async () => {
    const srd = await render('srd-5-2');
    expect(srd).not.toContain('section-external-variant-rules');

    const SourcePageComponent = (await import('#site/components/landing/SourcePage.astro')).default;
    const dependencies: SourceDependencies = {
      included: [],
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
      sections: [],
      dependencies,
    };
    const html = await container.renderToString(SourcePageComponent, {
      props: { page },
      request: new Request('https://bardic-inspiration.github.io/dnd-5e-2024/sources/campaign-source/'),
    });
    expect(html).toContain('section-external-variant-rules');
    expect(html).toContain('Extreme Weather');
    expect(html).toContain('Wilderness Supplement');
    expect(html).toContain('Blizzard Ambush');
  });
});
