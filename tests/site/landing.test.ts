// A ruleset's landing page (docs/site.md#landing-page): the registry's `quickReference`, the
// chapter tiles' names, the sources' type bars, Recently added, and the rendered page's sections.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import registryJson from '../../config/types.json' with { type: 'json' };
import type { Registry } from '../../site/src/lib/gallery/config.ts';
import { ruleNames } from '../../lib/rules.ts';
import { loadRules } from '../../site/src/lib/rules.ts';
import { chaptersLine, quickReference, recentLine, recentlyAdded, sourceParts, suggestionNames, tileNames, SUGGESTIONS, RECENT, type LandingRecord } from '../../site/src/lib/landing.ts';
import { landingRecords, loadLanding } from '../../site/src/lib/landing-load.ts';
import type { SourceItem } from '../../site/src/lib/contents.ts';
import { renderPreact } from './container.ts';

const registry = registryJson as unknown as Registry;
const rules = loadRules();

describe('the registry’s quickReference (docs/site.md#type-registry)', () => {
  it.each(Object.keys(registry))('%s names only rules types and rules that exist', (ruleset) => {
    const data = rules.find((d) => d.ruleset === ruleset);
    const groups = registry[ruleset]!.quickReference ?? [];
    if (groups.length > 0) expect(data, 'a ruleset with a quick reference has rules').toBeDefined();
    const names = data ? ruleNames(data) : new Map<string, string>();
    for (const group of groups) {
      if ('type' in group) expect(data!.types.map((t) => t.type), group.label).toContain(group.type);
      else for (const ref of group.refs) expect(names.has(ref), `${group.label}: ${ref}`).toBe(true);
    }
  });

  it('gives dnd-5e-2024 Conditions, Actions in combat, and Often looked up, each linking to its rule’s section', () => {
    const groups = quickReference(registry, 'dnd-5e-2024', rules.find((d) => d.ruleset === 'dnd-5e-2024'));
    expect(groups.map((g) => g.label)).toEqual(['Conditions', 'Actions in combat', 'Often looked up']);
    expect(groups[1]!.chips[1]).toEqual({ key: 'glossary/dash', name: 'Dash', path: 'dnd-5e-2024/rules/glossary/#glossary-dash' });
    expect(groups[0]!.chips[0]).toMatchObject({ key: 'condition/blinded', name: 'Blinded', path: 'dnd-5e-2024/rules/conditions/#condition-blinded' });
  });

  it('lists only the SRD’s conditions, not a homebrew condition such as condition/fading', () => {
    const conditions = quickReference(registry, 'dnd-5e-2024', rules.find((d) => d.ruleset === 'dnd-5e-2024'))[0]!;
    expect(conditions.chips.map((c) => c.name)).not.toContain('Fading');
    expect(conditions.chips).toHaveLength(rules.find((d) => d.ruleset === 'dnd-5e-2024')!.primitives.filter((p) => p.type === 'condition').length);
  });

  it('leaves out a key the rules don’t have and a group left empty, and a ruleset with no rules', () => {
    const data = rules.find((d) => d.ruleset === 'dnd-5e-2024')!;
    const reg = {
      ...registry,
      'dnd-5e-2024': { ...registry['dnd-5e-2024']!, quickReference: [{ label: 'A', refs: ['glossary/dash', 'glossary/nope'] }, { label: 'B', refs: ['x/y'] }] },
    } as Registry;
    expect(quickReference(reg, 'dnd-5e-2024', data).map((g) => [g.label, g.chips.map((c) => c.key)])).toEqual([['A', ['glossary/dash']]]);
    expect(quickReference(registry, 'dnd-5e-2024', undefined)).toEqual([]);
  });
});

const rec = (type: string, name: string, createdAt: string | null = null, ruleset = 'r'): LandingRecord => ({
  ruleset,
  type,
  id: name.toLowerCase(),
  name,
  path: `${ruleset}/${type}/${name.toLowerCase()}/`,
  createdAt,
  source: 'S',
  sourceKey: 'k',
  author: 'publisher',
  keyLine: type,
});

