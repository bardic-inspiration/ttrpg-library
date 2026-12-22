// A ruleset's rules lookups at `data/<ruleset>/lookups.json` (docs/site.md#index-build): the names, qualifiers, and
// category nouns of its primitives and groups, which a stat block rendered in the browser reads
// (`lib/create/lookups.ts`). A file of its own, so only the create pages load it.
import type { APIRoute, GetStaticPaths } from 'astro';
import { loadRules } from '#site/lib/rules/data.ts';
import { refPaths } from '#site/lib/data/library.ts';
import { lookupEntries } from '#site/lib/rules/lookups.ts';

export const getStaticPaths = (() => loadRules().map((data) => ({ params: { ruleset: data.ruleset } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const data = loadRules().find((candidate) => candidate.ruleset === params.ruleset)!;
  return new Response(`${JSON.stringify(lookupEntries([data], refPaths([data])))}\n`, { headers: { 'Content-Type': 'application/json' } });
};
