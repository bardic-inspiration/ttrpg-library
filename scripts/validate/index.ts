import { readFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { checkBalance } from './balance.ts';
import { checkComponents, checkImage, checkMapDiagram, checkPath, MAP_TYPE, checkUniqueness, type ComponentListing, type FileIssue } from './library.ts';
import { entryKey, entryZones, linkEntries, objectRefs, REF_TOKEN, type Link, type RefEntry } from '#lib/refs.ts';
import {
  PROJECT_ROOT,
  RULESETS_ROOT,
  formatErrors,
  loadComponentValidator,
  loadEnvelopeValidator,
  loadRegistry,
  loadRuleset,
  loadRulesValidators,
  validateWithText,
  type LoadedRuleset,
} from './schema.ts';
import type { EntryBody, EntryHead } from '#lib/library-index.ts';
import type { RulesData } from '#lib/rules.ts';
import { checkExtensionLinks, checkRulesLinks, groupProblem, loadRules, type LinkEnds } from './rules.ts';
import { termMatcher } from '#lib/text.ts';
import { HOMEBREW, isOfficial, PUBLISHER } from '#rulesets/module.ts';
import { accepts, checkLicenses, type Licenses } from '#lib/licenses.ts';
import { directivesAt, textDirectivesProblems, typeDirectives } from '#lib/directives/registry.ts';
import { checkBlocklist, checkMarkdown, checkPlaceholders, loadBlocklist, stringsIn } from './text.ts';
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

let defaultBlocklistCache: Promise<ReturnType<typeof termMatcher>> | undefined;
const defaultBlocklist = () => (defaultBlocklistCache ??= loadBlocklist(PROJECT_ROOT).then(termMatcher));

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
  const componentEnvelope = await loadComponentValidator();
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

  for (const contentFile of files) {
    const file = repoPath(contentFile);
    let data: unknown;
    try {
      data = JSON.parse(await readFile(join(root, contentFile), 'utf8'));
    } catch (e) {
      error(file, `invalid JSON: ${(e as Error).message}`);
      continue;
    }
    // A component has its own envelope (docs/content-model.md#components), chosen by its ruleset's definition.
    const head = (typeof data === 'object' && data !== null ? data : {}) as { ruleset?: unknown; type?: unknown };
    if (typeof head.ruleset === 'string' && !rulesets.has(head.ruleset)) {
      rulesets.set(head.ruleset, registry[head.ruleset] ? await loadRuleset(head.ruleset, rulesetsRoot) : undefined);
    }
    const componentType =
      typeof head.ruleset === 'string' && typeof head.type === 'string'
        ? rulesets.get(head.ruleset)?.module.definition.components?.find((c) => c.type === head.type)
        : undefined;
    const validateEnvelope = componentType ? componentEnvelope : envelope;
    const envelopeResult = validateWithText(validateEnvelope, data);
    if (!envelopeResult.valid) {
      for (const message of formatErrors(validateEnvelope.errors)) error(file, message);
      continue;
    }
    const entry = data as ValidComponent['entry'] & { summary?: string };
    for (const { path, text } of envelopeResult.texts) for (const message of checkMarkdown(path, text)) error(file, message);
    for (const message of checkBlocklist(entry, blocklist)) error(file, message);
    for (const message of checkPlaceholders(entry)) error(file, message);
    // An imported entry's license is one the source allowlist accepts for imports (docs/licensing.md#source-allowlist).
    const license = (entry.meta as { source?: { license?: { id: string } } }).source?.license;
    if (license && !accepts(licenses, 'import', license.id)) {
      error(file, `meta.source.license.id: "${license.id}" isn't a license config/licenses.json accepts for imports (${licenses.kinds.import?.join(', ')})`);
    }
    const official = isOfficial(entry);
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
    linkable.push(linked);
    sources.set(`${entry.ruleset}:${entryKey(entry)}`, typeof entry.source === 'string' ? entry.source : undefined);
    const pathError = checkPath({ ...entry, file: contentFile });
    if (pathError) error(file, pathError);
    issues.push(...(await checkImage({ ...entry, file }, assetsRoot)));

    if (!rulesets.has(entry.ruleset)) {
      rulesets.set(entry.ruleset, registry[entry.ruleset] ? await loadRuleset(entry.ruleset, rulesetsRoot) : undefined);
    }
    const ruleset = rulesets.get(entry.ruleset);
    if (!ruleset) {
      error(file, `ruleset: unknown ruleset "${entry.ruleset}"; it needs a rulesets/${entry.ruleset}/ folder and a config/types.json entry`);
      continue;
    }
    const validateStats = ruleset.stats.get(entry.type);
    // An extension is an entry of a rules type that takes them (docs/rulesets.md#rules-data).
    const rulesType = ruleset.module.definition.rules?.find((r) => r.type === entry.type);
    if (rulesType && !rulesType.extensions) {
      error(file, `type: "${entry.type}" is a rules type that takes no extensions; its rules are kept in rulesets/${entry.ruleset}/rules/`);
      continue;
    }
    const known = componentType ? true : (ruleset.module.definition.types.includes(entry.type) || rulesType) && registry[entry.ruleset]?.types[entry.type];
    if (componentType && !validateStats) {
      error(file, `type: component type "${entry.type}" for ${entry.ruleset} has no schema; it needs schemas/${entry.type}.schema.json`);
      continue;
    }
    if (!known || !validateStats) {
      error(file, `type: unknown type "${entry.type}" for ${entry.ruleset}; it must be listed in ruleset.json, have a schema, and have a config/types.json entry`);
      continue;
    }
    if (rulesType && official) error(file, `author: an extension is homebrew; the ruleset's official rules are kept in rulesets/${entry.ruleset}/rules/ as primitives`);
    // The publisher is named by "publisher", so official content is told apart in one way (docs/content-model.md#source-and-author).
    if (entry.author === ruleset.module.definition.publisher) {
      error(file, `author: "${entry.author}" is the ruleset's publisher; write "${PUBLISHER}" for official content`);
    }
    // "homebrew" is the author filter's value for all homebrew, so no entry may take it as a name.
    // The Library's filters fold author keys to lowercase, so any casing of a reserved value collides with it.
    const folded = typeof entry.author === 'string' ? entry.author.toLowerCase() : undefined;
    if (folded === HOMEBREW) error(file, `author: "${entry.author}" is reserved for the Library's Homebrew filter; credit a name`);
    if (folded === PUBLISHER && entry.author !== PUBLISHER) error(file, `author: "${entry.author}" is reserved for official content, written "${PUBLISHER}"; credit a name`);
    if (license && entry.author !==(entry.meta as { source: { license: { author: string } } }).source.license.author) {
      error(file, `author: an imported entry's author is its license's, "${(entry.meta as { source: { license: { author: string } } }).source.license.author}"`);
    }
    const statsResult = validateWithText(validateStats, entry.stats, 'stats');
    if (!statsResult.valid) {
      for (const message of formatErrors(validateStats.errors, 'stats')) error(file, message);
      continue;
    }
    const { allow } = typeDirectives(registry as Parameters<typeof typeDirectives>[0], entry.ruleset, entry.type);
    for (const { path, text } of statsResult.texts) for (const message of checkMarkdown(path, text, directivesAt(path, entry.stats, allow))) error(file, message);
    // A {ref:…} token renders only in text fields (docs/content-model.md#references); anywhere else it would show as typed.
    const textPaths = new Set(statsResult.texts.map((t) => t.path));
    const plain = [
      { path: 'name', text: entry.name },
      ...(entry.summary === undefined ? [] : [{ path: 'summary', text: entry.summary }]),
      ...stringsIn(entry.stats, 'stats').filter((s) => !textPaths.has(s.path)),
    ];
    for (const { path } of plain.filter(({ text }) => new RegExp(REF_TOKEN.source).test(text))) {
      error(file, `${path}: a {ref:…} token works only in text fields (rules text and description)`);
    }
    // Official content is literal (docs/content-model.md#srd-and-custom-entries): its deviations and authored
    // numbers match the published text, so the ruleset's review warnings are skipped.
    const rulesData = rules.find((r) => r.ruleset === entry.ruleset);
    for (const issue of ruleset.module.check(entry.type, entry.stats, rulesData, { official })) {
      if (official && issue.level === 'warning') continue;
      issues.push({ level: issue.level, file, message: `${issue.path}: ${issue.message}` });
    }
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
      texts: [...envelopeResult.texts, ...statsResult.texts],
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
