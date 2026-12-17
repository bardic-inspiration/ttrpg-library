import type { Issue, LinkedLibrary, LinkTarget } from '../module.ts';
import type { CampaignStats, DerivedCampaign, DerivedModule, MapStats, ModuleStats } from './types.ts';

/** A shared chapter keeps its first position, even when two arcs converge on it. */
export const campaignChapters = (stats: CampaignStats) => [...new Set(stats.arcs.flatMap((arc) => arc.modules.map(({ ref }) => ref)))];

export const campaignRefs = (stats: CampaignStats) => [...stats.worlds.map(({ ref }) => ref), ...campaignChapters(stats)];

/** Reading order belongs to the campaign. A module can be used in more than one. */
export function campaignNavigation(key: string, library: LinkedLibrary): Pick<DerivedModule, 'campaigns'> {
  const campaigns = library.entries.flatMap((entry) => {
    if (entry.type !== 'campaign') return [];
    const stats = entry.stats as CampaignStats;
    const chapters = campaignChapters(stats);
    const index = chapters.indexOf(key);
    if (index < 0) return [];
    return [{
      ref: `campaign/${entry.id}`, act: index + 1,
      previous: chapters[index - 1], next: chapters[index + 1], travel: !!stats.hexCrawl,
    }];
  });
  return campaigns.length ? { campaigns } : {};
}

export function checkCampaignLinks(stats: CampaignStats, target: LinkTarget): Issue[] {
  const issues: Issue[] = [];
  if (campaignChapters(stats).length < 2) issues.push({ level: 'error', path: 'stats.arcs', message: 'A campaign needs at least two distinct modules.' });
  stats.worlds.forEach(({ ref }, index) => {
    const map = target(ref);
    if (map && (map.stats as MapStats).scale !== 'world') {
      issues.push({ level: 'error', path: `stats.worlds[${index}]`, message: `${ref} must be a world map.` });
    }
  });
  return issues;
}

/** Arcs can share a module. Walk each map once, in the parent's zone order. */
export function deriveCampaign(stats: CampaignStats, library: LinkedLibrary): DerivedCampaign {
  const chapters = campaignChapters(stats);
  const ranges = chapters.flatMap((ref) => (library.resolve(ref)?.stats as ModuleStats | undefined)?.levels ?? []);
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
  function visit(ref: string, depth: number) {
    const map = library.resolve(ref)?.stats as MapStats | undefined;
    if (!map || seen.has(ref)) return;
    seen.add(ref);
    maps.push({ ref, depth, ...(map.hexTerrain && { hexTerrain: map.hexTerrain }) });
    for (const zone of map.zones) {
      for (const child of children.get(`${ref}#${zone.id}`) ?? []) visit(child, depth + 1);
    }
  }
  for (const world of stats.worlds) visit(world.ref, 0);
  return {
    modules: chapters.length,
    ...(ranges.length && { levels: { min: Math.min(...ranges.map((r) => r.min)), max: Math.max(...ranges.map((r) => r.max)) } }),
    maps,
  };
}
