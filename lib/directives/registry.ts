// The directive registry (config/directives.json) and per-type permission (docs/content-model.md#directives).
// Fails on a malformed entry, so a typo can't silently disable a directive.

import directivesJson from '../../config/directives.json' with { type: 'json' };

export interface DirectiveDef {
  /** Each option's kind: a bare `flag` or a `text` value (`key="value"`). */
  options: Record<string, 'flag' | 'text'>;
  /** `list` is exactly one list; `table` is exactly one pipe table; `markdown` is any markdown-subset text. */
  body: 'list' | 'table' | 'markdown';
}

export type DirectiveRegistry = Record<string, DirectiveDef>;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Checks `data` as config/directives.json and returns it, or throws naming the bad entry. */
export function parseRegistry(data: unknown): DirectiveRegistry {
  if (!isRecord(data)) throw new Error('config/directives.json must be an object of directives');
  for (const [name, def] of Object.entries(data)) {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error(`config/directives.json: "${name}" isn't a valid directive name`);
    if (!isRecord(def)) throw new Error(`config/directives.json: "${name}" must be an object`);
    if (def.body !== 'list' && def.body !== 'table' && def.body !== 'markdown') throw new Error(`config/directives.json: "${name}".body must be "list", "table", or "markdown"`);
    if (!isRecord(def.options)) throw new Error(`config/directives.json: "${name}".options must be an object`);
    for (const [option, kind] of Object.entries(def.options)) {
      if (!/^[a-z][a-z0-9-]*$/.test(option)) throw new Error(`config/directives.json: "${name}" option "${option}" isn't a valid name`);
      if (kind !== 'flag' && kind !== 'text') throw new Error(`config/directives.json: "${name}".options.${option} must be "flag" or "text"`);
    }
    const extra = Object.keys(def).filter((k) => k !== 'body' && k !== 'options');
    if (extra.length) throw new Error(`config/directives.json: "${name}" has an unknown key "${extra[0]}"`);
  }
  return data as unknown as DirectiveRegistry;
}

let cached: DirectiveRegistry | undefined;
/** The registry, checked once. It's imported rather than read, so the site bundles it. */
export function loadRegistry(): DirectiveRegistry {
  return (cached ??= parseRegistry(directivesJson));
}

/** One directive's definition, or undefined for an unknown name. */
export function directive(name: string, registry: DirectiveRegistry = loadRegistry()): DirectiveDef | undefined {
  return Object.prototype.hasOwnProperty.call(registry, name) ? registry[name] : undefined;
}

/** A type's `textDirectives` entry as config/types.json holds it. */
export interface TextDirectives {
  allow?: unknown;
  lists?: unknown;
}

/** Problems in one `textDirectives` entry: a name that isn't an array of strings, or an unknown directive. */
export function textDirectivesProblems(where: string, value: TextDirectives, registry: DirectiveRegistry = loadRegistry()): string[] {
  const problems: string[] = [];
  const names = (key: 'allow' | 'lists'): string[] => {
    const list = value[key];
    if (list === undefined) return [];
    if (!Array.isArray(list) || !list.every((n) => typeof n === 'string')) {
      problems.push(`${where}.textDirectives.${key} must be an array of strings`);
      return [];
    }
    return list as string[];
  };
  for (const name of names('allow')) {
    if (!directive(name, registry)) problems.push(`${where}.textDirectives.allow: unknown directive "${name}"`);
  }
  names('lists');
  return problems;
}

/**
 * The directives a type's `stats` text may use, and the part types whose text gets the list default.
 * Both are empty for a type with no `textDirectives`.
 */
export function typeDirectives(
  typesConfig: Record<string, { types?: Record<string, { textDirectives?: TextDirectives } | undefined> } | undefined>,
  ruleset: string,
  type: string,
): { allow: Set<string>; lists: Set<string> } {
  const entry = typesConfig[ruleset]?.types?.[type]?.textDirectives;
  const strings = (v: unknown): Set<string> => new Set(Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string') : []);
  return { allow: strings(entry?.allow), lists: strings(entry?.lists) };
}

/** The part types whose `text` renders directives on the site. A `description` reads aloud and holds none. */
export const DIRECTIVE_PARTS: ReadonlySet<string> = new Set(['prose', 'dm-guide', 'hook']);

const NONE: ReadonlySet<string> = new Set();

/**
 * The directives the `stats` text at `path` may use: the type's `allow`, except inside an
 * arrangement's parts, where only a directive part's `text` takes them (a sequence's fields and a
 * description render none).
 */
export function directivesAt(path: string, stats: unknown, allow: ReadonlySet<string>): ReadonlySet<string> {
  if (!path.startsWith('stats.parts[')) return allow;
  const at = /^stats\.parts\[(\d+)\]\.text$/.exec(path);
  const parts = (stats as { parts?: unknown } | undefined)?.parts;
  const part = at && Array.isArray(parts) ? (parts[Number(at[1])] as { part?: unknown } | undefined)?.part : undefined;
  return typeof part === 'string' && DIRECTIVE_PARTS.has(part) ? allow : NONE;
}
