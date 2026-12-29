import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkCampaignLinks, mapChapters } from '#rulesets/dnd-5e-2024/campaigns.ts';
import { linkedLibrary } from '#rulesets/module.ts';
import type { CampaignStats, DerivedCampaign } from '#rulesets/dnd-5e-2024/types.ts';
import { entryNames, loadLibrary, refTargets, type Entry } from '#site/lib/data/library.ts';
import EntryDetail from '#site/components/detail/EntryDetail.astro';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { chaosBand, movement, resolveHex, riskLevel, TERRAIN } from '#site/rulesets/dnd-5e-2024/lib/hex-crawl.ts';
import { validateLibrary } from '#scripts/validate/index.ts';
import { loadRuleset, PROJECT_ROOT } from '#scripts/validate/schema.ts';
import { campaignPlace } from '#site/rulesets/dnd-5e-2024/lib/module.ts';
import { campaignCharacterItems, campaignLines, campaignLoreItems, campaignMapItems, chapterLine } from '#site/rulesets/dnd-5e-2024/lib/campaign.ts';
import { campaignVariants } from '#site/rulesets/dnd-5e-2024/lib/campaign-variants.ts';
import { chapterMarks } from '#site/rulesets/dnd-5e-2024/lib/chapter-marks.ts';
import { createContainer } from '#tests/support/container.ts';
import { ROOT } from '#tests/support/helpers.ts';

const entry = (type: string, id: string, stats: unknown, requires?: Entry['requires']): Entry => ({
  type, id, stats, name: id, summary: 'A sample entry.', ruleset: 'dnd-5e-2024', author: 'test', ...(requires && { requires }),
  meta: { createdAt: '2026-01-01', source: { kind: 'manual' } },
});
const prompts = ['plain', 'bank', 'cut', 'ridge', 'gorge', 'chasm'];
const chapter = {
  title: 'The siege', objective: 'Hold the line.', modules: [{ ref: 'module/outer' }, { ref: 'module/inner' }],
  threads: [{ title: 'Defeat', text: 'Follow the river.' }],
};
const stats: CampaignStats = {
  setting: 'The valley.', objectives: ['Save the city.'], worlds: [{ ref: 'map/world' }],
  chapters: [chapter, { ...chapter, modules: [chapter.modules[0]!] }], players: { min: 3, max: 5 }, length: 'medium', complexity: 'beginner',
  cast: [{ name: 'Mara', role: 'ally', text: 'A guide.', chapters: [2] }],
  lore: [{ title: 'Customs', kind: 'world', text: 'No bells.' }],
  hexCrawl: { guide: 'Roll.' },
};
const zones = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const all = loadLibrary([
  entry('campaign', 'siege', stats, [{ ref: 'variant-rule/3d6-hex-crawl' }]),
  entry('variant-rule', '3d6-hex-crawl', { mode: 'expands', domain: 'exploration', sections: [{
    id: 'combinations', title: 'Combinations', text: '| Tier | Odds | Encounter & Rewards | Combat CR |\n|---|---|---|---|\n| Normal | — | Standard. | Easy |\n| Uncommon | 1/6 | Curious. | Hard CR |',
  }] }),
  entry('module', 'outer', { length: 'delve', levels: { min: 3, max: 4 }, parts: [] }),
  entry('module', 'inner', { length: 'delve', levels: { min: 2, max: 6 }, parts: [{ part: 'map', map: { ref: 'map/crypt' } }] }),
  entry('map', 'world', { scale: 'world', zones }),
  entry('map', 'village', { scale: 'zone', within: { ref: 'map/world', zone: 'b' }, zones }),
  entry('map', 'valley', { scale: 'region', within: { ref: 'map/world', zone: 'a' }, zones, hexTerrain: prompts }),
  entry('map', 'crypt', { scale: 'dungeon', within: { ref: 'map/valley', zone: 'a' }, zones }),
  entry('map', 'elsewhere', { scale: 'world', zones }),
]);
const campaign = all.find((e) => e.entry.type === 'campaign')!;
const svg = '<svg viewBox="0 0 20 20"><rect id="zone-a"/><rect id="zone-b"/></svg>';
const diagrams = new Map(['world', 'village', 'valley', 'crypt'].map((id) => [`map/${id}`, svg]));

