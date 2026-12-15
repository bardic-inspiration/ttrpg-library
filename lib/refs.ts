// References between entries (docs/content-model.md#references, docs/rulesets/dnd-5e-2024.md#consistency-checks "Every ref resolves"):
// `{ "ref": "<type>/<id>" }` objects at `RefOrText` fields, and `{ref:<type>/<id>}`
// tokens in text. Pure functions with no Node imports, so the validator, the
// index builder, and the site all link entries the same way.

/** A ref found in an entry: a `{ "ref": … }` object, or a `{ref:…}` token in a string. */
export interface FoundRef {
  /** Where in the entry, such as `stats.spells[0].spell`. */
  path: string;
  /** The ref value, `<type>/<id>`. */
  ref: string;
  /** The zone of a map it names: a ref object's `zone`, or a token's `#<zone-id>`. */
  zone?: string;
}

/** The fields of an entry that linking needs. */
export interface RefEntry {
  file: string;
  ruleset: string;
  type: string;
  id: string;
  /** Omitted for an entry that failed its `stats` schema: it can be a target but contributes no refs. */
  stats?: unknown;
  /** Searched for `{ref:…}` tokens, before `stats`. */
  description?: string;
  /** Optional variant-rule dependencies from the entry envelope. */
  requires?: { ref: string; note?: string }[];
  /** Where `stats` sits in the file, for link paths. Default `stats`; a group's text is `text`. */
  statsPath?: string;
}

/** One link from one entry to another, as both ends see it. */
export interface Link {
  /** Where the ref sits in the referring entry, such as `stats.spells[0].spell`. */
  path: string;
  /** The other end, `<type>/<id>`: the target of a forward link, the referrer of a back-link. */
  key: string;
  /** The zone of the map the ref names, on both ends' lists: the target's zone. */
  zone?: string;
}

export interface Links {
  refs: Link[];
  refBy: Link[];
}

export interface RefIssue {
  file: string;
  message: string;
}

export const entryKey = (entry: { type: string; id: string }): string => `${entry.type}/${entry.id}`;

/** The keys a `Ref` object may have (docs/content-model.md#references): `ref`, and an optional `note`. */
// `count` is a creature gear ref's (docs/rulesets/dnd-5e-2024.md#creatures) or a roster line's, `zone` a map zone ref's
// (docs/rulesets/dnd-5e-2024.md#maps), and `show` a ref's in an arrangement's part (docs/content-model.md#arrangements);
// the schemas allow each only where it belongs.
const REF_KEYS = new Set(['ref', 'note', 'count', 'zone', 'show']);

export const isRef = (value: unknown): value is { ref: string; note?: string; zone?: string } =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).every((key) => REF_KEYS.has(key)) &&
  typeof (value as { ref?: unknown }).ref === 'string';

/**
 * A link written in text (docs/content-model.md#references): `{ref:<type>/<id>}`, or
 * `{ref:<type>/<id> <text>}` with display text after a space (a `|` would split a table cell). It renders as the target's current name, or the
 * display text, linked to its page. The validator allows it only in markdown-subset fields.
 */
export const REF_TOKEN = /\{ref:([^{}]*)\}/g;

/**
 * What a `{ref:…}` token must hold: a type and an id, optionally `#` and a map's zone id, then
 * optionally a space and display text.
 */
