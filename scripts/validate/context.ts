// Loads what lib/check's `checkEntry` needs (the schemas, the ruleset module, the blocklist, the SRD names) from the repo's files.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CheckContext } from '#lib/check/index.ts';
import { srdNamesOf } from '#lib/check/names.ts';
import { termMatcher } from '#lib/text.ts';
import type { RulesData } from '#lib/rules.ts';
import { loadComponentValidator, loadEnvelopeValidator, loadRegistry, loadRuleset, PROJECT_ROOT, RULESETS_ROOT, type LoadedRuleset } from './schema.ts';
import { loadBlocklist } from './text.ts';

let blocklistCache: Promise<ReturnType<typeof termMatcher>> | undefined;
/** The repo's blocklist as a matcher, read once. */
export const defaultBlocklist = (): Promise<ReturnType<typeof termMatcher>> => (blocklistCache ??= loadBlocklist(PROJECT_ROOT).then(termMatcher));

export interface ContextOptions {
  rulesetsRoot?: string;
  registry?: CheckContext['registry'];
  ruleset?: LoadedRuleset;
  rules?: RulesData | undefined;
  names?: ReadonlySet<string>;
}

/** The check context for ruleset `id`, or undefined when it has no module. `names` defaults to none. */
export async function loadCheckContext(id: string, options: ContextOptions = {}): Promise<CheckContext | undefined> {
  const rulesetsRoot = options.rulesetsRoot ?? RULESETS_ROOT;
  const ruleset = options.ruleset ?? (await loadRuleset(id, rulesetsRoot));
  if (!ruleset) return undefined;
  const manifest = JSON.parse(await readFile(join(rulesetsRoot, id, 'srd-manifest.json'), 'utf8').catch(() => '{}')) as Parameters<typeof srdNamesOf>[0];
  return {
    schemas: { envelope: await loadEnvelopeValidator(), component: await loadComponentValidator(), stats: ruleset.stats },
    module: ruleset.module,
    rules: options.rules,
    registry: options.registry ?? (await loadRegistry()),
    blocklist: await defaultBlocklist(),
    srdNames: srdNamesOf(manifest),
    names: options.names ?? new Set(),
  };
}
