// The checks one entry gets on its own (docs/content-model.md#validation, docs/rulesets/dnd-5e-2024.md#consistency-checks),
// shared by `npm run validate` and the create forms. Node-free: the caller loads the schemas, the ruleset module,
// the blocklist, and the names, and passes them in the context.

import type { ValidateFunction } from 'ajv/dist/2020.js';
import { directivesAt, typeDirectives } from '#lib/directives/registry.ts';
import { REF_TOKEN } from '#lib/refs.ts';
import type { Registry } from '#lib/registry.ts';
import type { RulesData } from '#lib/rules.ts';
import type { TermMatcher } from '#lib/text.ts';
import { HOMEBREW, isOfficial, PUBLISHER, type RulesetModule } from '#rulesets/module.ts';
import { editDistance, normalizeName, SRD_NAME_MESSAGE, takesSrdName } from './names.ts';
import { formatErrors, validateWithText } from './schema.ts';
import { checkBlocklist, checkMarkdown, checkPlaceholders, stringsIn } from './text.ts';

export interface Issue {
  level: 'error' | 'warning';
  message: string;
}

/** What `checkEntry` needs, loaded once by the caller. */
export interface CheckContext {
  /** The entry envelope's validator, and the component envelope's for a ruleset with components. */
  schemas: {
    envelope: ValidateFunction;
    component: ValidateFunction;
    /** The `stats` validator of each type. */
    stats: ReadonlyMap<string, ValidateFunction>;
  };
  /** The ruleset's module, and its rules data when it has any. */
  module: RulesetModule;
  rules?: RulesData | undefined;
  /** config/types.json, for the directives a type allows. */
  registry: Registry;
  blocklist: TermMatcher;
  /** Every SRD name of the ruleset, any type, lowercased. */
  srdNames: ReadonlySet<string>;
  /** The names of the library's other entries of the entry's type, as written. A duplicate is an error, a near duplicate a warning. */
  names: ReadonlySet<string>;
}

/** An entry as the checks read it. */
type Checked = { ruleset: string; type: string; id: string; name: string; summary?: string; description?: string; author: string; stats: unknown; [key: string]: unknown };

export interface EntryChecks {
  issues: Issue[];
  /** Every markdown-subset string the envelope and `stats` schemas mark, once both pass. */
  texts: { path: string; text: string }[];
  /** How far the entry got: `envelope` and `stats` stop at their schema's failure, `unknown` at a type the ruleset lacks, `done` ran every check. */
  stage: 'envelope' | 'unknown' | 'stats' | 'done';
  /** With `full`, the paths a schema reported, at or under which a later check's issue is the same mistake. */
  reported: ReadonlySet<string>;
}

export interface CheckOptions {
  /**
   * Run every check on an unfinished entry, as the create page does: go on past a failed envelope or `stats` schema, drop a
   * later issue at or under a path a schema reported, and take nothing from a ruleset check that can't read the stats.
   */
  full?: boolean;
}

/** The path a message is about, such as `stats.duration.amount`; a missing key is at the key, not at what holds it. */
function pathOf(message: string): string | undefined {
  const missing = /^([^:]+): missing required key "([^"]+)"$/.exec(message);
  if (missing) return missing[1] === '(entry)' ? missing[2] : `${missing[1]}.${missing[2]}`;
  return /^((?:stats|name|summary|description|author|id)[^:\s]*): /.exec(message)?.[1];
}

/** The value at a path such as `stats.actions[0].adjust`. */
const valueAt = (entry: unknown, path: string): unknown =>
  path.split(/[.[\]]+/).filter(Boolean).reduce<unknown>((at, key) => (at as Record<string, unknown> | undefined)?.[key], entry);

/** Whether `message` is about a path in `reported`, or one under it. All of `stats` covers only itself. */
export function isReported(message: string, reported: ReadonlySet<string>): boolean {
  const path = pathOf(message);
  if (path === undefined) return false;
  return [...reported].some((at) => path === at || (at !== 'stats' && (path.startsWith(`${at}.`) || path.startsWith(`${at}[`))));
}