describe('the landing page’s data', () => {
  it('names three of a chapter’s entries, spread through them by name', () => {
    const records = ['F', 'b', 'A', 'e', 'C', 'D'].map((n) => rec('creature', n));
    expect(tileNames('r', 'creature', records)).toEqual(['A', 'C', 'e']);
    expect(tileNames('r', 'creature', records.slice(0, 2))).toEqual(['b', 'F']);
    expect(tileNames('r', 'spell', records)).toEqual([]);
  });

  it('suggests only official names, once each, and thins a long list evenly', () => {
    const homebrew = { ...rec('spell', 'Zap'), author: 'someone' };
    expect(suggestionNames('r', [rec('spell', 'b'), rec('creature', 'b'), rec('spell', 'A'), homebrew])).toEqual(['A', 'b']);
    const many = Array.from({ length: SUGGESTIONS * 2 }, (_, i) => rec('spell', `n${String(i).padStart(3, '0')}`));
    expect(suggestionNames('r', many)).toHaveLength(SUGGESTIONS);
  });

  it('words a source’s types in chapter order, singular for one', () => {
    const reg = {
      r: {
        label: 'R',
        types: { creature: { label: 'Creature', plural: 'Creatures' }, spell: { label: 'Spell', plural: 'Spells' } },
      },
    } as unknown as Registry;
    const groups = [{ label: 'G', chapters: [{ type: 'spell', plural: 'Spells', count: 1 }, { type: 'creature', plural: 'Creatures', count: 1200 }] }];
    const source = { key: 'k', name: 'S', slug: 's', official: false, author: 'a', count: 1201, types: { creature: 1200, spell: 1 } } satisfies SourceItem;
    expect(sourceParts(reg, 'r', groups, source)).toEqual([
      { type: 'spell', count: 1, words: '1 spell' },
      { type: 'creature', count: 1200, words: '1,200 creatures' },
    ]);
  });

  it('lists the twelve newest entries of the ruleset, then by name, and no primitive', () => {
    const records = [
      ...Array.from({ length: 14 }, (_, i) => rec('creature', `C${String(i).padStart(2, '0')}`, `2026-01-${String(i + 1).padStart(2, '0')}`)),
      rec('creature', 'B', '2026-01-14'),
      rec('condition', 'Blinded'),
      rec('creature', 'Other', '2027-01-01', 'other'),
    ];
    const recent = recentlyAdded('r', records);
    expect(recent).toHaveLength(RECENT);
    expect(recent.slice(0, 3).map((r) => r.name)).toEqual(['B', 'C13', 'C12']);
    expect(recent.map((r) => r.name)).not.toContain('Blinded');
    expect(recent.map((r) => r.name)).not.toContain('Other');
  });

  it('words the line over the chapters from the tiles’ counts and the rules pages’ sections, Extensions having none', () => {
    expect(chaptersLine([{ count: 1200 }, { count: 34 }], [{ sections: 142 }, { sections: 16 }, {}])).toBe('1,234 entries and 158 rules');
    expect(chaptersLine([{ count: 1 }], [{ sections: 1 }])).toBe('1 entry and 1 rule');
  });

  it('gives a recent entry its source, then its author when it’s homebrew', () => {
    expect(recentLine({ source: 'SRD 5.2', author: 'publisher' })).toBe('SRD 5.2');
    expect(recentLine({ source: 'Uncollected homebrew', author: 'bardic-inspiration' })).toBe('Uncollected homebrew · bardic-inspiration');
  });

  it('counts module/library-anomalies, with no source, under Uncollected homebrew, and counts by type sum to each source’s count', () => {
    const landing = loadLanding(registry, 'dnd-5e-2024');
    for (const source of landing.sources) expect(source.parts.reduce((n, p) => n + p.count, 0), source.name).toBe(source.count);
    const uncollected = landing.sources.find((s) => s.name === 'Uncollected homebrew' && s.author === 'bardic-inspiration');
    expect(uncollected?.types.module).toBeGreaterThan(0);
  });
});

