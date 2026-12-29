// A module's page (docs/site/templates.md#templates "module-page", docs/site/templates.md#parts): the spec's
// five-room dungeon and the nested module that holds it open with the structured summary, render
// each part in order, each ref as its `show` says, and count what they contain through nested
// modules, on screen and in print. Contained entries list their modules under "Part of", and a
// module's card shows its length and levels.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { entryNames, loadLibrary, refPaths, shownKeys, type Entry, type LoadedEntry } from '#site/lib/data/library.ts';
import { partHeading, refView } from '#site/rulesets/dnd-5e-2024/lib/arrangement.ts';
import { moduleSections } from '#site/rulesets/dnd-5e-2024/lib/campaign.ts';
import { levelsText, partIds, partMedals, timelineStart } from '#site/rulesets/dnd-5e-2024/lib/module.ts';
import { rulesData } from '#site/lib/rules/data.ts';
import { galleryConfig, sortChoices } from '#site/lib/gallery/config.ts';
import { displayValue } from '#site/lib/gallery/values.ts';
import { loadRegistry } from '#scripts/validate/schema.ts';
import definition from '#rulesets/dnd-5e-2024/ruleset.json' with { type: 'json' };
import { textOf } from '#tests/support/library-fixtures.ts';
import { FIXTURES } from '#tests/support/helpers.ts';
import { renderPreact } from '#tests/support/container.ts';

const ROOT = join(import.meta.dirname, '../../..');
const CONTENT = join(ROOT, 'content/dnd-5e-2024');
const MAPS = join(FIXTURES, 'map');
const readJson = async (path: string) => JSON.parse(await readFile(path, 'utf8'));
const jsonIn = async (path: string) =>
  Promise.all((await readdir(path)).filter((f) => f.endsWith('.json')).sort().map((f) => readJson(join(path, f)) as Promise<Entry>));

const files: Record<string, unknown> = {};
const rulesDir = join(ROOT, 'rulesets/dnd-5e-2024/rules');
for (const file of (await readdir(rulesDir, { recursive: true })).filter((f) => f.endsWith('.json'))) files[file] = await readJson(join(rulesDir, file));
const rules = rulesData(definition, files);

/**
 * The module fixtures (with the encounters the five-room dungeon adds), the encounter, character, and
 * good map fixtures they ref, and the library, which has none of those types of its own.
 */
const STOOD_IN = new Set(['module', 'encounter', 'character', 'map']);
const maps = (await jsonIn(MAPS)).filter((m) => m.id !== 'broken-weir');
const diagrams = new Map(await Promise.all(maps.map(async (m) => [`map/${m.id}`, await readFile(join(MAPS, `${m.id}.svg`), 'utf8')] as const)));
const entries = [
  ...(await jsonIn(join(FIXTURES, 'module'))),
  ...(await jsonIn(join(FIXTURES, 'encounter'))),
  ...(await jsonIn(join(FIXTURES, 'character'))),
  ...maps,
  ...(await Promise.all((await readdir(CONTENT)).filter((t) => !STOOD_IN.has(t)).map((t) => jsonIn(join(CONTENT, t))))).flat(),
];
const all = loadLibrary(entries, [rules]);
const names = entryNames(all, [rules]);
const paths = refPaths([rules], all);

const strip = (html: string) => html.replace(/ data-astro-cid-\w+/g, '');
const find = (type: string, id: string) => all.find(({ entry }) => entry.type === type && entry.id === id)!;
const render = async (loaded: LoadedEntry, mode: 'screen' | 'print' = 'screen', extra: Record<string, unknown> = {}) => {
  const container = await AstroContainer.create();
  container.addServerRenderer({
    name: '@astrojs/preact',
    renderer: {
      name: '@astrojs/preact',
      check: async (Component) => typeof Component === 'function' && !('isAstroComponentFactory' in Component),
      renderToStaticMarkup: renderPreact as never,
    },
  });
  return strip(await container.renderToString(EntryTemplate, { props: { ...loaded, names, paths, mode, diagrams, ...extra } }));
};
/** The page's own parts' sections, each kind with its anchor; the cards it embeds have none. */
const ownSections = (html: string) => [...html.matchAll(/<section class="part flow" data-part="([a-z-]+)" id="([a-z0-9-]+)">/g)].map((m) => `${m[1]} #${m[2]}`);
/** The text of the section at an anchor. */
const section = (html: string, id: string) => {
  const start = html.indexOf(`id="${id}">`);
  expect(start).toBeGreaterThan(-1);
  const next = html.indexOf(' id="section-', start + 1);
  return html.slice(start, next === -1 ? undefined : next);
};

