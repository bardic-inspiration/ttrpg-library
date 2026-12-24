import { readFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { checkBalance, checkSkeletons } from './balance.ts';
import { checkComponents, checkImage, checkMapDiagram, checkPath, MAP_TYPE, checkUniqueness, type ComponentListing, type FileIssue } from './library.ts';
import { entryKey, entryZones, linkEntries, objectRefs, REF_TOKEN, type Link, type RefEntry } from '#lib/refs.ts';
import {
  PROJECT_ROOT,
  RULESETS_ROOT,
  loadEnvelopeValidator,
  loadRegistry,
  loadRuleset,
  loadRulesValidators,
  type LoadedRuleset,
} from './schema.ts';
import type { EntryBody, EntryHead } from '#lib/library-index.ts';
import type { RulesData } from '#lib/rules.ts';
import { checkExtensionLinks, checkRulesLinks, groupProblem, loadRules, type LinkEnds } from './rules.ts';
import { termMatcher } from '#lib/text.ts';
import { HOMEBREW, isOfficial, PUBLISHER } from '#rulesets/module.ts';
import { accepts, checkLicenses, type Licenses } from '#lib/licenses.ts';
import { directivesAt, textDirectivesProblems, typeDirectives } from '#lib/directives/registry.ts';
import { runChecks, type CheckContext, type EntryChecks } from '#lib/check/index.ts';
import { formatErrors, validateWithText } from '#lib/check/schema.ts';
import { defaultBlocklist, loadCheckContext } from './context.ts';
import { listEntryFiles } from './walk.ts';

export interface ValidationError {
  /**
   * The file, by its path from the repo root (the content root's parent): `content/<ruleset>/<type>/<id>.json`
   * for an entry, `rulesets/<ruleset>/rules/…` for rules data.
   */
  file: string;
  message: string;
}

/** An entry that passed the schema stage, with its derived values. */
export interface ValidEntry {
  /** Its file under the content root, such as `dnd-5e-2024/creature/cinder-hound.json`. */
  file: string;
  entry: EntryBody;
  derived: Record<string, unknown>;
  /** Resolved refs out of this entry, in document order (docs/content-model.md#references). */
  refs: Link[];
  /** Resolved refs into this entry from other entries. */
  refBy: Link[];
  /** Every markdown-subset string in the entry (docs/content-model.md#text-fields), `description` first, then `stats` in document order. */
  texts: { path: string; text: string }[];
}

/**
 * A component that passed the schema stage (docs/content-model.md#components): no `summary`, and
 * the key of the entry that lists it.
 */
export interface ValidComponent extends Omit<ValidEntry, 'entry'> {
  entry: EntryHead & { stats: unknown; [key: string]: unknown };
  /** The parent's key, `<type>/<id>`. */
  parent: string;
}

/** An entry's `source` and `author` (docs/content-model.md#source-and-author); the schema requires `author`. */
const origin = (entry: { [key: string]: unknown }): { source?: string; author: string } => ({
  ...(typeof entry.source === 'string' ? { source: entry.source } : {}),
  author: entry.author as string,
});

export interface ValidationResult {
  /** Every entry file, under the content root. */
  files: string[];
  errors: ValidationError[];
  warnings: ValidationError[];
  /** Every entry but components, which are in `components`. */
  entries: ValidEntry[];
  /** Components with exactly one valid parent, in file order. */
  components: ValidComponent[];
  /** The rules data of each ruleset that has rules types (docs/rulesets.md#rules-data). */
  rules: RulesData[];
}

export interface ValidateOptions {
  /** Where `image` paths resolve. Defaults to the content root's parent (the repo root). */
  assetsRoot?: string;
  /** Where ruleset folders live. Defaults to the repo's rulesets/; tests point it at a fixture ruleset. */
  rulesetsRoot?: string;
  /** The registry (config/types.json). Defaults to the repo's. */
  registry?: Record<string, { types: Record<string, unknown> }>;
}

let defaultLicensesCache: Promise<Licenses> | undefined;
const defaultLicenses = () => (defaultLicensesCache ??= loadLicenses(PROJECT_ROOT));

const repoRulesCache = new Map<string, ReturnType<typeof loadRules>>();
function loadRepoRules(
  id: string,
  rulesetsRoot: string,
  ruleset: LoadedRuleset,
  rulesValidators: Awaited<ReturnType<typeof loadRulesValidators>>,
  blocklist: ReturnType<typeof termMatcher>,
) {
  if (resolve(rulesetsRoot) === resolve(RULESETS_ROOT)) {
    let cached = repoRulesCache.get(id);
    if (!cached) {
      cached = loadRules(join(rulesetsRoot, id), `rulesets/${id}`, ruleset, rulesValidators, blocklist);
      repoRulesCache.set(id, cached);
    }
    return cached;
  }
  return loadRules(join(rulesetsRoot, id), `rulesets/${id}`, ruleset, rulesValidators, blocklist);
}

/**
 * Validates every entry under `root` (docs/rulesets/dnd-5e-2024.md#consistency-checks): JSON, the envelope and
 * `stats` schemas, a known ruleset and type, then the ruleset-independent and
 * ruleset consistency checks. Errors fail; warnings are reported only.
 */
export async function validateLibrary(root: string, options: ValidateOptions = {}): Promise<ValidationResult> {
  const assetsRoot = options.assetsRoot ?? dirname(resolve(root));
  const files = await listEntryFiles(root);
  // Issues name an entry's file from the repo root, as they do a rules file (`rulesets/<id>/…`).
  const contentDir = basename(resolve(root));
  const repoPath = (file: string) => `${contentDir}/${file}`;
  const issues: FileIssue[] = [];
  const error = (file: string, message: string) => issues.push({ level: 'error', file, message });
  const envelope = await loadEnvelopeValidator();
  const registry = options.registry ?? (await loadRegistry());
  const rulesetsRoot = options.rulesetsRoot ?? RULESETS_ROOT;
  const blocklist = await defaultBlocklist();
  const licenses = await defaultLicenses();
  const rulesets = new Map<string, LoadedRuleset | undefined>();
  const heads: EntryHead[] = [];
  const entries: Omit<ValidEntry, 'refs' | 'refBy'>[] = [];
  const components: (Omit<ValidComponent, 'refs' | 'refBy' | 'parent'> & { parents: string[] })[] = [];
  const linkable: RefEntry[] = [];

  // Every registered ruleset's rules data, whether or not any entry uses it (docs/rulesets.md#rules-data).
  const rules: RulesData[] = [];
  const rulesLinks: { data: RulesData; linkable: RefEntry[]; rel: string }[] = [];
  const sources = new Map<string, string | undefined>();
  const rulesValidators = await loadRulesValidators();
  for (const id of Object.keys(registry)) {
    const ruleset = await loadRuleset(id, rulesetsRoot);
    rulesets.set(id, ruleset);
    for (const { file, message } of ruleset?.schemaIssues ?? []) error(`rulesets/${id}/schemas/${file}`, message);
    issues.push(...(await checkBalance(join(rulesetsRoot, id), `rulesets/${id}`)));
    issues.push(...(await checkSkeletons(join(rulesetsRoot, id), `rulesets/${id}`)));
    // Every ruleset names its publisher, whose entries are official (docs/rulesets.md#the-ruleset-module).
    const publisher: unknown = ruleset?.module.definition.publisher;
    if (ruleset && (typeof publisher !== 'string' || publisher.trim() === '')) error(`rulesets/${id}/ruleset.json`, 'publisher: missing; name who publishes the ruleset');
    // A type's `textDirectives` names known directives and, in `lists`, part types its schema has (docs/content-model.md#directives).
    for (const [type, config] of Object.entries(registry[id]?.types ?? {})) {
      const textDirectives = (config as { textDirectives?: Parameters<typeof textDirectivesProblems>[1] } | undefined)?.textDirectives;
      if (!textDirectives) continue;
      for (const message of textDirectivesProblems(`${id}.types.${type}`, textDirectives)) error('config/types.json', message);
      const parts = (ruleset?.stats.get(type)?.schema as { $defs?: { Part?: { properties?: { part?: { enum?: string[] } } } } } | undefined)?.$defs?.Part?.properties?.part?.enum;
      if (!Array.isArray(textDirectives.lists)) continue;
      if (!parts) {
        error('config/types.json', `${id}.types.${type}.textDirectives.lists: ${type} has no part types to take a list default`);
        continue;
      }
      for (const name of textDirectives.lists) {
        if (!parts.includes(name)) error('config/types.json', `${id}.types.${type}.textDirectives.lists: "${name}" isn't a part type of ${type}`);
      }
    }
    if (!ruleset?.module.definition.rules?.length) continue;
    const loaded = await loadRepoRules(id, rulesetsRoot, ruleset, rulesValidators, blocklist);
    issues.push(...loaded.issues);
    heads.push(...loaded.heads);
    linkable.push(...loaded.linkable);
    rules.push(loaded.data);
    rulesLinks.push({ data: loaded.data, linkable: loaded.linkable, rel: `rulesets/${id}` });
  }

  // One check context per ruleset (lib/check/index.ts), built when its first entry needs it.
  const contexts = new Map<string, CheckContext>();
  const checkContext = async (id: string, ruleset: LoadedRuleset): Promise<CheckContext> => {
    let context = contexts.get(id);
    if (!context) {
      context = (await loadCheckContext(id, { rulesetsRoot, registry: registry as CheckContext['registry'], ruleset, rules: rules.find((r) => r.ruleset === id) }))!;
      contexts.set(id, context);
    }
    return context;
  };

  for (const contentFile of files) {
    const file = repoPath(contentFile);
    let data: unknown;
    try {
      data = JSON.parse(await readFile(join(root, contentFile), 'utf8'));
    } catch (e) {
      error(file, `invalid JSON: ${(e as Error).message}`);
      continue;
    }
    const head = (typeof data === 'object' && data !== null ? data : {}) as { ruleset?: unknown };
    if (typeof head.ruleset === 'string' && !rulesets.has(head.ruleset)) {
      rulesets.set(head.ruleset, registry[head.ruleset] ? await loadRuleset(head.ruleset, rulesetsRoot) : undefined);
    }
    const loadedRuleset = typeof head.ruleset === 'string' ? rulesets.get(head.ruleset) : undefined;
    let checks: EntryChecks;
    if (loadedRuleset) {
      checks = runChecks(data, await checkContext(head.ruleset as string, loadedRuleset));
    } else {
      // No ruleset to check against: the entry's envelope is still checked, then the ruleset is reported unknown.
      const result = validateWithText(envelope, data);
      checks = { issues: formatErrors(envelope.errors).map((message) => ({ level: 'error', message })), texts: [], stage: result.valid ? 'unknown' : 'envelope', reported: new Set() };
      if (!result.valid) checks.stage = 'envelope';
    }
    for (const { level, message } of checks.issues) issues.push({ level, file, message });
    if (checks.stage === 'envelope') continue;
    const entry = data as ValidComponent['entry'] & { summary?: string };
    // An imported entry's license is one the source allowlist accepts for imports (docs/licensing.md#source-allowlist).
    const license = (entry.meta as { source?: { license?: { id: string } } }).source?.license;
    if (license && !accepts(licenses, 'import', license.id)) {
      error(file, `meta.source.license.id: "${license.id}" isn't a license config/licenses.json accepts for imports (${licenses.kinds.import?.join(', ')})`);
    }
    const official = isOfficial(entry);
    const componentType = loadedRuleset?.module.definition.components?.find((c) => c.type === entry.type);
    heads.push({
      file,
      ruleset: entry.ruleset,
      type: entry.type,
      id: entry.id,
      name: entry.name,
      ...(entry.image ? { image: entry.image } : {}),
      ...(official ? { official } : {}),
      ...(componentType ? { component: true } : {}),
    });
    const linked: RefEntry = { file, ruleset: entry.ruleset, type: entry.type, id: entry.id };
    if (typeof entry.description === 'string') linked.description = entry.description;
    if (Array.isArray(entry.requires)) linked.requires = entry.requires as { ref: string; note?: string }[];
    linkable.push(linked);
    sources.set(`${entry.ruleset}:${entryKey(entry)}`, typeof entry.source === 'string' ? entry.source : undefined);
    const pathError = checkPath({ ...entry, file: contentFile });
    if (pathError) error(file, pathError);
    issues.push(...(await checkImage({ ...entry, file }, assetsRoot)));

    if (!loadedRuleset) {
      error(file, `ruleset: unknown ruleset "${entry.ruleset}"; it needs a rulesets/${entry.ruleset}/ folder and a config/types.json entry`);
      continue;
    }
    const ruleset = loadedRuleset;
    const rulesType = ruleset.module.definition.rules?.find((r) => r.type === entry.type);
    if (license && entry.author !==(entry.meta as { source: { license: { author: string } } }).source.license.author) {
      error(file, `author: an imported entry's author is its license's, "${(entry.meta as { source: { license: { author: string } } }).source.license.author}"`);
    }
    if (checks.stage !== 'done') continue;
    const rulesData = rules.find((r) => r.ruleset === entry.ruleset);
    // A map's diagram is checked against its zones, so only once its stats pass (docs/content-model.md#map-diagrams).
    if (entry.type === MAP_TYPE) {
      const zones = (entryZones(entry.stats) ?? []).map((zone) => zone.id);
      issues.push(...(await checkMapDiagram({ ...entry, file }, zones, assetsRoot)));
    }
    if (rulesType) {
      const tree = rules.find((r) => r.ruleset === entry.ruleset)?.groups.get(entry.type);
      const problem = groupProblem(tree, entry);
      if (problem) error(file, problem);
    }
    linked.stats = entry.stats;
    const valid = {
      file: contentFile,
      derived: ruleset.module.derive(entry.type, entry.stats, rulesData),
      texts: checks.texts,
    };
    if (componentType) components.push({ ...valid, entry, parents: componentType.parents });
    else entries.push({ ...valid, entry: entry as ValidEntry['entry'] });
  }

  issues.push(...checkUniqueness(heads));
  const { links, issues: refIssues } = linkEntries(linkable);

  // Rules data links to the ruleset's official entries, which only the ruleset's own content holds: a
  // link to a missing one is an error there, and ignored when a small library is checked against it.
  const rulesTypes = (ruleset: string) => new Set(rules.find((r) => r.ruleset === ruleset)?.types.map((t) => t.type));
  const ownContent = resolve(root) === join(dirname(resolve(rulesetsRoot)), 'content');
  const resolvable = (ruleset: string, ref: string) => ownContent || rulesTypes(ruleset).has(ref.slice(0, ref.indexOf('/')));
  for (const { file, message } of refIssues) {
    const from = /^rulesets\/([^/]+)\//.exec(file)?.[1];
    const missing = /ref "([^"#]+)[^"]*" does not resolve: no /.exec(message)?.[1];
    if (from && missing && !resolvable(from, missing)) continue;
    error(file, message);
  }

  // Rules data and extensions link only to what they may (docs/rulesets.md#rules-data).
  const ends: LinkEnds = new Map(
    heads.map((h) => {
      const key = `${h.ruleset}:${h.type}/${h.id}`;
      return [key, { official: h.official === true, ...(sources.get(key) === undefined ? {} : { source: sources.get(key) }) }] as const;
    }),
  );
  for (const { data, linkable: ruleLinkable, rel } of rulesLinks) issues.push(...checkRulesLinks(data, ruleLinkable, rel, ends, (ref) => resolvable(data.ruleset, ref)));
  for (const { file, entry } of entries) {
    const rulesType = rulesets.get(entry.ruleset)?.module.definition.rules?.find((r) => r.type === entry.type);
    if (rulesType) issues.push(...checkExtensionLinks(entry as Parameters<typeof checkExtensionLinks>[0], repoPath(file), ends));
  }

  // Checks that read a ref's target (docs/rulesets/dnd-5e-2024.md#consistency-checks), once every ref resolves.
  const targets = new Map(linkable.map((l) => [entryKey(l), l]));
  const target = (key: string) => {
    const found = targets.get(key);
    return found && found.stats !== undefined ? { type: found.type, stats: found.stats } : undefined;
  };
  const byName = new Map(heads.map((h) => [`${h.ruleset}/${h.type}/${h.name}`, `${h.type}/${h.id}`]));
  for (const { file, entry } of [...entries, ...components]) {
    const checkLinks = rulesets.get(entry.ruleset)?.module.checkLinks;
    if (!checkLinks) continue;
    const official = isOfficial(entry);
    const named = (type: string, name: string) => byName.get(`${entry.ruleset}/${type}/${name}`);
    for (const issue of checkLinks(entry.type, entry.stats, target, named, entryKey(entry))) {
      if (official && issue.level === 'warning') continue;
      issues.push({ level: issue.level, file: repoPath(file), message: `${issue.path}: ${issue.message}` });
    }
  }

  // Each component's parent is the one entry whose stats list it by ref (docs/content-model.md#components).
  const listedBy = new Map<string, ComponentListing['listedBy']>();
  for (const { file, entry } of entries) {
    for (const { ref } of objectRefs(entry.stats)) listedBy.set(ref, [...(listedBy.get(ref) ?? []), { file: repoPath(file), type: entry.type, id: entry.id, ...origin(entry) }]);
  }
  const listings: ComponentListing[] = components.map(({ file, entry, parents }) => ({
    file: repoPath(file),
    type: entry.type,
    id: entry.id,
    name: entry.name,
    parents,
    listedBy: listedBy.get(entryKey(entry)) ?? [],
    ...origin(entry),
  }));
  const componentIssues = checkComponents(listings);
  issues.push(...componentIssues);
  const badComponents = new Set(componentIssues.map((i) => i.file));

  const pick = (level: FileIssue['level']) =>
    issues.filter((i) => i.level === level).map(({ file, message }) => ({ file, message }));
  const linksOf = (e: { entry: { type: string; id: string } }) => links.get(entryKey(e.entry)) ?? { refs: [], refBy: [] };
  const withLinks = entries.map((e) => ({ ...e, ...linksOf(e) }));
  const validComponents = components
    .filter((c) => !badComponents.has(repoPath(c.file)))
    .map(({ parents, ...c }) => {
      const parent = listedBy.get(entryKey(c.entry))!.find((p) => parents.includes(p.type))!;
      return { ...c, ...linksOf(c), parent: entryKey(parent) };
    });
  return { files, errors: pick('error'), warnings: pick('warning'), entries: withLinks, components: validComponents, rules };
}

/** config/licenses.json (docs/licensing.md#source-allowlist), checked. */
export async function loadLicenses(root: string): Promise<Licenses> {
  const data: unknown = JSON.parse(await readFile(join(root, 'config/licenses.json'), 'utf8'));
  const problems = checkLicenses(data);
  if (problems.length > 0) throw new Error(`config/licenses.json: ${problems.join('; ')}`);
  return data as Licenses;
}