describe('the landing page (docs/site.md#landing-page)', async () => {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  const page = (await import('../../site/src/pages/[ruleset]/index.astro')).default;
  const html = await container.renderToString(page, {
    params: { ruleset: 'dnd-5e-2024' },
    props: { label: 'D&D 5e' },
    request: new Request('https://bardic-inspiration.github.io/dnd-5e-2024/'),
  });
  const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));

  it('heads the page with the site name and the ruleset, then a search that opens the defaultType page', () => {
    expect(main).toMatch(/<h1 class="landing__title"[^>]*><img class="landing__logo"[^>]*alt="Library 5e"[^>]*><\/h1>/);
    expect(main).toMatch(/<form class="landing__search"[^>]*role="search"[^>]*action="\/dnd-5e-2024\/creature\/"[^>]*method="get"/);
    expect(main).toMatch(/<input id="landing-q" name="q" type="search"/);
  });

  it('opens each section with a section head, in order, with Rules at #rules and Sources at #sources', () => {
    const headings = [...main.matchAll(/<h2 class="section-heading__title" id="([^"]*)"[^>]*>([^<]*)<\/h2>/g)].map((m) => m[2]);
    expect(headings).toEqual(['Quick reference', 'Chapters', 'Rules', 'Sources', 'Recently added']);
    expect(main).toMatch(/<section[^>]*id="rules"/);
    expect(main).toMatch(/<section[^>]*id="sources"/);
  });

  it('heads Chapters with its entries and rules, and Sources with what they are', () => {
    const landing = loadLanding(registry, 'dnd-5e-2024');
    const entries = landing.chapters.flatMap((g) => g.tiles).reduce((n, t) => n + t.count, 0);
    const sections = landing.rules.reduce((n, r) => n + (r.sections ?? 0), 0);
    expect(landing.chaptersLine).toBe(`${entries.toLocaleString('en')} entries and ${sections.toLocaleString('en')} rules`);
    expect(main).toContain(`id="chapters">Chapters</h2><span class="section-heading__description">${landing.chaptersLine}</span>`);
  });

  it('sets the quick reference’s groups as columns of term chips, each linking to its rule’s section', () => {
    const quick = main.slice(main.indexOf('id="quick-reference"'), main.indexOf('id="chapters"'));
    expect([...quick.matchAll(/<div class="landing__group"/g)]).toHaveLength(3);
    expect(quick).toMatch(/<div class="landing__columns"/);
    expect(quick).toContain('<a class="chip chip--rule" href="/dnd-5e-2024/rules/glossary/#glossary-dash"');
  });

  it('links each chapter tile to its type’s page, its sample names ending with an ellipsis', () => {
    expect(main).toMatch(/<article class="card card--tile linked-card"[^>]*data-type="creature"[^>]*>.*?<a class="card-link" href="\/dnd-5e-2024\/creature\/"/);
    expect(main).toMatch(/<p class="card__meta-line"[^>]*>[^<]+…<\/p>/);
  });

  it('lists the rules pages as entry rows, each with its count of sections as its key line', () => {
    const rules = main.slice(main.indexOf('id="rules"'), main.indexOf('id="sources"'));
    expect(rules).toMatch(/<ul class="entry-rows landing__rules"/);
    expect(rules).toMatch(/<li class="entry-row"[^>]*><a href="\/dnd-5e-2024\/rules\/conditions\/"[^>]*><span class="entry-row__name"[^>]*>Conditions<\/span><span class="entry-row__key"[^>]*>\d+ sections<\/span><\/a><\/li>/);
    expect(rules).toMatch(/<span class="entry-row__name"[^>]*>Extensions<\/span><\/a>/);
  });

  it('draws each source as a book: a spine reading its status, its status tag, name, author and count, and its types in words, linking to its page', () => {
    const sources = main.slice(main.indexOf('id="sources"'));
    expect(sources).toMatch(/<article class="card card--source linked-card"[^>]*data-status="official"[^>]*>\s*<span class="card__spine"[^>]*aria-hidden="true"[^>]*>Official<\/span>/);
    expect(sources).toMatch(/<span class="tag tag--status tag--official"[^>]*>Official<\/span>\s*<h3 class="source-summary__name"[^>]*><a class="card-link" href="\/dnd-5e-2024\/sources\/srd-5-2\/">SRD 5\.2<\/a><\/h3>\s*<p class="source-summary__line"[^>]*>by Wizards of the Coast · [\d,]+ entries<\/p>/);
    expect(sources).toMatch(/<article class="card card--source linked-card"[^>]*data-status="homebrew"[^>]*>\s*<span class="card__spine"[^>]*>Homebrew<\/span>[\s\S]*?href="\/dnd-5e-2024\/sources\/uncollected-bardic-inspiration\/"/);
  });

  it('lists twelve recent entries as entry rows with their key lines and source lines', () => {
    const entities: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
    const decodeHtml = (text: string): string => text.replace(/&(amp|lt|gt|quot|#39);/g, (entity) => entities[entity] ?? entity);
    const recent = main.slice(main.indexOf('id="recently-added"'));
    const rows = [...recent.matchAll(/<li class="entry-row" data-type="[^"]+"><a href="([^"]+)"><span class="entry-row__name">[^<]+<\/span><span class="entry-row__key">([^<]+)<\/span><span class="entry-row__line">([^<]+)<\/span><\/a><\/li>/g)];
    expect(rows).toHaveLength(RECENT);
    const first = loadLanding(registry, 'dnd-5e-2024').recent[0]!;
    expect(rows[0]!.slice(1).map(decodeHtml)).toEqual([`/${first.path}`, first.keyLine, recentLine(first)]);
  });

  it('reads character/aldric-marrowquill as “Wizard 6” from Uncollected homebrew, and encounter/forbidden-words as “2,800 XP”', () => {
    const records = landingRecords(registry);
    const aldric = records.find((r) => r.path === 'dnd-5e-2024/character/aldric-marrowquill/')!;
    expect([aldric.keyLine, recentLine(aldric)]).toEqual(['Wizard 6', 'Uncollected homebrew · bardic-inspiration']);
    expect(records.find((r) => r.path === 'dnd-5e-2024/encounter/forbidden-words/')!.keyLine).toBe('2,800 XP');
  });

  it('leaves the top bar’s search out, and sends an old Library link on from the head', () => {
    expect(html).not.toContain('header-search');
    const head = html.slice(0, html.indexOf('</head>'));
    expect(head).toContain('location.replace("/dnd-5e-2024/"');
    expect(head).not.toContain('noindex');
  });
});