describe('the five-room dungeon, a small module of five encounters on one map', async () => {
  const delve = find('module', 'sunken-cistern-delve');
  const html = await render(delve);
  const text = textOf(html);

  it('derives the encounters and maps it contains, and lists its contents in story order', () => {
    expect(delve.derived).toEqual({
      encounters: 5,
      maps: 1,
      contents: ['sluice-gate-watch', 'flooded-hall-crossing', 'keepers-cells-rats', 'warren-kings-court', 'overflow-escape'].map((id) => ({ ref: `encounter/${id}` })),
    });
  });

  it('opens with its length, levels, and counts', () => {
    const lines = [...html.split('<nav')[0]!.matchAll(/<dt>([^<]+)<\/dt><dd>([^<]+)<\/dd>/g)].map((m) => `${m[1]} ${m[2]}`);
    expect(lines).toEqual(['Length Delve', 'Levels 2–3', 'Encounters 5', 'Maps 1']);
  });

  it('opens with the structured summary: its labeled parts in order, each linked to its section', () => {
    const nav = html.slice(html.indexOf('<nav class="page-contents page-contents--box"'), html.indexOf('</nav>'));
    expect([...nav.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => `${m[2]} ${m[1]}`)).toEqual([
      'Background #section-background',
      'Map · Sunken Cistern #section-map',
      'Sluice Gate Watch #section-sluice-gate-watch',
      'Flooded Hall Crossing #section-flooded-hall-crossing',
      'The Keeper&#39;s Cells #section-the-keeper-s-cells',
      'The Warren King&#39;s Court #section-the-warren-king-s-court',
      'The Overflow #section-the-overflow',
    ]);
  });

  it("renders its parts in order, a contained encounter shown as a link as its Library card, its name at the part's level", () => {
    expect(ownSections(html)).toEqual([
      'prose #section-background',
      'map #section-map',
      'arrangement #section-sluice-gate-watch',
      'arrangement #section-flooded-hall-crossing',
      'arrangement #section-the-keeper-s-cells',
      'arrangement #section-the-warren-king-s-court',
      'arrangement #section-the-overflow',
    ]);
    const watch = section(html, 'section-sluice-gate-watch');
    expect(watch).not.toContain('statblock-heading');
    expect(watch).toContain('<article class="card linked-card" data-type="encounter"');
    expect(watch).toMatch(/<h3 class="card__name"[^>]*><a class="card-link" href="\/dnd-5e-2024\/encounter\/sluice-gate-watch\/">Sluice Gate Watch<\/a><\/h3>/);
    expect(watch).not.toContain('carousel');
  });

  it('sets its front matter before the timeline, which starts at its first map or contained arrangement', () => {
    const timeline = html.indexOf('module-timeline');
    expect(html.indexOf('id="section-background"')).toBeLessThan(timeline);
    expect(html.indexOf('id="section-map"')).toBeGreaterThan(timeline);
  });

  it("embeds a contained encounter shown as a card, its name at the part's level, with its own parts", () => {
    const court = names.get('encounter/warren-kings-court')!;
    expect(html).toContain(`<section class="statblock" data-type="encounter" data-mode="screen" aria-label="${court}"`);
    expect(html).toContain(`<h3 class="statblock-header__name">${court}</h3>`);
    // The encounter's map thumbnail comes with it.
    expect(html.slice(html.indexOf('data-type="encounter"'))).toContain('card__diagram');
  });

  it("shows its map part's thumbnail as the map's Library card on screen, with no line, and as a thumbnail in print", async () => {
    const map = section(html, 'section-map');
    expect(map.match(/media--thumbnail/g)).toHaveLength(1);
    expect(map).not.toContain('class="entry-rows entry-rows--ref"');
    expect(map).toContain('<article class="card linked-card" data-type="map"');
    expect(map).toContain('<span class="media media--thumbnail media--diagram"><svg');
    expect(map).toMatch(/<h4 class="card__name"[^>]*><a class="card-link" href="\/dnd-5e-2024\/map\/sunken-cistern\/">Sunken Cistern<\/a><\/h4>/);
    expect(text).toContain('Sunken Cistern');
    const printed = await render(delve, 'print');
    expect(printed).toContain('media--thumbnail');
    expect(printed).not.toContain('class="card ');
  });

  it('sets its parts down a compact timeline, numbering its encounters and maps on their medals', () => {
    expect(html).toContain('<div class="feature-timeline feature-timeline--compact module-timeline">');
    // A step is a plain number with no medal, as in an embedded encounter's stages; the others carry a word.
    const all = [...html.matchAll(/<div class="level-badge level-badge--medal( level-badge--repeat| level-badge--numeral)?">([\s\S]*?)<\/div>/g)].map((m) => (m[1] === ' level-badge--repeat' ? 'empty' : textOf(m[2]!).trim()));
    const steps = all.filter((medal) => /^\d+$/.test(medal));
    const medals = all.filter((medal) => !/^\d+$/.test(medal));
    expect(steps.length).toBeGreaterThan(0);
    expect(html.match(/class="feature-timeline__item[" ]/g)).toHaveLength((delve.entry.stats as { parts: unknown[] }).parts.length - 1 + steps.length);
    expect(medals).toEqual(['Map 1 Map 1', 'Enc 1 Encounter 1', 'Enc 2 Encounter 2', 'Enc 3 Encounter 3', 'Enc 4 Encounter 4', 'Enc 5 Encounter 5']);
    expect(html).toContain('<span class="level-badge__top" aria-hidden="true">Enc</span>');
    // A contained encounter's Library card stands in place of its item's card; the card it embeds as its template doesn't.
    expect(html.match(/class="feature-timeline__card feature-timeline__card--bare"/g)).toHaveLength(4 + steps.length);
  });

  it("leaves its lines to a detail page's hero when asked", async () => {
    expect(await render(delve, 'screen', { omitIntro: true })).not.toContain('<dt>Length</dt>');
    expect(await render(delve, 'print', { omitIntro: true })).toContain('<dt>Length</dt>');
  });
});

