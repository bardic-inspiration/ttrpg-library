// A ruleset's check bundle at `data/<ruleset>/check.json` (docs/site/create.md#problems): the schemas, blocklist, SRD
// names, and rules primitives and groups the create page compiles into the validator's own checks (lib/check/bundle.ts). A file of its own, so only the create pages load it.
import type { APIRoute, GetStaticPaths } from 'astro';
import type { CheckBundle } from '#lib/check/bundle.ts';
import { loadRules } from '#site/lib/rules/data.ts';
import blocklist from '@library/config/blocklist.json' with { type: 'json' };
import component from '../../../../../schemas/component.schema.json' with { type: 'json' };
import envelope from '../../../../../schemas/envelope.schema.json' with { type: 'json' };

const schemas = import.meta.glob<object>('@library/rulesets/*/schemas/*.schema.json', { eager: true, import: 'default' });
const manifests = import.meta.glob<CheckBundle['manifest']>('@library/rulesets/*/srd-manifest.json', { eager: true, import: 'default' });

const rulesets = (): string[] => [...new Set(Object.keys(schemas).map((path) => /\/rulesets\/([^/]+)\//.exec(path)![1]!))];

export const getStaticPaths = (() => rulesets().map((ruleset) => ({ params: { ruleset } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const id = params.ruleset!;
  const stats = Object.fromEntries(
    Object.entries(schemas)
      .filter(([path]) => path.includes(`/rulesets/${id}/schemas/`))
      .map(([path, schema]) => [/([^/]+)\.schema\.json$/.exec(path)![1]!, schema]),
  );
  const manifest = Object.entries(manifests).find(([path]) => path.includes(`/rulesets/${id}/`))?.[1] ?? {};
  const rules = loadRules().find((data) => data.ruleset === id);
  const bundle: CheckBundle = {
    envelope,
    component,
    stats,
    blocklist: blocklist as string[],
    manifest,
    ...(rules && { rules: { primitives: rules.primitives, groups: Object.fromEntries([...rules.groups].map(([type, tree]) => [type, tree.groups])) } }),
  };
  return new Response(`${JSON.stringify(bundle)}\n`, { headers: { 'Content-Type': 'application/json' } });
};