/** The issues for `entry` alone, and what the stages learned. `checkEntry` is the issues. */
export function runChecks(entry: unknown, context: CheckContext, { full = false }: CheckOptions = {}): EntryChecks {
  const issues: Issue[] = [];
  const reported = new Set<string>();
  const add = (issue: Issue) => {
    if (!isReported(issue.message, reported)) issues.push(issue);
  };
  const error = (message: string) => add({ level: 'error', message });
  const schemaErrors = (messages: string[]) => {
    // Under `full`, a choice between forms is one mistake, not also a missing key for each form.
    const choices = full ? messages.flatMap((m) => /^(.*): must match exactly one schema in oneOf$/.exec(m)?.[1] ?? []) : [];
    messages = messages.filter((m) => !choices.some((at) => m.startsWith(`${at}: missing required key `)));
    for (const message of messages) issues.push({ level: 'error', message });
    if (!full) return;
    for (const message of messages) {
      const path = pathOf(message);
      if (path !== undefined) reported.add(path);
    }
  };
  const result = (stage: EntryChecks['stage'], texts: EntryChecks['texts'] = []): EntryChecks => ({ issues, texts, stage, reported });
  const { module, schemas } = context;
  const definition = module.definition;
  const head = (typeof entry === 'object' && entry !== null ? entry : {}) as { type?: unknown };
  // A component has its own envelope (docs/content-model.md#components).
  const componentType = typeof head.type === 'string' ? definition.components?.find((c) => c.type === head.type) : undefined;
  const validateEnvelope = componentType ? schemas.component : schemas.envelope;
  const envelopeResult = validateWithText(validateEnvelope, entry);
  if (!envelopeResult.valid) {
    schemaErrors(formatErrors(validateEnvelope.errors));
    if (!full || typeof head.type !== 'string') return result('envelope');
  }
  // Past a failed envelope, a name that is no string reads as blank.
  const e = (envelopeResult.valid ? entry : { ...head, name: String((head as { name?: unknown }).name ?? '') }) as Checked;
  for (const { path, text } of envelopeResult.texts) for (const message of checkMarkdown(path, text)) error(message);
  for (const message of checkBlocklist(e, context.blocklist)) error(message);
  for (const message of checkPlaceholders(e)) error(message);
  const official = isOfficial(e);
  if (!componentType && !(full && e.name.trim() === '')) nameIssues(e.name, context.names).forEach(add);

  const validateStats = schemas.stats.get(e.type);
  // An extension is an entry of a rules type that takes them (docs/rulesets.md#rules-data).
  const rulesType = definition.rules?.find((r) => r.type === e.type);
  if (rulesType && !rulesType.extensions) {
    error(`type: "${e.type}" is a rules type that takes no extensions; its rules are kept in rulesets/${e.ruleset}/rules/`);
    return result('unknown');
  }
  const known = componentType ? true : (definition.types.includes(e.type) || rulesType) && context.registry[e.ruleset]?.types[e.type];
  if (componentType && !validateStats) {
    error(`type: component type "${e.type}" for ${e.ruleset} has no schema; it needs schemas/${e.type}.schema.json`);
    return result('unknown');
  }
  if (!known || !validateStats) {
    error(`type: unknown type "${e.type}" for ${e.ruleset}; it must be listed in ruleset.json, have a schema, and have a config/types.json entry`);
    return result('unknown');
  }
  // A custom entry never takes an SRD name (docs/content-model.md#srd-and-custom-entries).
  if (!official && !componentType && takesSrdName(e.name, context.srdNames)) error(SRD_NAME_MESSAGE(e.name));
  if (rulesType && official) error(`author: an extension is homebrew; the ruleset's official rules are kept in rulesets/${e.ruleset}/rules/ as primitives`);
  // The publisher is named by "publisher", so official content is told apart in one way (docs/content-model.md#source-and-author).
  if (e.author === definition.publisher) error(`author: "${e.author}" is the ruleset's publisher; write "${PUBLISHER}" for official content`);
  // "homebrew" is the author filter's value for all homebrew, so no entry may take it as a name.
  // The Library's filters fold author keys to lowercase, so any casing of a reserved value collides with it.
  const folded = typeof e.author === 'string' ? e.author.toLowerCase() : undefined;
  if (folded === HOMEBREW) error(`author: "${e.author}" is reserved for the Library's Homebrew filter; credit a name`);
  if (folded === PUBLISHER && e.author !== PUBLISHER) error(`author: "${e.author}" is reserved for official content, written "${PUBLISHER}"; credit a name`);

  const statsResult = validateWithText(validateStats, e.stats, 'stats');
  if (!statsResult.valid) {
    schemaErrors(formatErrors(validateStats.errors, 'stats'));
    if (!full) return result('stats');
  }
  const { allow } = typeDirectives(context.registry as Parameters<typeof typeDirectives>[0], e.ruleset, e.type);
  for (const { path, text } of statsResult.texts) for (const message of checkMarkdown(path, text, directivesAt(path, e.stats, allow))) error(message);
  // A {ref:…} token renders only in text fields (docs/content-model.md#references); anywhere else it would show as typed.
  const textPaths = new Set(statsResult.texts.map((t) => t.path));
  const plain = [
    { path: 'name', text: e.name },
    ...(e.summary === undefined ? [] : [{ path: 'summary', text: e.summary }]),
    ...stringsIn(e.stats, 'stats').filter((s) => !textPaths.has(s.path)),
  ];
  for (const { path } of plain.filter(({ text }) => new RegExp(REF_TOKEN.source).test(text))) {
    error(`${path}: a {ref:…} token works only in text fields (rules text and description)`);
  }
  // Official content is literal (docs/content-model.md#srd-and-custom-entries): its deviations and authored
  // numbers match the published text, so the ruleset's review warnings are skipped.
  let found: ReturnType<typeof module.check> = [];
  try {
    found = module.check(e.type, e.stats, context.rules, { official });
  } catch (cause) {
    // Half-filled stats the schema refuses may be unreadable, and the schema already names what's wrong.
    if (!full || statsResult.valid) throw cause;
  }
  for (const issue of found) {
    if (official && issue.level === 'warning') continue;
    // Nor, on an unfinished entry, is a warning about a value that is still blank.
    if (full && issue.level === 'warning' && !(envelopeResult.valid && statsResult.valid) && valueAt(e, issue.path) === undefined) continue;
    add({ level: issue.level, message: `${issue.path}: ${issue.message}` });
  }
  if (!envelopeResult.valid) return result('envelope');
  if (!statsResult.valid) return result('stats');
  return result('done', [...envelopeResult.texts, ...statsResult.texts]);
}

/** Every issue `entry` has on its own, errors and warnings (docs/content-model.md#validation). */
export function checkEntry(entry: unknown, context: CheckContext): Issue[] {
  return runChecks(entry, context).issues;
}

/** A name another entry of the type already has is an error; one within two edits of it, a warning (docs/content-model.md#ids-and-names). */
export function nameIssues(name: string, others: ReadonlySet<string>): Issue[] {
  const issues: Issue[] = [];
  for (const other of others) {
    if (other.toLowerCase() === name.toLowerCase()) issues.push({ level: 'error', message: `name: "${name}" is already used by another entry of this type` });
    else if (editDistance(normalizeName(other), normalizeName(name)) <= 2) issues.push({ level: 'warning', message: `name: "${name}" is close to "${other}"` });
  }
  return issues;
}