describe('the nested module, with the five-room dungeon as a chapter', async () => {
  const mill = find('module', 'the-stilled-mill');
  const html = await render(mill);
  const delve = names.get('module/sunken-cistern-delve')!;

  it('counts the encounters and maps it contains through the nested module, each once', () => {
    expect(mill.derived).toMatchObject({ encounters: 6, maps: 2 });
    expect(mill.derived.contents).toEqual([
      { ref: 'encounter/bandit-ambush' },
      { ref: 'module/sunken-cistern-delve', contains: (find('module', 'sunken-cistern-delve').derived.contents as unknown[]) },
    ]);
  });

  it('shares distinct map and hook labels with chapter links without renaming the anchors', () => {
    const stats: Parameters<typeof moduleSections>[0] = {
      parts: [
        { part: 'hook', text: 'Start here.' },
        { part: 'hook', text: 'Meet the contact.', refs: [{ ref: 'creature/guard-captain' }] },
        { part: 'map', map: { ref: 'map/harrowfield' } },
        { part: 'map', map: { ref: 'map/sunken-cistern' } },
      ],
    };
    const names = new Map([['creature/guard-captain', 'Guard Captain'], ['map/harrowfield', 'Harrowfield'], ['map/sunken-cistern', 'Sunken Cistern']]);
    const sections = moduleSections(stats, names);
    expect(sections.map((section) => section.id)).toEqual(['section-hook', 'section-hook-2', 'section-map', 'section-map-2']);
    expect(sections[1]!.label).toContain('Guard Captain');
    expect(sections[2]!.label).toContain('Harrowfield');
    expect(sections[3]!.label).toContain('Sunken Cistern');
    const unnamed = moduleSections(stats, new Map());
    expect(new Set(unnamed.map((section) => section.label)).size).toBe(4);
  });

  it('loads the entries its parts show as cards or thumbnails, and its contained arrangements', () => {
    expect(shownKeys(mill.entry.stats)).toEqual(['character/brannoc-ashguard', 'character/sister-maelis', 'map/harrowfield', 'encounter/bandit-ambush', 'module/sunken-cistern-delve']);
  });

  it("lists the nested module's arrangements under it in the summary, each linked to its page", () => {
    const nav = html.slice(html.indexOf('<nav class="page-contents page-contents--box"'), html.indexOf('</nav>'));
    expect(textOf(nav).trim()).toBe(
      "Contents 8 sections Description Hook 1 Hook 2 Map · Harrowfield Town Rumors Bandit Ambush The Sunken Cistern Delve Sluice Gate Watch Flooded Hall Crossing The Keeper's Cells The Warren King's Court The Overflow Running the Module",
    );
    expect(nav).toContain('<a href="#section-hook-2">Hook 2</a>');
    expect(nav).toContain(`<a href="#section-the-sunken-cistern-delve">${delve}</a>`);
    expect(nav).toContain('<a class="chip chip--neutral page-contents__chip" href="/dnd-5e-2024/encounter/sluice-gate-watch/">Sluice Gate Watch</a>');
  });

  it("lists a hook's refs with their notes, then its cards as the Library's, with no line of their own", () => {
    const hook = section(html, 'section-hook');
    expect(textOf(hook)).toContain("Guard Captain (the party's contact)");
    expect(hook).toContain('<a class="ref-link" href="/dnd-5e-2024/creature/guard-captain/">Guard Captain</a>');
    expect(hook).not.toContain('data-type="character" data-mode="screen"');
    const cards = [...hook.matchAll(/<article class="card linked-card" data-type="character"[\s\S]*?<\/article>/g)].map((m) => m[0]);
    expect(cards.map((card) => textOf(card.match(/<h4 class="card__name"[\s\S]*?<\/h4>/)![0]).trim())).toEqual(['Brannoc Ashguard', 'Sister Maelis']);
    expect(hook.match(/class="ref-link"/g)).toHaveLength(1);
    // The page's own copy runs the cards as an island, so each bookmark keeps the Collection.
    expect(hook).toContain('<astro-island');
    expect(cards[0]).toContain('aria-label="Add Brannoc Ashguard to collection"');
    expect(section(html, 'section-hook-2')).not.toContain('entry-rows--ref');
  });

  it("runs a part's two or more cards in a carousel row named by their type's plural", () => {
    const hook = section(html, 'section-hook');
    expect(hook).toContain('<section class="carousel part-library-cards" aria-roledescription="carousel" aria-label="Characters"><ul class="carousel__track">');
    expect(hook).not.toContain('card-grid');
  });

  it("shows a preview's cards with no bookmarks, as a static copy", async () => {
    const preview = await render(mill, 'screen', { embedded: true });
    expect(preview).toContain('<article class="card linked-card" data-type="character"');
    expect(preview).not.toContain('<astro-island');
    expect(preview).not.toContain(' bookmark"');
  });

  it('heads its DM guide for a module, and a titled prose table under its title', () => {
    expect(html).toContain('<h3 class="statblock-heading">Running the Module</h3>');
    const rumors = section(html, 'section-town-rumors');
    expect(rumors).toContain('>Town Rumors</h3>');
    expect(rumors).toContain('<table');
  });

  it('embeds the nested module as a card, without a summary or anchors of its own', () => {
    const card = section(html, 'section-the-sunken-cistern-delve');
    expect(card).toContain(`data-type="module" data-mode="screen" aria-label="${delve}"`);
    expect(card).toContain(`<h3 class="statblock-header__name">${delve}</h3>`);
    expect(card).not.toContain('<nav');
    expect(card).not.toContain(' id="section-');
    // Its own parts sit below its name, its encounters as their Library cards.
    expect(card).toMatch(/<h4 class="card__name"[^>]*><a class="card-link" href="\/dnd-5e-2024\/encounter\/sluice-gate-watch\/">Sluice Gate Watch<\/a><\/h4>/);
    expect(html.match(/<nav class="page-contents page-contents--box"/g)).toHaveLength(1);
  });

  it('prints what it embeds, with no summary or anchors', async () => {
    const printed = await render(mill, 'print');
    expect(printed).not.toContain('<nav');
    expect(printed).not.toContain(' id="section-');
    expect(printed).toContain('data-type="module" data-mode="print"');
    expect(printed).toContain('data-type="character" data-mode="print"');
    expect(printed).not.toContain('class="card ');
    expect(printed).not.toContain('feature-timeline');
    expect(printed).toContain('data-type="encounter" data-mode="print"');
  });
});