const REF_KEY = /^[a-z][a-z0-9-]*\/[a-z0-9]+(?:-[a-z0-9]+)*(?:#[a-z0-9]+(?:-[a-z0-9]+)*)?$/;

/**
 * The key of one zone of a map, `map/<id>#<zone-id>` (docs/content-model.md#references): a token
 * names a zone by it, and the site keys a zone's name and anchor by it.
 */
export const zoneKey = (key: string, zone: string): string => `${key}#${zone}`;

/** A ref key split at its zone: `map/<id>#<zone-id>` into the map's key and the zone. */
export function splitZone(key: string): { key: string; zone?: string } {
  const hash = key.indexOf('#');
  return hash === -1 ? { key } : { key: key.slice(0, hash), zone: key.slice(hash + 1) };
}

/** The key a ref object reads by: its `ref`, or its zone's key when it names one. */
export const refObjectKey = (value: { ref: string; zone?: string }): string => (value.zone === undefined ? value.ref : zoneKey(value.ref, value.zone));

/** An entry's zones, when its stats have them: a map's (docs/rulesets/dnd-5e-2024.md#maps). */
export function entryZones(stats: unknown): { id: string; name: string }[] | undefined {
  const zones = typeof stats === 'object' && stats !== null ? (stats as { zones?: unknown }).zones : undefined;
  if (!Array.isArray(zones)) return undefined;
  return zones.filter((z): z is { id: string; name: string } => typeof z?.id === 'string' && typeof z?.name === 'string');
}

/** A well-formed `{ref:…}` token: its key, `<type>/<id>` or a zone's `<type>/<id>#<zone-id>`, and its display text, if any. */
export interface RefToken {
  key: string;
  text?: string;
}

/**
 * A token's inside split into its key and optional display text; undefined when malformed. The
 * one parser of `{ref:…}` tokens: the validator, the index, the site's renderer, and the
 * translators all read a token through it.
 */
export function parseRefToken(inside: string): RefToken | undefined {
  const space = inside.indexOf(' ');
  const key = space === -1 ? inside : inside.slice(0, space);
  const text = space === -1 ? undefined : inside.slice(space + 1);
  if (!REF_KEY.test(key) || (text !== undefined && text.trim() !== text) || text === '') return undefined;
  return text === undefined ? { key } : { key, text };
}

const REF_TOKEN_START = new RegExp(`^${REF_TOKEN.source}`);

/** The well-formed `{ref:…}` token `text` starts with, with its raw text; undefined when it starts with none. */
export function leadingRefToken(text: string): (RefToken & { raw: string }) | undefined {
  const match = REF_TOKEN_START.exec(text);
  const token = match ? parseRefToken(match[1] ?? '') : undefined;
  return match && token ? { raw: match[0], ...token } : undefined;
}

/** `text` with each well-formed `{ref:…}` token replaced by `replace`'s result, and a malformed one left as written. */
export const replaceRefTokens = (text: string, replace: (token: RefToken) => string): string =>
  text.replace(REF_TOKEN, (raw, inside: string) => {
    const token = parseRefToken(inside);
    return token ? replace(token) : raw;
  });

/** A `{ref:…}` token whose inside isn't `<type>/<id>`. */
export interface MalformedRef {
  path: string;
  raw: string;
}

/** The `{ref:…}` tokens in one string, in order. */
export function textRefs(text: string, path: string): { refs: FoundRef[]; malformed: MalformedRef[] } {
  const refs: FoundRef[] = [];
  const malformed: MalformedRef[] = [];
  for (const match of text.matchAll(REF_TOKEN)) {
    const parsed = parseRefToken(match[1] ?? '');
    if (parsed) {
      const { key, zone } = splitZone(parsed.key);
      refs.push(zone === undefined ? { path, ref: key } : { path, ref: key, zone });
    }
    else malformed.push({ path, raw: match[0] });
  }
  return { refs, malformed };
}

/**
 * Every ref in schema-valid `stats`, in document order: `{ ref }` objects
 * and `{ref:…}` tokens in its strings. The schemas allow the `Ref` shape only
 * at `RefOrText` fields, so any object that is `{ ref: string }`, with an
 * optional `note`, is a reference.
 */
export function collectRefs(stats: unknown, path = 'stats', malformed: MalformedRef[] = []): FoundRef[] {
  if (isRef(stats)) return [typeof stats.zone === 'string' ? { path, ref: stats.ref, zone: stats.zone } : { path, ref: stats.ref }];
  if (typeof stats === 'string') {
    const found = textRefs(stats, path);
    malformed.push(...found.malformed);
    return found.refs;
  }
  if (Array.isArray(stats)) return stats.flatMap((item, i) => collectRefs(item, `${path}[${i}]`, malformed));
  if (typeof stats === 'object' && stats !== null) {
    return Object.entries(stats).flatMap(([key, value]) => collectRefs(value, `${path}.${key}`, malformed));
  }
  return [];
}

/**
 * The `{ ref }` objects in schema-valid `stats`, in document order, without
 * `{ref:…}` tokens: the refs a field holds, as opposed to mentions in text. A
 * page type lists its components this way (docs/content-model.md#components).
 */
export function objectRefs(stats: unknown, path = 'stats'): FoundRef[] {
  if (isRef(stats)) return [{ path, ref: stats.ref }];
  if (Array.isArray(stats)) return stats.flatMap((item, i) => objectRefs(item, `${path}[${i}]`));
  if (typeof stats === 'object' && stats !== null) {
    return Object.entries(stats).flatMap(([key, value]) => objectRefs(value, `${path}.${key}`));
  }
  return [];
}

/**
 * Resolves every ref against the library and computes back-references. A ref
 * fails when no entry of its type has its id (IDs are unique per type,
 * docs/content-model.md#ids-and-names), or when the target is in another ruleset (not allowed). Ruleset
 * primitives and groups are targets like entries (docs/rulesets.md#rules-data). A ref that names a
 * zone fails, too, when its target has no such zone: a map's `zones` are its only ones. Links are
 * keyed by `<type>/<id>`, with the zone beside the key; only resolved refs become links.
 */
export function linkEntries(entries: RefEntry[]): { links: Map<string, Links>; issues: RefIssue[] } {
  const byKey = new Map<string, RefEntry>();
  const byId = new Map<string, RefEntry>();
  for (const entry of entries) {
    if (!byKey.has(entryKey(entry))) byKey.set(entryKey(entry), entry);
    if (!byId.has(entry.id)) byId.set(entry.id, entry);
  }
  const links = new Map<string, Links>();
  const linksOf = (key: string): Links => {
    let found = links.get(key);
    if (!found) links.set(key, (found = { refs: [], refBy: [] }));
    return found;
  };
  for (const entry of entries) linksOf(entryKey(entry));

  const issues: RefIssue[] = [];
  for (const entry of entries) {
    if (entry.stats === undefined) continue;
    const from = entryKey(entry);
    const malformed: MalformedRef[] = [];
    const found: FoundRef[] = [
      ...(entry.description === undefined ? [] : collectRefs(entry.description, 'description', malformed)),
      ...collectRefs(entry.stats, entry.statsPath ?? 'stats', malformed),
      ...(entry.requires ?? []).map((req, i) => ({ path: `requires[${i}]`, ref: req.ref })),
    ];
    for (const { path, raw } of malformed) {
      issues.push({ file: entry.file, message: `${path}: ref token ${raw} is malformed; write {ref:<type>/<id>} or {ref:<type>/<id> <text>}, such as {ref:spell/fireball}, and add #<zone-id> to name a map's zone` });
    }
    for (const { path, ref, zone } of found) {
      const slash = ref.indexOf('/');
      const [type, id] = [ref.slice(0, slash), ref.slice(slash + 1)];
      const target = byKey.get(ref);
      const other = byId.get(id);
      let problem: string | undefined;
      if (path.startsWith('requires[') && type !== 'variant-rule') problem = `requires can only reference a variant-rule entry, not ${type}`;
      else if (!target && other) problem = `no ${type} has id "${id}"; "${id}" is a ${other.type}`;
      else if (!target) problem = `no ${type} has id "${id}"`;
      else if (target.ruleset !== entry.ruleset) problem = `"${id}" is in ${target.ruleset}; refs can't cross rulesets`;
      // A target that failed its own schema has no stats to read zones from; its schema error stands.
      else if (zone !== undefined && target.stats !== undefined) {
        const zones = entryZones(target.stats)?.map((z) => z.id);
        if (!zones) problem = `${ref} has no zones; only a map's zones can be named`;
        else if (!zones.includes(zone)) problem = `${ref} has no zone "${zone}"; name one of its zones (${zones.join(', ')})`;
      }
      if (problem || !target) {
        issues.push({ file: entry.file, message: `${path}: ref "${zone === undefined ? ref : zoneKey(ref, zone)}" does not resolve: ${problem}` });
        continue;
      }
      const at = zone === undefined ? {} : { zone };
      linksOf(from).refs.push({ path, key: ref, ...at });
      linksOf(ref).refBy.push({ path, key: from, ...at });
    }
    if (entry.requires?.length) {
      const pathBack = (current: string, target: string, seen: Set<string>): string[] | undefined => {
        if (current === target) return [current];
        if (seen.has(current)) return undefined;
        seen.add(current);
        const node = byKey.get(current);
        if (!node || node.ruleset !== entry.ruleset) return undefined;
        for (const req of node.requires ?? []) {
          const rest = pathBack(req.ref, target, seen);
          if (rest) return [current, ...rest];
        }
        return undefined;
      };
      entry.requires.forEach((req, i) => {
        if (req.ref === from) {
          issues.push({ file: entry.file, message: `requires[${i}]: "${from}" cannot require itself` });
          return;
        }
        const chain = pathBack(req.ref, from, new Set());
        if (chain) {
          issues.push({ file: entry.file, message: `requires[${i}]: circular requires dependency: ${[from, ...chain].join(' › ')}` });
        }
      });
    }
  }
  return { links, issues };
}
