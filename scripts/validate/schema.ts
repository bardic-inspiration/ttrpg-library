// The schema stage (docs/content-model.md#entry-envelope, docs/rulesets.md#the-ruleset-module): Ajv with JSON Schema draft 2020-12.

import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ValidateFunction } from 'ajv/dist/2020.js';
import { newAjv } from '#lib/check/schema.ts';
import type { RulesetModule } from '#rulesets/module.ts';
import type { Registry } from '#lib/registry.ts';
import { displayIssues, type Schema } from '#lib/schema-walk.ts';

/**
 * The repo root, where schemas/, rulesets/, and config/ live: the nearest
 * directory above this module that holds config/types.json. Searching rather
 * than counting `..` keeps it right when Astro bundles this module into
 * site/dist (the style guide builds the fixtures at build time).
 */
export const PROJECT_ROOT = findRoot(import.meta.dirname);

function findRoot(start: string): string {
  for (let dir = start; ; dir = dirname(dir)) {
    if (existsSync(join(dir, 'config/types.json'))) return dir;
    if (dirname(dir) === dir) return join(import.meta.dirname, '../..');
  }
}

const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, 'utf8'));

let envelopeValidatorCache: Promise<ValidateFunction> | undefined;

export function loadEnvelopeValidator(): Promise<ValidateFunction> {
  return (envelopeValidatorCache ??= readJson(join(PROJECT_ROOT, 'schemas/envelope.schema.json')).then((schema) =>
    newAjv().compile(schema as object),
  ));
}

let componentValidatorCache: Promise<ValidateFunction> | undefined;

/** The component envelope (docs/content-model.md#components), which reuses the entry envelope's definitions. */
export function loadComponentValidator(): Promise<ValidateFunction> {
  return (componentValidatorCache ??= (async () => {
    const ajv = newAjv();
    ajv.addSchema((await readJson(join(PROJECT_ROOT, 'schemas/envelope.schema.json'))) as object);
    return ajv.compile((await readJson(join(PROJECT_ROOT, 'schemas/component.schema.json'))) as object);
  })());
}

/** Where the repo's rulesets live. */
export const RULESETS_ROOT = join(PROJECT_ROOT, 'rulesets');

/** The validators for rules data (docs/rulesets.md#rules-data): a primitive's file, a groups file, and pages.json. */
export interface RulesValidators {
  primitive: ValidateFunction;
  groups: ValidateFunction;
  pages: ValidateFunction;
}

let rulesValidatorsCache: Promise<RulesValidators> | undefined;

export function loadRulesValidators(): Promise<RulesValidators> {
  return (rulesValidatorsCache ??= (async () => {
    const ajv = newAjv();
    const load = async (name: string) => ajv.compile((await readJson(join(PROJECT_ROOT, 'schemas', name))) as object);
    return { primitive: await load('primitive.schema.json'), groups: await load('rules-groups.schema.json'), pages: await load('rules-pages.schema.json') };
  })());
}

export interface LoadedRuleset {
  module: RulesetModule;
  /** `stats` validators by type, for types with a schema file. */
  stats: Map<string, ValidateFunction>;
  /** Misplaced or malformed keywords in the schema files, by file name (docs/content-model.md#display). */
  schemaIssues: { file: string; message: string }[];
}

const repoRulesetCache = new Map<string, Promise<LoadedRuleset | undefined>>();

/**
 * Loads `rulesets/<id>/`: its module and every `schemas/<type>.schema.json`.
 * Returns undefined when the folder or its index.ts is missing.
 */
export function loadRuleset(id: string, rulesetsRoot: string = RULESETS_ROOT): Promise<LoadedRuleset | undefined> {
  if (resolve(rulesetsRoot) === resolve(RULESETS_ROOT)) {
    let cached = repoRulesetCache.get(id);
    if (!cached) {
      cached = loadRulesetUncached(id, rulesetsRoot);
      repoRulesetCache.set(id, cached);
    }
    return cached;
  }
  return loadRulesetUncached(id, rulesetsRoot);
}

async function loadRulesetUncached(id: string, rulesetsRoot: string): Promise<LoadedRuleset | undefined> {
  const dir = join(rulesetsRoot, id);
  let schemaFiles: string[];
  try {
    schemaFiles = await readdir(join(dir, 'schemas'));
  } catch {
    return undefined;
  }
  // The repo's own rulesets import by an alias the bundler can follow; a fixture ruleset by file URL.
  const { ruleset } = (
    resolve(rulesetsRoot) === resolve(RULESETS_ROOT)
      ? await import(`#rulesets/${id}/index.ts`)
      : await import(pathToFileURL(join(dir, 'index.ts')).href)
  ) as { ruleset: RulesetModule };
  const ajv = newAjv();
  const schemas = await Promise.all(
    schemaFiles.filter((f) => f.endsWith('.schema.json')).map(async (f) => ({ file: f, schema: (await readJson(join(dir, 'schemas', f))) as object })),
  );
  for (const { schema } of schemas) ajv.addSchema(schema);
  const files = new Map(schemas.map(({ file, schema }) => [file, schema as Schema]));
  const schemaIssues = schemas.flatMap(({ file, schema }) =>
    displayIssues(schema as Schema, { root: schema as Schema, files }).map((message) => ({ file, message })),
  );
  const stats = new Map<string, ValidateFunction>();
  for (const { file, schema } of schemas) {
    const type = file.replace(/\.schema\.json$/, '');
    if (type === 'common') continue;
    const validate = ajv.getSchema((schema as { $id: string }).$id);
    if (validate) stats.set(type, validate);
  }
  return { module: ruleset, stats, schemaIssues };
}

let registryCache: Promise<Registry> | undefined;

/** config/types.json (docs/site.md#type-registry): the rulesets and types it registers, and each type's display keys. */
export function loadRegistry(): Promise<Registry> {
  return (registryCache ??= readJson(join(PROJECT_ROOT, 'config/types.json')) as Promise<Registry>);
}

export { readJson };
