import type { Issue, LinkedLibrary, LinkTarget } from '../module.ts';
import { HEX_CRAWL_REF } from './hex-crawl.ts';
import type { CampaignStats, DerivedCampaign, DerivedModule, MapStats, ModuleStats } from './types.ts';

/** A shared module keeps its first position, even when two chapters converge on it. */
export const campaignModules = (stats: CampaignStats) => [...new Set(stats.chapters.flatMap((chapter) => chapter.modules.map(({ ref }) => ref)))];

/** The entries a campaign's page shows: its worlds, its modules, and the 3D6 Hex Crawl rule when it carries its settings. */
export const campaignRefs = (stats: CampaignStats) => [...stats.worlds.map(({ ref }) => ref), ...campaignModules(stats), ...(stats.hexCrawl ? [HEX_CRAWL_REF] : [])];

/** Reading order belongs to the campaign. A module can be used in more than one. */
export function campaignNavigation(key: string, library: LinkedLibrary): Pick<DerivedModule, 'campaigns'> {
  const campaigns = library.entries.flatMap((entry) => {
    if (entry.type !== 'campaign') return [];
    const stats = entry.stats as CampaignStats;
    const modules = campaignModules(stats);
    const index = modules.indexOf(key);
    if (index < 0) return [];
    return [{
      ref: `campaign/${entry.id}`, number: index + 1, count: modules.length,
      previous: modules[index - 1], next: modules[index + 1], travel: !!stats.hexCrawl,
    }];
  });
  return campaigns.length ? { campaigns } : {};
}

export function checkCampaignLinks(stats: CampaignStats, target: LinkTarget): Issue[] {
  const issues: Issue[] = [];
  if (campaignModules(stats).length < 2) issues.push({ level: 'error', path: 'stats.chapters', message: 'A campaign needs at least two distinct modules.' });
  if (stats.players.max < stats.players.min) issues.push({ level: 'error', path: 'stats.players', message: 'The most players can’t be fewer than the fewest.' });
  stats.cast?.forEach((person, i) => person.chapters?.forEach((n, j) => {
    if (n > stats.chapters.length) {
      issues.push({ level: 'error', path: `stats.cast[${i}].chapters[${j}]`, message: `Chapter ${n} doesn’t exist; the campaign has ${stats.chapters.length}.` });
    }
  }));
  stats.worlds.forEach(({ ref }, index) => {
    const map = target(ref);
    if (map && (map.stats as MapStats).scale !== 'world') {
      issues.push({ level: 'error', path: `stats.worlds[${index}]`, message: `${ref} must be a world map.` });
    }
  });
  return issues;
}

/** Chapters can share a module. Walk each map once, in the parent's zone order. */
export function deriveCampaign(stats: CampaignStats, library: LinkedLibrary): DerivedCampaign {
  const modules = campaignModules(stats);
  const ranges = modules.flatMap((ref) => (library.resolve(ref)?.stats as ModuleStats | undefined)?.levels ?? []);
  const children = new Map<string, string[]>();
  for (const entry of library.entries) {
    if (entry.type !== 'map') continue;
    const parent = (entry.stats as MapStats).within;
    if (!parent) continue;
    const key = `${parent.ref}#${parent.zone}`;
    children.set(key, [...(children.get(key) ?? []), `map/${entry.id}`]);
  }
  const maps: DerivedCampaign['maps'] = [];
  const seen = new Set<string>();
  const chapters = mapChapters(stats, library);
  function visit(ref: string, depth: number) {
    const map = library.resolve(ref)?.stats as MapStats | undefined;
    if (!map || seen.has(ref)) return;
    seen.add(ref);
    maps.push({
      ref, depth, scale: map.scale, ...(map.within && { parent: map.within.ref }),
      chapters: chapters.get(ref) ?? [], ...(map.hexTerrain && { hexTerrain: map.hexTerrain }),
    });
    for (const zone of map.zones) {
      for (const child of children.get(`${ref}#${zone.id}`) ?? []) visit(child, depth + 1);
    }
  }
  for (const world of stats.worlds) visit(world.ref, 0);
  return {
    modules: modules.length,
    ...(ranges.length && { levels: { min: Math.min(...ranges.map((r) => r.min)), max: Math.max(...ranges.map((r) => r.max)) } }),
    maps,
  };
}

const MAP_REF = /\bmap\/[a-z0-9]+(?:-[a-z0-9]+)*/g;

/**
 * Each map's chapters (1-based): the chapters whose modules show the map in a `map` part or name it in
 * a ref, through their contained arrangements, or show a map below it in the `within` tree.
 */
export function mapChapters(stats: CampaignStats, library: LinkedLibrary): Map<string, number[]> {
  const parent = new Map<string, string>();
  for (const entry of library.entries) {
    const within = entry.type === 'map' ? (entry.stats as MapStats).within : undefined;
    if (within) parent.set(`map/${entry.id}`, within.ref);
  }
  const found = new Map<string, Set<number>>();
  stats.chapters.forEach((chapter, index) => {
    const shown = new Set<string>();
    const seen = new Set<string>();
    const walk = (ref: string) => {
      const target = seen.has(ref) ? undefined : library.resolve(ref);
      seen.add(ref);
      if (!target) return;
      for (const [map] of JSON.stringify(target.stats).matchAll(MAP_REF)) shown.add(map);
      for (const part of (target.stats as { parts?: { part: string; arrangement?: { ref: string } }[] }).parts ?? []) {
        if (part.part === 'arrangement' && part.arrangement) walk(part.arrangement.ref);
      }
    };
    for (const { ref } of chapter.modules) walk(ref);
    for (const map of shown) {
      const up = new Set<string>();
      for (let ref: string | undefined = map; ref && !up.has(ref); ref = parent.get(ref)) {
        up.add(ref);
        found.set(ref, (found.get(ref) ?? new Set()).add(index + 1));
      }
    }
  });
  return new Map([...found].map(([ref, chapters]) => [ref, [...chapters].sort((a, b) => a - b)]));
}
