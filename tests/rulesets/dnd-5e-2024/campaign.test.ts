import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkCampaignLinks, mapChapters } from '#rulesets/dnd-5e-2024/campaigns.ts';
import { linkedLibrary } from '#rulesets/module.ts';
import type { CampaignStats } from '#rulesets/dnd-5e-2024/types.ts';
import { entryNames, loadLibrary, type Entry } from '#site/lib/data/library.ts';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { chaosBand, movement, resolveHex, riskLevel, TERRAIN } from '#site/rulesets/dnd-5e-2024/lib/hex-crawl.ts';
import { loadRuleset } from '#scripts/validate/schema.ts';
import { campaignLines } from '#site/rulesets/dnd-5e-2024/lib/campaign.ts';
import { createContainer } from '#tests/support/container.ts';
import { ROOT } from '#tests/support/helpers.ts';

const entry = (type: string, id: string, stats: unknown): Entry => ({
  type, id, stats, name: id, summary: 'A sample entry.', ruleset: 'dnd-5e-2024', author: 'test',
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
  entry('campaign', 'siege', stats),
  entry('module', 'outer', { length: 'delve', levels: { min: 3, max: 4 }, parts: [] }),
  entry('module', 'inner', { length: 'delve', levels: { min: 2, max: 6 }, parts: [{ part: 'map', map: { ref: 'map/crypt' } }] }),
  entry('map', 'world', { scale: 'world', zones }),
  entry('map', 'village', { scale: 'zone', within: { ref: 'map/world', zone: 'b' }, zones }),
  entry('map', 'valley', { scale: 'region', within: { ref: 'map/world', zone: 'a' }, zones, hexTerrain: prompts }),
  entry('map', 'crypt', { scale: 'dungeon', within: { ref: 'map/valley', zone: 'a' }, zones }),
  entry('map', 'elsewhere', { scale: 'world', zones }),
]);
const campaign = all.find((e) => e.entry.type === 'campaign')!;
const diagrams = new Map([['map/world', '<svg viewBox="0 0 20 20"><rect id="zone-a"/><rect id="zone-b"/></svg>']]);

describe('campaigns', () => {
  it('counts shared modules once and follows only the selected worlds in zone order', () => {
    expect(campaign.derived).toEqual({
      levels: { min: 2, max: 6 }, modules: 2,
      maps: [
        { ref: 'map/world', depth: 0 }, { ref: 'map/valley', depth: 1, hexTerrain: prompts },
        { ref: 'map/crypt', depth: 2 }, { ref: 'map/village', depth: 1 },
      ],
    });
    expect(campaign.shown?.map((l) => l.entry.id)).toEqual(['world', 'outer', 'inner']);
  });

  it('gives the module navigation in first-appearance order even if a chapter revisits it', () => {
    const first = all.find((e) => e.entry.id === 'outer')!;
    const last = all.find((e) => e.entry.id === 'inner')!;
    expect(first.derived.campaigns).toEqual([{ ref: 'campaign/siege', number: 1, next: 'module/inner', travel: true }]);
    expect(last.derived.campaigns).toEqual([{ ref: 'campaign/siege', number: 2, previous: 'module/outer', travel: true }]);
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

  it('shows the levels it derives and the players, length and complexity it names', () => {
    expect(campaignLines(stats, campaign.derived)).toEqual([
      { label: 'Levels', value: '2–6' }, { label: 'Players', value: '3–5' },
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

  it('links modules and descendants on screen and prints one Terrain table per overland map without controls', async () => {
    const container = await createContainer();
    const props = { ...campaign, names: entryNames(all), diagrams };
    const screen = await container.renderToString(EntryTemplate, { props });
    expect(screen).toContain('/module/inner/');
    expect(screen).toContain('/map/crypt/');
    expect(screen).toContain('href="#travel"');
    expect(screen).toMatch(/href="[^"]*\/map\/valley\/"[^>]*>View routes on valley/);
    expect(screen).toContain(chapter.threads[0]!.text);
    const paper = await container.renderToString(EntryTemplate, { props: { ...props, mode: 'print' } });
    expect(paper.match(/<table>/g)).toHaveLength(1);
    expect(paper).toContain('Severed: A gap or drop cuts the way. chasm');
    expect(paper).not.toContain('<button');
    expect(paper).not.toContain('id="travel"');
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