describe('campaigns', () => {
  it('counts shared modules once and follows only the selected worlds in zone order', () => {
    expect(campaign.derived).toEqual({
      levels: { min: 2, max: 6 }, modules: 2,
      maps: [
        { ref: 'map/world', depth: 0, scale: 'world', chapters: [1] },
        { ref: 'map/valley', depth: 1, scale: 'region', parent: 'map/world', chapters: [1], hexTerrain: prompts },
        { ref: 'map/crypt', depth: 2, scale: 'dungeon', parent: 'map/valley', chapters: [1] },
        { ref: 'map/village', depth: 1, scale: 'zone', parent: 'map/world', chapters: [] },
      ],
    });
    expect(campaign.shown?.map((l) => l.entry.id)).toEqual(['world', 'outer', 'inner', '3d6-hex-crawl']);
  });

  it('gives the module navigation in first-appearance order even if a chapter revisits it', () => {
    const first = all.find((e) => e.entry.id === 'outer')!;
    const last = all.find((e) => e.entry.id === 'inner')!;
    expect(first.derived.campaigns).toEqual([{ ref: 'campaign/siege', number: 1, count: 2, next: 'module/inner', travel: true }]);
    expect(last.derived.campaigns).toEqual([{ ref: 'campaign/siege', number: 2, count: 2, previous: 'module/outer', travel: true }]);
  });

  it('rejects a local map root and repeated uses of just one adventure', () => {
    const issues = checkCampaignLinks({ ...stats, chapters: [stats.chapters[1]!, stats.chapters[1]!] }, () => ({ type: 'map', stats: { scale: 'room' } }));
    expect(issues.map((issue) => issue.path)).toEqual(['stats.chapters', 'stats.worlds[0]']);
  });

  it('rejects a cast chapter past the last chapter and fewer most players than fewest', () => {
    const issues = checkCampaignLinks({
      ...stats, players: { min: 4, max: 2 }, cast: [{ name: 'Mara', role: 'ally', text: 'A guide.', chapters: [1, 3] }],
    }, () => undefined);
    expect(issues.map((issue) => issue.path)).toEqual(['stats.players', 'stats.cast[0].chapters[1]']);
  });

  it('gives a map the chapters of the modules that show it or a map below it', () => {
    const chapters = mapChapters(stats, linkedLibrary(all.map(({ entry: e }) => e)));
    expect(chapters.get('map/crypt')).toEqual([1]);
    expect(chapters.get('map/valley')).toEqual([1]);
    expect(chapters.get('map/world')).toEqual([1]);
    expect(chapters.has('map/village')).toBe(false);
  });

  it('gives a module its place in its one campaign, and none in several', () => {
    const place = { ref: 'campaign/siege', number: 1, count: 2, travel: true };
    expect(campaignPlace({ campaigns: [place] })).toEqual([{ label: 'In this campaign', value: '1 of 2' }]);
    expect(campaignPlace({ campaigns: [place, { ...place, ref: 'campaign/other' }] })).toEqual([]);
    expect(campaignPlace({})).toEqual([]);
  });

  it('shows the levels it derives and the players, length and complexity it names', () => {
    expect(campaignLines(stats, campaign.derived)).toEqual([
      { label: 'Levels', value: '2–6' }, { label: 'Modules', value: '2' }, { label: 'Players', value: '3–5' },
      { label: 'Length', value: 'Medium' }, { label: 'Complexity', value: 'Beginner' },
    ]);
    expect(campaignLines({ ...stats, players: { min: 4, max: 4 } }, {})[0]).toEqual({ label: 'Players', value: '4' });
  });

  it('rejects arcs and Risk or Chaos prose in the schema', async () => {
    const validate = (await loadRuleset('dnd-5e-2024'))!.stats.get('campaign')!;
    expect(validate(stats)).toBe(true);
    expect(validate({ ...stats, hexCrawl: { guide: 'Roll.', risk: prompts } })).toBe(false);
    expect(validate({ ...stats, hexCrawl: { guide: 'Roll.', chaos: prompts } })).toBe(false);
    const { chapters, ...rest } = stats;
    expect(validate({ ...rest, arcs: chapters })).toBe(false);
  });

  it('shows six tabs and the chapter row on screen, and every panel with no controls on paper', async () => {
    const container = await createContainer();
    const props = { ...campaign, names: entryNames(all), diagrams };
    const screen = await container.renderToString(EntryTemplate, { props });
    for (const id of ['overview', 'chapters', 'characters', 'lore', 'maps', 'variants', 'chapter-1', 'chapter-2', 'hex-crawl']) {
      expect(screen).toContain(`data-tab-id="${id}"`);
    }
    expect(screen).toContain('/module/inner/');
    expect(screen).toContain('/map/crypt/');
    expect(screen).toContain(chapter.threads[0]!.text);
    expect(screen.match(/component-url="[^"]*PreviewList[^"]*"/g)).toHaveLength(3);
    expect(screen).toContain('Chapter 2');
    expect(screen).toContain('data-tabs-aliases');
    expect(screen).not.toContain('href="#travel"');
    for (const { name } of TERRAIN) expect(screen).toContain(name);
    for (const line of prompts) expect(screen).toContain(line);
    expect(screen).not.toMatch(/<th[^>]*>(Risk|Chaos)<\/th>/);
    const paper = await container.renderToString(EntryTemplate, { props: { ...props, mode: 'print' } });
    expect(paper).not.toContain('role="tablist"');
    expect(paper).not.toContain('<button');
    for (const label of ['Overview', 'Chapters', 'Characters', 'Lore', 'Maps', 'Variants', 'Chapter 1', 'Chapter 2']) {
      expect(paper).toContain(`<p class="tabs__fallback-label">${label}</p>`);
    }
    expect(paper.match(/<table>/g)).toHaveLength(2);
    expect(paper).toContain('Severed');
    expect(paper).toContain('<em>chasm</em>');
    expect(paper).toContain('Hard CR');
    // Characters keep their role groups and chapter marks, and lore its headings, with no list controls.
    expect(paper).toMatch(/<span class="label"[^>]*>Ally<\/span>/);
    expect(paper).toContain('aria-label="Chapter 2"');
    expect(paper).toMatch(/<span class="label"[^>]*>World and history<\/span>/);
  });

  it('has no "On this page" list, not even for Reviews, while other types keep theirs', async () => {
    const container = await createContainer();
    const library = await validateLibrary(join(PROJECT_ROOT, 'content'));
    const entries = [...library.entries, ...library.components].map(({ entry: e }) => e as unknown as Entry);
    const real = loadLibrary(entries, library.rules);
    const page = (key: string) => container.renderToString(EntryDetail, {
      props: { loaded: real.find((l) => `${l.entry.type}/${l.entry.id}` === key)!, names: entryNames(real, library.rules), targets: refTargets(real, library.rules), reviewable: true },
    });
    expect(await page('campaign/chains-of-kharaxis')).not.toContain('On this page');
    expect(await page('creature/adult-black-dragon')).toContain('On this page');
  }, 30_000);
});

