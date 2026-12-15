import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { CheckBundle } from '#lib/check/bundle.ts';
import type { Entry } from '#site/lib/data/library.ts';

const ROOT = process.cwd();
const read = (...path: string[]): unknown => JSON.parse(readFileSync(join(ROOT, ...path), 'utf8'));

export const RULESET = 'dnd-5e-2024';

export const set1 = read('tests/fixtures/create/set-1.json') as { ruleset: string; ids: Record<string, string[]> };

/** The set-1 fixtures, as the library's files have them. */
export const fixtures = Object.entries(set1.ids).flatMap(([type, ids]) =>
  ids.map((id) => ({ type, id, entry: read('content', RULESET, type, `${id}.json`) as Entry })),
);

/** The check bundle `data/<ruleset>/check.json` serves, built from the same files. */
export function checkBundle(): CheckBundle {
  const dir = join(ROOT, 'rulesets', RULESET, 'schemas');
  const stats = Object.fromEntries(
    readdirSync(dir)
      .filter((file) => file.endsWith('.schema.json'))
      .map((file) => [file.replace(/\.schema\.json$/, ''), read('rulesets', RULESET, 'schemas', file) as object]),
  );
  return {
    envelope: read('schemas/envelope.schema.json') as object,
    component: read('schemas/component.schema.json') as object,
    stats,
    blocklist: read('config/blocklist.json') as string[],
    manifest: read('rulesets', RULESET, 'srd-manifest.json') as CheckBundle['manifest'],
  };
}
