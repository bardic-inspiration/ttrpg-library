// The rules lookups a stat block reads, in the browser (docs/site/templates.md#templates): the create page's
// preview renders through `StatBlockView`, which takes `lookups` instead of loading the rules
// data. They come from `data/<ruleset>/lookups.json`, the entries the build reads
// (lib/rules/lookups.ts), fetched once per page load.
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import { lookupsFrom, type LookupEntry, type Lookups } from '#site/lib/rules/lookups.ts';

const cache = new Map<string, Promise<Lookups>>();

/** Fetches a ruleset's lookups; an unavailable file reads as no lookups. */
export function loadLookups(base: string, ruleset: string): Promise<Lookups> {
  const key = `${base}:${ruleset}`;
  let loading = cache.get(key);
  if (!loading) {
    loading = fetchFresh(`${base}data/${ruleset}/lookups.json`).then(async (response) => lookupsFrom(response.ok ? ((await response.json()) as LookupEntry[]) : []));
    cache.set(key, loading);
    loading.catch(() => cache.delete(key));
  }
  return loading;
}