describe('campaign page parts', () => {
  const refs = { names: entryNames(all), ruleset: 'dnd-5e-2024' };

  it('offers a variant tab only for a required rule the campaign configures', () => {
    const names = new Map([['variant-rule/3d6-hex-crawl', '3D6 Hex Crawl']]);
    const required = [{ ref: 'variant-rule/3d6-hex-crawl' }];
    expect(campaignVariants({ requires: required, stats }, names)).toEqual([
      { id: 'hex-crawl', ref: 'variant-rule/3d6-hex-crawl', label: '3D6 Hex Crawl', configKey: 'hexCrawl' },
    ]);
    expect(campaignVariants({ stats }, names)).toEqual([]);
    const { hexCrawl, ...unconfigured } = stats;
    expect(hexCrawl).toBeDefined();
    expect(campaignVariants({ requires: required, stats: unconfigured }, names)).toEqual([]);
  });

  it('lists the maps in tree order with depth and the chapters that show them', () => {
    const items = campaignMapItems((campaign.derived as unknown as DerivedCampaign).maps, {
      count: 2, names: entryNames(all), href: (ref) => `/${ref}/`, diagram: () => svg,
    });
    expect(items.map((item) => [item.id, item.depth, item.summary])).toEqual([
      ['world', 0, 'World'], ['valley', 1, 'Region · in world'], ['crypt', 2, 'Dungeon · in valley'], ['village', 1, 'Zone · in world'],
    ]);
    expect(items[2]!.markHtml).toContain('aria-label="Chapter 1"');
    expect(items[3]!.markHtml).toBe(chapterMarks(2, []));
  });

  it('groups lore by kind and characters by role, each in authored order', () => {
    const lore = campaignLoreItems({ ...stats, lore: [
      { title: 'Rumor', kind: 'table', text: 'Ask twice.' }, { title: 'Founding', kind: 'world', text: 'Long ago. Then more.' },
    ] }, refs);
    expect(lore.map((item) => [item.group, item.name, item.summary])).toEqual([
      ['World and history', 'Founding', 'Long ago.'], ['At the table', 'Rumor', 'Ask twice.'],
    ]);
    const cast = campaignCharacterItems({ ...stats, cast: [
      { name: 'Ana', role: 'ally', text: 'A smith.' }, { name: 'Bo', role: 'villain', text: '{ref:map/world} — A tyrant. Cruel.' },
      { name: 'Cy', role: 'ally', text: 'A scout.', chapters: [1] },
    ] }, refs);
    expect(cast.map((item) => [item.group, item.name, item.summary])).toEqual([
      ['Villain', 'Bo', 'A tyrant.'], ['Allies', 'Ana', 'A smith.'], ['Allies', 'Cy', 'A scout.'],
    ]);
    expect(cast[1]!.markHtml).toContain('aria-label="Chapters 1, 2"');
    expect(cast[2]!.markHtml).toContain('aria-label="Chapter 1"');
  });

  it('draws one cell per chapter and reads the filled ones aloud', () => {
    expect(chapterMarks(3, [3, 1])).toBe('<span class="chapter-marks" role="img" aria-label="Chapters 1, 3"><span class="chapter-marks__cell" data-on>1</span><span class="chapter-marks__cell">2</span><span class="chapter-marks__cell" data-on>3</span></span>');
    expect(chapterMarks(3, [])).toBe('<span class="visually-hidden">No chapters</span>');
  });

  it('describes a chapter by its modules and their levels', () => {
    expect(chapterLine([1, 2, 3], [{ min: 7, max: 7 }])).toBe('Modules 1–3 · Level 7');
    expect(chapterLine([4], [{ min: 7, max: 8 }])).toBe('Module 4 · Levels 7–8');
    expect(chapterLine([1, 4], [])).toBe('Modules 1, 4');
  });
});

