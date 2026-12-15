// What the create forms' checks need, as one served file (docs/site/create.md#problems): the schemas, the blocklist, and
// the SRD names, built from the repo's files by the data route and compiled in the browser into the same `CheckContext`
// the validator uses. Node-free.

import type { CheckContext } from './index.ts';
import { newAjv } from './schema.ts';
import { srdNamesOf } from './names.ts';
import { termMatcher } from '#lib/text.ts';
import type { Registry } from '#lib/registry.ts';
import type { RulesetModule } from '#rulesets/module.ts';

/** `data/<ruleset>/check.json`. */
export interface CheckBundle {
  envelope: object;
  component: object;
  /** Every schema file of the ruleset, `common` included, by file name without `.schema.json`. */
  stats: Record<string, object>;
  blocklist: string[];
  /** The ruleset's SRD manifest, `srd-manifest.json`. */
  manifest: Parameters<typeof srdNamesOf>[0];
}

/** Compiles a served bundle into the validator's context. `names` are the names of the library's other entries of the type. */
export function contextFromBundle(bundle: CheckBundle, module: RulesetModule, registry: Registry, names: ReadonlySet<string>): CheckContext {
  const envelopeAjv = newAjv();
  const envelope = envelopeAjv.compile(bundle.envelope);
  const componentAjv = newAjv();
  componentAjv.addSchema(bundle.envelope);
  const component = componentAjv.compile(bundle.component);
  const ajv = newAjv();
  for (const schema of Object.values(bundle.stats)) ajv.addSchema(schema);
  const stats = new Map<string, ReturnType<typeof ajv.compile>>();
  for (const [type, schema] of Object.entries(bundle.stats)) {
    if (type === 'common') continue;
    const validate = ajv.getSchema((schema as { $id: string }).$id);
    if (validate) stats.set(type, validate);
  }
  return {
    schemas: { envelope, component, stats },
    module,
    registry,
    blocklist: termMatcher(bundle.blocklist),
    srdNames: srdNamesOf(bundle.manifest),
    names,
  };
}
