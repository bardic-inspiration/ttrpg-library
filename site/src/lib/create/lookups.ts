// The rules lookups a stat block reads, in the browser (docs/site/templates.md#templates): the create page's
// preview renders through `StatBlockView`, which takes `lookups` instead of loading the rules
// data. They come from `data/<ruleset>/lookups.json`, the entries the build reads
// (lib/rules/lookups.ts), fetched once per page load.
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import { lookupsFrom, type LookupEntry, type Lookups } from '#site/lib/rules/lookups.ts';

const cache = new Map<string, Promise<LookupEntry[]>>();

/** Fetches a ruleset's lookup entries, which the editor's `@` search and rule mentions read too; an unavailable file reads as none. */
export function loadLookupEntries(base: string, ruleset: string): Promise<LookupEntry[]> {
  const key = `${base}:${ruleset}`;
  let loading = cache.get(key);
  if (!loading) {
    loading = fetchFresh(`${base}data/${ruleset}/lookups.json`).then(async (response) => (response.ok ? ((await response.json()) as LookupEntry[]) : []));
    cache.set(key, loading);
    loading.catch(() => cache.delete(key));
  }
  return loading;
}

/** A ruleset's lookups. */
export const loadLookups = async (base: string, ruleset: string): Promise<Lookups> => lookupsFrom(await loadLookupEntries(base, ruleset));