describe('overland travel', () => {
  it('applies pace, mounts and forced slow travel', () => {
    expect(movement('Fast', true, 0)).toEqual({ speed: 4, modifiers: [0, 1, 0] });
    expect(movement('Slow', false, 0)).toEqual({ speed: 0.5, modifiers: [0, -1, 0] });
    expect(movement('Fast', true, 2)).toEqual({ speed: 0.5, modifiers: [0, 0, 2] });
  });

  it('tracks consecutive raw rolls per axis and keeps modified totals unclamped', () => {
    const first = resolveHex([3, 1, 6], [0, -1, 0], prompts);
    expect(first[1]).toMatchObject({ total: 0 });
    const next = resolveHex([1, 1, 6], [0, 0, 2], prompts, first);
    expect(next.map((r) => r.streak)).toEqual([1, 2, 2]);
    expect(next[2]).toMatchObject({ total: 8 });
    expect(resolveHex([3, 1, 5], [0, 0, 0], prompts, next).map((r) => r.streak)).toEqual([1, 3, 1]);
  });

  it('reads Terrain as a relationship with the map scenery, and Risk and Chaos as scores', () => {
    const [terrain, risk, chaos] = resolveHex([3, 5, 2], [0, 0, 0], prompts);
    expect(terrain).toMatchObject({ relationship: { name: 'Divided' }, scenery: 'cut' });
    expect(risk).not.toHaveProperty('relationship');
    expect(Object.keys(risk!).sort()).toEqual(['face', 'streak', 'tier', 'total']);
    expect(Object.keys(chaos!).sort()).toEqual(['face', 'streak', 'tier', 'total']);
  });

  it('places Risk on the meter and Chaos in its band, at the nearest end outside 1–6', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 8].map(riskLevel)).toEqual([1, 1, 2, 3, 4, 5, 6, 6]);
    expect([0, 1, 2, 3, 4, 5, 6, 8].map(chaosBand)).toEqual(['good', 'good', 'good', 'none', 'none', 'bad', 'bad', 'bad']);
  });

  it('lists the same six Terrain relationships, in order, as the 3D6 Hex Crawl rule', async () => {
    const rule = JSON.parse(await readFile(join(ROOT, 'content/dnd-5e-2024/variant-rule/3d6-hex-crawl.json'), 'utf8'));
    const text: string = rule.stats.sections.find((section: { id: string }) => section.id === 'dice-rolls').text;
    const rows = [...text.matchAll(/^\| (\d) \| (\w+) \| (.+?) \|$/gm)].map(([, face, name, line]) => ({ face: Number(face), name, line }));
    expect(rows).toEqual(TERRAIN.map(({ name, line }, i) => ({ face: i + 1, name, line })));
  });
});
