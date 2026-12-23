// A test aid for the create forms' /evaluate rounds, lens B: one changed value at a time. `changesTo` lists a change for every kind
// of input an entry's stats (and its components') hold, read off the type's schema, so a run can record what each one moves.
import type { LibraryEntry } from './rule-breaks.ts';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Schema = { [key: string]: unknown };
/** The schemas by file name, `creature.schema.json`. */
export type Schemas = Readonly<Record<string, Schema>>;

export interface Change {
  /** The path of the changed value, `abilities.str`, `actions.1.damage.0.dice`, `class-feature.3.levels.0`. */
  path: string;
  /** The path with each list position a star and each `kind` named, which two entries share: `actions.*[save].damage.*.dice`. */
  input: string;
  from: Json | undefined;
  /** The new value; undefined takes it out. */
  to: Json | undefined;
}

const isObject = (v: unknown): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A schema with its `$ref` followed, and the file it's written in. */
function follow(schema: Schema | undefined, file: string, schemas: Schemas): { schema: Schema; file: string } | undefined {
  let at = schema;
  let inFile = file;
  while (at && typeof at.$ref === 'string') {
    const [name, pointer = ''] = at.$ref.split('#') as [string, string?];
    if (name) inFile = name;
    let to: unknown = schemas[inFile];
    for (const part of pointer.split('/').filter(Boolean)) to = (to as Schema | undefined)?.[part];
    at = to as Schema | undefined;
  }
  return at && { schema: at, file: inFile };
}

/** Every schema a value at `key` may take under `parent`, through its `oneOf`, `anyOf`, and `allOf`. */
function under(parent: { schema: Schema; file: string }, key: string | number, value: unknown, schemas: Schemas): { schema: Schema; file: string }[] {
  const out: { schema: Schema; file: string }[] = [];
  const branches = [parent, ...(['oneOf', 'anyOf'] as const).flatMap((k) => ((parent.schema[k] as Schema[] | undefined) ?? []).flatMap((s) => follow(s, parent.file, schemas) ?? []))];
  for (const branch of branches) {
    const kind = (branch.schema.properties as Record<string, Schema> | undefined)?.kind?.const;
    if (kind !== undefined && isObject(value) && value.kind !== kind) continue;
    const next = typeof key === 'number' ? (branch.schema.items as Schema) : ((branch.schema.properties as Record<string, Schema> | undefined)?.[key] ?? (typeof branch.schema.additionalProperties === 'object' ? (branch.schema.additionalProperties as Schema) : undefined));
    const found = next && follow(next, branch.file, schemas);
    if (found) out.push(found);
  }
  return out;
}

const leafSchemas = (at: { schema: Schema; file: string }[], schemas: Schemas): Schema[] =>
  at.flatMap(({ schema, file }): Schema[] => [schema, ...(['oneOf', 'anyOf'] as const).flatMap((k) => ((schema[k] as Schema[] | undefined) ?? []).flatMap((s): Schema[] => { const f = follow(s, file, schemas); return f ? [f.schema] : []; }))]);

const DICE = /^(\d+)(d\d+)(.*)$/;

/** Another value of the kind `value` is, by its schemas; undefined when there's no other. */
export function another(value: Json, options: Schema[], path: string, refs: (type: string) => string[]): Json | undefined {
  const allowed = options.flatMap((s) => (Array.isArray(s.enum) ? (s.enum as Json[]) : []));
  if (allowed.length > 0 && allowed.includes(value)) {
    const at = allowed.indexOf(value);
    // A challenge rating moves far enough to change the Proficiency Bonus.
    const step = path === 'cr' ? 8 : 1;
    return allowed[at + step] ?? allowed[Math.max(0, at - step)];
  }
  if (typeof value === 'boolean') return !value;
  if (typeof value === 'number') {
    const max = Math.min(...options.flatMap((s) => (typeof s.maximum === 'number' ? [s.maximum] : [])), Infinity);
    const min = Math.max(...options.flatMap((s) => (typeof s.minimum === 'number' ? [s.minimum] : [])), -Infinity);
    const step = /speed|senses|reach|range|telepathy|size$/.test(path) ? 10 : /levels?(\.|$)|subclassLevels/i.test(path) ? 1 : 4;
    return value + step <= max ? value + step : value - step >= min ? value - step : undefined;
  }
  if (typeof value !== 'string') return undefined;
  const dice = DICE.exec(value);
  if (dice) return `${Number(dice[1]) + 2}${dice[2]}${dice[3]}`;
  const ref = /^([a-z-]+)\/[a-z0-9-]+$/.exec(value);
  if (ref) return refs(ref[1]!).find((r) => r !== value);
  if (/^d\d+$/.test(value)) return value === 'd12' ? 'd6' : 'd12';
  return `${value} Zebra`;
}

