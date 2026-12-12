// A ruleset's rules index at `data/<ruleset>/rules.json` (docs/site.md#index-build): the search
// field's rule results and the hover previews read it. One file for each ruleset with rules pages.
import type { APIRoute, GetStaticPaths } from 'astro';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { entryNames, loadEntries, refPaths, rulesetModule } from '#site/lib/data/library.ts';
import { loadRules, rulesetPublishers } from '#site/lib/rules/data.ts';
import { entrySource } from '#site/lib/shell/sidebar-load.ts';
import { buildRulesIndex } from '#site/lib/search/rules-index.ts';

export const getStaticPaths = (() =>
  loadRules()
    .filter((data) => data.pages.length > 0)
    .map((data) => ({ params: { ruleset: data.ruleset } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const rules = loadRules();
  const data = rules.find((candidate) => candidate.ruleset === params.ruleset)!;
  const all = loadEntries(rules);
  const registry = registryJson as unknown as Registry;
  const source = entrySource(registry, { ruleset: data.ruleset, type: 'equipment', author: 'publisher' })?.name ?? rulesetPublishers()[data.ruleset] ?? '';
  const items = buildRulesIndex(data, registry, entryNames(all, rules), refPaths(rules, all), rulesetModule(data.ruleset), undefined, source);
  return new Response(`${JSON.stringify(items)}\n`, { headers: { 'Content-Type': 'application/json' } });
};