describe('containment on the contained entries', () => {
  it('lists the modules that contain an entry under "Part of"', () => {
    const partOf = (type: string, id: string) => find(type, id).refBy.filter((l) => l.key.startsWith('module/')).map((l) => l.key);
    expect(partOf('module', 'sunken-cistern-delve')).toEqual(['module/the-stilled-mill']);
    expect(partOf('encounter', 'sluice-gate-watch')).toEqual(['module/sunken-cistern-delve']);
  });
});

describe("a module's list", async () => {
  const config = galleryConfig(await loadRegistry());
  const info = config.types.get('dnd-5e-2024/module')!;

  it('shows its levels and length as columns, and offers no filter or sort for them', () => {
    expect(info.columns.map((c) => c.path)).toEqual(['stats.levels', 'stats.length']);
    expect(displayValue(info.columns[0]!.def!, { min: 2, max: 4 })).toBe('2–4');
    expect(displayValue(info.columns[1]!.def!, 'multi-session')).toBe('Multi-session');
    expect(info.facets).toEqual([]);
    expect(config.filters.map((f) => f.path)).not.toContain('stats.length');
    expect(sortChoices(config).map((c) => c.path)).not.toContain('stats.levels');
  });
});

describe('the module helpers', () => {
  it('compose levels, notes, and headings, and number repeated anchors', () => {
    expect(levelsText({ min: 2, max: 4 })).toBe('2–4');
    expect(levelsText({ min: 3, max: 3 })).toBe('3');
    expect(refView({ ref: 'creature/guard-captain', note: "the party's contact" }).line).toBe("{ref:creature/guard-captain} (the party's contact)");
    expect(partHeading({ part: 'dm-guide', text: 'x' }, 'module')).toBe('Running the Module');
    expect(partHeading({ part: 'hook', text: 'x' })).toBe('Hook');
    expect(partHeading({ part: 'arrangement', arrangement: { ref: 'encounter/x' } })).toBeUndefined();
    expect(partIds(['Hook', undefined, 'Hook', 'Map'])).toEqual(['section-hook', undefined, 'section-hook-2', 'section-map']);
  });

  it("start a module's timeline at its first map or contained arrangement", () => {
    expect(timelineStart([{ part: 'prose', text: 'x' }, { part: 'hook', text: 'x' }, { part: 'dm-guide', text: 'x' }, { part: 'map', map: { ref: 'map/a' } }, { part: 'dm-guide', text: 'x' }])).toBe(3);
    expect(timelineStart([{ part: 'arrangement', arrangement: { ref: 'encounter/a' } }])).toBe(0);
    expect(timelineStart([{ part: 'hook', text: 'x' }])).toBe(1);
  });

  it("number a module's encounters and maps for their medals, each in story order", () => {
    const medals = partMedals([
      { part: 'map', map: { ref: 'map/a' } },
      { part: 'arrangement', arrangement: { ref: 'encounter/a' } },
      { part: 'arrangement', arrangement: { ref: 'module/b' } },
      { part: 'hook', text: 'x' },
      { part: 'arrangement', arrangement: { ref: 'encounter/b' } },
      { part: 'map', map: { ref: 'map/b' } },
    ]);
    expect(medals).toEqual([
      { top: 'Map', num: 1, label: 'Map 1' },
      { top: 'Enc', num: 1, label: 'Encounter 1' },
      undefined,
      undefined,
      { top: 'Enc', num: 2, label: 'Encounter 2' },
      { top: 'Map', num: 2, label: 'Map 2' },
    ]);
  });
});
