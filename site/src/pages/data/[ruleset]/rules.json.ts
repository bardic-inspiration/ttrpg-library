// A ruleset's rules index at `data/<ruleset>/rules.json` (docs/site.md#index-build): the search
// field's rule results and the hover previews read it. One file for each ruleset with rules pages.
import type { APIRoute, GetStaticPaths } from 'astro';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#lib/registry.ts';
import { entryNames, loadEntries, rulesetModule } from '#site/lib/data/library.ts';
import { rulePaths } from '#lib/rules.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import { buildRulesIndex } from '#site/lib/search/rules-index.ts';

export const getStaticPaths = (() =>
  loadRules()
    .filter((data) => data.pages.length > 0)
    .map((data) => ({ params: { ruleset: data.ruleset } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const rules = loadRules();
  const data = rules.find((candidate) => candidate.ruleset === params.ruleset)!;
  const all = loadEntries(rules);
  const items = buildRulesIndex(data, registryJson as unknown as Registry, entryNames(all, rules), new Map(rules.flatMap((rule) => [...rulePaths(rule)])), rulesetModule(data.ruleset));
  return new Response(`${JSON.stringify(items)}\n`, { headers: { 'Content-Type': 'application/json' } });
};
