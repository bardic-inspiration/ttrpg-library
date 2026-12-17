import { describe, expect, it } from 'vitest';
import { checkCampaignLinks } from '#rulesets/dnd-5e-2024/campaigns.ts';
import type { CampaignStats } from '#rulesets/dnd-5e-2024/types.ts';
import { entryNames, loadLibrary, type Entry } from '#site/lib/data/library.ts';
import EntryTemplate from '#site/components/templates/EntryTemplate.astro';
import { movement, resolveHex } from '#site/rulesets/dnd-5e-2024/lib/hex-crawl.ts';
import { createContainer } from '#tests/support/container.ts';

const entry = (type: string, id: string, stats: unknown): Entry => ({
  type, id, stats, name: id, summary: 'A sample entry.', ruleset: 'dnd-5e-2024', author: 'test',
  meta: { createdAt: '2026-01-01', source: { kind: 'manual' } },
});
const prompts = ['plain', 'bank', 'cut', 'ridge', 'gorge', 'chasm'];
const arc = {
  title: 'The siege', objective: 'Hold the line.', modules: [{ ref: 'module/outer' }, { ref: 'module/inner' }],
  threads: [{ title: 'Defeat', text: 'Follow the river.' }],
};
const stats: CampaignStats = {
  setting: 'The valley.', objectives: ['Save the city.'], worlds: [{ ref: 'map/world' }],
  arcs: [arc, { ...arc, modules: [arc.modules[0]!] }], lore: [{ title: 'Customs', text: 'No bells.' }],
  hexCrawl: { guide: 'Roll.', risk: prompts, chaos: prompts },
};
const zones = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
const all = loadLibrary([
  entry('campaign', 'siege', stats),
  entry('module', 'outer', { length: 'delve', levels: { min: 3, max: 4 }, parts: [] }),
  entry('module', 'inner', { length: 'delve', levels: { min: 2, max: 6 }, parts: [] }),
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

  it('gives the module navigation in first-appearance order even if an arc revisits it', () => {
    const first = all.find((e) => e.entry.id === 'outer')!;
    const last = all.find((e) => e.entry.id === 'inner')!;
    expect(first.derived.campaigns).toEqual([{ ref: 'campaign/siege', act: 1, next: 'module/inner', travel: true }]);
    expect(last.derived.campaigns).toEqual([{ ref: 'campaign/siege', act: 2, previous: 'module/outer', travel: true }]);
  });

  it('rejects a local map root and repeated uses of just one adventure', () => {
    const issues = checkCampaignLinks({ ...stats, arcs: [stats.arcs[1]!, stats.arcs[1]!] }, () => ({ type: 'map', stats: { scale: 'room' } }));
    expect(issues.map((issue) => issue.path)).toEqual(['stats.arcs', 'stats.worlds[0]']);
  });

  it('links chapters and descendants on screen and includes all prompt tables without controls on paper', async () => {
    const container = await createContainer();
    const props = { ...campaign, names: entryNames(all), diagrams };
    const screen = await container.renderToString(EntryTemplate, { props });
    expect(screen).toContain('/module/inner/');
    expect(screen).toContain('/map/crypt/');
    expect(screen).toContain('href="#travel"');
    expect(screen).toMatch(/href="[^"]*\/map\/valley\/"[^>]*>View routes on valley/);
    expect(screen).toContain(arc.threads[0]!.text);
    const paper = await container.renderToString(EntryTemplate, { props: { ...props, mode: 'print' } });
    expect(paper.match(/<table>/g)).toHaveLength(3);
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

  it('tracks consecutive raw rolls per axis and clamps only the prompt lookup', () => {
    const tables = [prompts, prompts, prompts];
    const first = resolveHex([3, 1, 6], [0, -1, 0], tables);
    expect(first[1]).toMatchObject({ total: 0, prompt: 'plain' });
    const next = resolveHex([1, 1, 6], [0, 0, 2], tables, first);
    expect(next.map((r) => r.streak)).toEqual([1, 2, 2]);
    expect(next[2]).toMatchObject({ total: 8, prompt: 'chasm' });
    expect(resolveHex([3, 1, 5], [0, 0, 0], tables, next).map((r) => r.streak)).toEqual([1, 3, 1]);
  });
});