/** The path as two entries share it, each list position a star, with the `kind` of what it holds. */
const starred = (parts: { key: string | number; kind?: string }[]): string =>
  parts.map(({ key, kind }) => `${typeof key === 'number' ? '*' : key}${kind ? `[${kind}]` : ''}`).join('.');

/** A change to every value of `stats`, and taking out every part its schema doesn't require. */
export function changesTo(stats: unknown, type: string, schemas: Schemas, refs: (type: string) => string[], prefix = ''): Change[] {
  const file = `${type}.schema.json`;
  const root = follow(schemas[file], file, schemas);
  const out: Change[] = [];
  const add = (parts: { key: string | number; kind?: string }[], from: Json, to: Json | undefined) =>
    out.push({ path: `${prefix}${parts.map((p) => p.key).join('.')}`, input: `${prefix.replace(/\.\d+\./, '.*.')}${starred(parts)}`, from, to });
  const walk = (value: Json, at: { schema: Schema; file: string }[], parts: { key: string | number; kind?: string }[]) => {
    if (Array.isArray(value) || isObject(value)) {
      const keys = Array.isArray(value) ? value.map((_, i) => i) : Object.keys(value);
      for (const key of keys) {
        const child = (value as Record<string | number, Json>)[key]!;
        const next = at.flatMap((s) => under(s, key, value, schemas));
        const kind = typeof key === 'number' && isObject(child) && typeof child.kind === 'string' ? { kind: child.kind } : {};
        const here = [...parts, { key, ...kind }];
        const required = at.some((s) => Array.isArray(s.schema.required) && (s.schema.required as string[]).includes(String(key)));
        if (Array.isArray(value) ? value.length > 1 && key === value.length - 1 : !required) add(here, child, undefined);
        walk(child, next, here);
      }
      return;
    }
    const to = another(value, leafSchemas(at, schemas), parts.map((p) => p.key).join('.'), refs);
    if (to !== undefined) add(parts, value, to);
  };
  if (root && isObject(stats)) walk(stats as Json, [root], []);
  return out;
}

/** One change per kind of input, the first of each. */
export function onePerInput(changes: readonly Change[]): Change[] {
  const seen = new Set<string>();
  return changes.filter((c) => {
    const key = `${c.input}${c.to === undefined ? ' out' : ''}`;
    return !seen.has(key) && seen.add(key);
  });
}

/** `value` with the change made, a copy. */
export function withChange<T>(value: T, path: string, to: Json | undefined): T {
  const next = structuredClone(value);
  const keys = path.split('.');
  let at = next as unknown as Record<string, unknown>;
  keys.slice(0, -1).forEach((key, i) => { at = (at[key] ??= /^\d+$/.test(keys[i + 1]!) ? [] : {}) as Record<string, unknown>; });
  const last = keys.at(-1)!;
  if (to !== undefined) at[last] = to;
  else if (Array.isArray(at)) at.splice(Number(last), 1);
  else delete at[last];
  return next;
}

/** An entry and the components it owns, `class-feature.3.levels.0` reaching the third class feature's stats. */
export interface Opened {
  entry: LibraryEntry;
  components: LibraryEntry[];
}
const PART = /^(class-feature|class-option|species-trait)\.(\d+)\.(.+)$/;
export function changed(opened: Opened, path: string, to: Json | undefined): Opened {
  const part = PART.exec(path);
  if (!part) return path === 'name' ? { ...opened, entry: { ...opened.entry, name: String(to) } } : { ...opened, entry: { ...opened.entry, stats: withChange(opened.entry.stats, path, to) } };
  const of = opened.components.filter((c) => c.type === part[1])[Number(part[2])]!;
  const next = part[3] === 'name' ? { ...of, name: String(to) } : { ...of, stats: withChange(of.stats, part[3]!, to) };
  return { ...opened, components: opened.components.map((c) => (c === of ? next : c)) };
}
export function changesOf(opened: Opened, schemas: Schemas, refs: (type: string) => string[]): Change[] {
  const counts = new Map<string, number>();
  return [
    ...changesTo(opened.entry.stats, opened.entry.type, schemas, refs),
    ...opened.components.flatMap((c) => {
      const i = counts.get(c.type) ?? 0;
      counts.set(c.type, i + 1);
      return changesTo(c.stats, c.type, schemas, refs, `${c.type}.${i}.`);
    }),
  ];
}
