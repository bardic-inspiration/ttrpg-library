// The library entries a page form reads beyond its own draft (docs/site/create.md#problems): a subclass's class, for one.
// Each loads from its raw data file, with its `<id>.components.json` when its type owns components, so the sheet can show
// what it reads and the ruleset's link checks can resolve the entry and its components.
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import type { Entry } from '#site/lib/data/library.ts';

/**
 * The entry `key` (`<type>/<id>`) names and, when its type is one of `parents`, the component entries it lists, in order;
 * an empty list when the entry doesn't load.
 */
export async function loadLinked(base: string, ruleset: string, key: string, parents: ReadonlySet<string>): Promise<Entry[]> {
  const [type, id] = key.split('/') as [string, string | undefined];
  if (!id) return [];
  try {
    const response = await fetchFresh(`${base}data/${ruleset}/${type}/${id}.json`);
    if (!response.ok) return [];
    const entry = (await response.json()) as Entry;
    if (!parents.has(type)) return [entry];
    const components = await fetchFresh(`${base}data/${ruleset}/${type}/${id}.components.json`);
    return components.ok ? [entry, ...((await components.json()) as Entry[])] : [entry];
  } catch {
    return [];
  }
}
