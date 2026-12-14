// A ruleset's landing page (docs/site/landing.md#landing-page): the registry's `quickReference`, the
// chapter tiles' names, the sources' type bars, Recently added, and the rendered page's sections.
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import registryJson from '#config/types.json' with { type: 'json' };
import type { Registry } from '#site/lib/gallery/config.ts';
import { ruleNames } from '#lib/rules.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { chaptersLine, quickReference, recentLine, recentlyAdded, sourceParts, suggestionNames, SUGGESTIONS, RECENT, type LandingRecord } from '#site/lib/landing/landing.ts';
import { landingRecords, loadLanding } from '#site/lib/landing/load.ts';
import type { SourceItem } from '#site/lib/shell/sidebar.ts';
import { loadContents } from '#site/lib/shell/sidebar-load.ts';
import { renderPreact } from '#tests/support/container.ts';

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

describe('the landing page (docs/site/landing.md#landing-page)', async () => {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  const page = (await import('#site/pages/[ruleset]/index.astro')).default;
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

  it('opens each section with a section head, in order, with the rules pages at #rules and Sources at #sources', () => {
    const headings = [...main.matchAll(/<h2 class="section-heading__title" id="([^"]*)"[^>]*>([^<]*)<\/h2>/g)].map((m) => m[2]);
    expect(headings).toEqual(['Quick reference', 'Chapters', 'Sources', 'Recently added']);
    expect(main).toMatch(/<li id="rules"><ul class="shelf" aria-label="Rules">/);
    expect(main).toMatch(/<section[^>]*id="sources"/);
  });

  it('heads Chapters with its entries and rules, and Sources with what they are', () => {
    const landing = loadLanding(registry, 'dnd-5e-2024');
    const contents = loadContents(registry, 'dnd-5e-2024');
    const entries = contents.groups.flatMap((g) => g.chapters).reduce((n, c) => n + c.count, 0);
    const sections = contents.rules.reduce((n, r) => n + (r.sections ?? 0), 0);
    expect(landing.chaptersLine).toBe(`${entries.toLocaleString('en')} entries and ${sections.toLocaleString('en')} rules`);
    expect(main).toContain(`id="chapters">Chapters</h2><span class="section-heading__description">${landing.chaptersLine}</span>`);
  });

  it('sets the quick reference as a disclosure, open, its groups disclosures of tag chips, each linking to its rule’s section', () => {
    const quick = main.slice(main.indexOf('aria-labelledby="quick-reference"'), main.indexOf('aria-labelledby="chapters"'));
    expect(quick).toMatch(/^aria-labelledby="quick-reference"[^>]*><details class="landing__quick" open><summary class="disclosure landing__quick-summary section-heading section-heading--page"><span class="chevron" aria-hidden="true"><\/span><h2 class="section-heading__title" id="quick-reference"[^>]*>Quick reference<\/h2><\/summary>/);
    const groups = [...quick.matchAll(/<details class="landing__group" open><summary class="disclosure landing__group-summary"><span class="chevron" aria-hidden="true"><\/span><h3 class="label"[^>]*>([^<]+)<\/h3><span class="count count--plain">(\d+)<span class="visually-hidden"> rules<\/span><\/span><\/summary>/g)];
    const data = quickReference(registry, 'dnd-5e-2024', rules.find((d) => d.ruleset === 'dnd-5e-2024'));
    expect(groups.map((m) => [m[1], Number(m[2])])).toEqual(data.map((g) => [g.label, g.chips.length]));
    expect(quick).toContain('<a class="chip chip--rule chip--tag" href="/dnd-5e-2024/rules/glossary/#glossary-dash"><span class="chip__end" aria-hidden="true"></span><span class="chip__label">Dash</span>');
  });

  it('closes the quick reference’s groups on a narrow screen as the page loads', () => {
    const quick = main.slice(main.indexOf('aria-labelledby="quick-reference"'), main.indexOf('aria-labelledby="chapters"'));
    const script = quick.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';
    const groups = [{ open: true }, { open: true }];
    for (const narrow of [false, true]) {
      groups.forEach((g) => (g.open = true));
      new Function('matchMedia', 'document', script)(() => ({ matches: narrow }), { querySelectorAll: (selector: string) => (quick.includes(`<details class="${selector.slice(1)}"`) ? groups : []) });
      expect(groups.map((g) => g.open)).toEqual([!narrow, !narrow]);
    }
  });

  it('sets the chapters, then the rules pages, on one shelf, a group per sidebar group, each book linking to its page', () => {
    const shelf = main.slice(main.indexOf('<ul class="shelves" data-shelf>'), main.indexOf('id="sources"'));
    const groups = [...shelf.matchAll(/<ul class="shelf" aria-label="([^"]*)">/g)].map((m) => m[1]!.replaceAll('&amp;', '&'));
    expect(groups).toEqual([...loadContents(registry, 'dnd-5e-2024').groups.map((g) => g.label), 'Rules']);
    expect(shelf).toMatch(/<a class="volume volume--xl" href="\/dnd-5e-2024\/creature\/" data-type="creature" aria-label="Creatures, [\d,]+ entries" data-volume>/);
    expect(shelf).toMatch(/<a class="volume volume--xs volume--rule" href="\/dnd-5e-2024\/rules\/conditions\/" aria-label="Conditions, \d+ sections" data-volume>/);
    expect(shelf).toMatch(/<span class="volume__series" aria-hidden="true"><span class="volume__text"><span class="volume__line">SRD 5\.2<\/span>/);
    expect(shelf).not.toContain('Extensions');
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
