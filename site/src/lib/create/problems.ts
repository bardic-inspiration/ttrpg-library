// The create page's problems (docs/site/create.md#problems): the validator's own checks on the draft's entry
// (and its components, when the type owns any), the component listing rules, and the round-trip loss, which keeps
// the count from reading clean while the form drops data from an entry it opened.
import { isReported, runChecks, type CheckContext, type CheckOptions, type Issue } from '#lib/check/index.ts';
import { checkComponents, type ComponentListing } from '#lib/check/components.ts';
import { objectRefs } from '#lib/refs.ts';
import type { Issue as LinkIssue, LinkTarget, NameLookup } from '#rulesets/module.ts';
import { stringsIn } from '#lib/check/text.ts';
import { namesRemovedPart, partLabels } from '#site/lib/create/components.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { DraftMeta, FormModule } from '#site/rulesets/dnd-5e-2024/forms/types.ts';

/** The envelope fields that are the draft's own, not the original's content. */
const IDENTITY = new Set(['ruleset', 'type', 'id', 'author', 'meta']);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The paths, `a.b[0]`, of values `original` has that `rebuilt` lacks or changes. */
export function lostPaths(original: unknown, rebuilt: unknown, path = ''): string[] {
  if (Array.isArray(original)) {
    if (!Array.isArray(rebuilt) || rebuilt.length !== original.length) return [path || '(entry)'];
    return original.flatMap((item, i) => lostPaths(item, rebuilt[i], `${path}[${i}]`));
  }
  if (isObject(original)) {
    if (!isObject(rebuilt)) return [path || '(entry)'];
    return Object.entries(original).flatMap(([key, value]) => lostPaths(value, rebuilt[key], path ? `${path}.${key}` : key));
  }
  return Object.is(original, rebuilt) ? [] : [path || '(entry)'];
}

const contentOf = (entry: Entry) => Object.fromEntries(Object.entries(entry).filter(([key]) => !IDENTITY.has(key)));

/** What `toEntry(toDraft(original))` (and each component spec) drops from `original` and `originalComponents`, as problems. */
export function roundTripLoss(
  original: Entry,
  form: Pick<FormModule, 'toDraft' | 'toEntry' | 'components'>,
  originalComponents: readonly Entry[] = [],
): Issue[] {
  const meta: DraftMeta = { ruleset: original.ruleset, type: original.type, id: original.id, author: original.author, meta: original.meta };
  const rebuilt = form.toEntry(form.toDraft(original), meta);
  const issues: Issue[] = lostPaths(contentOf(original), contentOf(rebuilt)).map((path) => ({
    level: 'error',
    message: `${path}: lost on save`,
  }));
  if (form.components && originalComponents.length > 0) {
    for (const spec of form.components) {
      const origOfType = originalComponents.filter((c) => c.type === spec.type);
      if (origOfType.length === 0) continue;
      const rebuiltOfType = spec.toEntries(spec.toDraft(origOfType), meta);
      for (let i = 0; i < origOfType.length; i++) {
        const orig = origOfType[i]!;
        const label = orig.name || orig.id;
        const back = rebuiltOfType[i];
        const paths = back ? lostPaths(contentOf(orig), contentOf(back)) : ['(entry)'];
        for (const path of paths) issues.push({ level: 'error', message: `${label}: ${path}: lost on save` });
      }
    }
  }
  return issues;
}

/** The ruleset's link checks on one entry; none for stats the schema refuses that they can't read, whose problems it names. */
function checkedLinks(entry: Entry, context: CheckContext, target: LinkTarget, named: NameLookup = () => undefined): LinkIssue[] {
  try {
    return context.module.checkLinks?.(entry.type, entry.stats, target, named, `${entry.type}/${entry.id}`) ?? [];
  } catch {
    return [];
  }
}

/**
 * `message` with its `stats` path's indices counted as the draft's lists are, past the blank items a save leaves out, so a
 * problem opens and names the item it is about.
 */
export function draftPath(message: string, draftStats: unknown, entryStats: unknown, kept: (item: unknown) => boolean): string {
  const path = /^stats[^:\s]*/.exec(message)?.[0];
  if (path === undefined) return message;
  let draft = draftStats;
  let entry = entryStats;
  const mapped = path.replace(/\.([^.[]+)|\[(\d+)\]/g, (step, key: string | undefined, index: string | undefined) => {
    if (key !== undefined) {
      draft = (draft as Record<string, unknown> | undefined)?.[key];
      entry = (entry as Record<string, unknown> | undefined)?.[key];
      return step;
    }
    let at = Number(index);
    if (Array.isArray(draft) && Array.isArray(entry) && draft.length > entry.length) {
      at = draft.flatMap((item, i) => (kept(item) ? [i] : []))[at] ?? at;
    }
    draft = (draft as unknown[] | undefined)?.[at];
    entry = (entry as unknown[] | undefined)?.[Number(index)];
    return `[${at}]`;
  });
  return mapped + message.slice(path.length);
}

/** The refs outside its own set that `entry`'s and its `components`' link checks read, such as a subclass's class. */
export function linkedKeys(entry: Entry, context: CheckContext, components: readonly Entry[] = []): string[] {
  const own = new Map([entry, ...components].map((e) => [`${e.type}/${e.id}`, e]));
  const partTypes = new Set((context.module.definition.components ?? []).map((c) => c.type));
  const wanted = new Set<string>();
  const target = (key: string) => {
    const found = own.get(key);
    // An empty ref, or one to a part this set lacks, is the schema's or the listing's problem.
    if (!found && /^[a-z-]+\/[a-z0-9-]+$/.test(key) && !partTypes.has(key.split('/')[0]!)) wanted.add(key);
    return found && { type: found.type, stats: found.stats };
  };
  for (const e of [entry, ...components]) checkedLinks(e, context, target);
  return [...wanted];
}

/**
 * The ruleset's checks that read a ref's target (docs/rulesets/dnd-5e-2024.md#consistency-checks), run on `entry` and its
 * `components` against `linked` (the library entries the form reads, with their components) and the draft's own set.
 */
function linkProblems(
  entry: Entry,
  context: CheckContext,
  components: readonly Entry[],
  linked: readonly Entry[],
  reported: readonly ReadonlySet<string>[],
  named?: NameLookup,
): Issue[] {
  const targets = new Map<string, Entry>();
  for (const e of [...linked, ...components, entry]) targets.set(`${e.type}/${e.id}`, e);
  const target = (key: string) => {
    const found = targets.get(key);
    return found && found.stats !== undefined ? { type: found.type, stats: found.stats } : undefined;
  };
  const labels = partLabels(components);
  return [entry, ...components].flatMap((e, i) =>
    checkedLinks(e, context, target, named)
      .map((issue) => ({ level: issue.level, message: `${issue.path}: ${issue.message}` }))
      .filter((issue) => !isReported(issue.message, reported[i]!))
      .map((issue) => (i === 0 ? issue : { ...issue, message: `${labels[i - 1]}: ${issue.message}` })),
  );
}

/** A link in `entry`'s text to a part that was added in the form and then removed, which names nothing. */
const removedPartLinks = (entry: Entry): Issue[] =>
  [...(typeof entry.description === 'string' ? [{ path: 'description', text: entry.description }] : []), ...stringsIn(entry.stats, 'stats')]
    .filter(({ text }) => namesRemovedPart(text))
    .map(({ path }) => ({ level: 'error', message: `${path}: links removed part` }));

/** The lookup, by name, of a ruleset's entries among the library's `records`, as the validator finds one. */
export function nameLookup(records: readonly { ruleset: string; type: string; id: string; name: string }[], ruleset: string): NameLookup {
  const byName = new Map(records.filter((r) => r.ruleset === ruleset).map((r) => [`${r.type}/${r.name}`, `${r.type}/${r.id}`]));
  return (type, name) => byName.get(`${type}/${name}`);
}

export interface DraftCheckOptions extends CheckOptions {
  /** The library's `<type>/<id>` by name, for the checks that read one. */
  named?: NameLookup;
}

/**
 * The validator's issues for `entry` and its `components` (if any), the link checks when `linked` entries are given,
 * then the round-trip loss of the entry the draft was opened from.
 */
export function draftProblems(
  entry: Entry,
  context: CheckContext,
  loss: Issue[] = [],
  components: readonly Entry[] = [],
  linked?: readonly Entry[],
  { named, ...options }: DraftCheckOptions = {},
): Issue[] {
  const own = runChecks(entry, context, options);
  const parts = components.map((c) => runChecks(c, context, options));
  const issues: Issue[] = [...own.issues, ...removedPartLinks(entry)];
  if (linked !== undefined) issues.push(...linkProblems(entry, context, components, linked, [own, ...parts].map((c) => c.reported), named));
  if (components.length > 0) {
    const defs = context.module.definition.components ?? [];
    const parentSource = typeof entry.source === 'string' ? entry.source : undefined;
    const parentRef = {
      file: `${entry.type}/${entry.id}`,
      type: entry.type,
      id: entry.id,
      ...(parentSource !== undefined && { source: parentSource }),
      author: entry.author,
    };
    const refCounts = new Map<string, number>();
    for (const ref of objectRefs(entry.stats)) refCounts.set(ref.ref, (refCounts.get(ref.ref) ?? 0) + 1);
    const listings: ComponentListing[] = [];
    // A component takes its parent's author, so what's wrong with that is the parent's problem, counted there once.
    const inherited = new Set(issues.map((issue) => issue.message).filter((message) => message.startsWith('author:')));

    const labels = partLabels(components);
    for (const [i, c] of components.entries()) {
      const label = labels[i]!;
      for (const issue of [...parts[i]!.issues, ...removedPartLinks(c)]) {
        if (c.author === entry.author && inherited.has(issue.message)) continue;
        issues.push({ ...issue, message: `${label}: ${issue.message}` });
      }
      const key = `${c.type}/${c.id}`;
      const count = refCounts.get(key) ?? 0;
      const cSource = typeof c.source === 'string' ? c.source : undefined;
      listings.push({
        file: label,
        type: c.type,
        id: c.id,
        name: c.name,
        parents: defs.find((d) => d.type === c.type)?.parents ?? [entry.type],
        listedBy: Array.from({ length: count }, () => parentRef),
        ...(cSource !== undefined && { source: cSource }),
        author: c.author,
      });
    }
    for (const issue of checkComponents(listings)) {
      issues.push({ level: issue.level, message: `${issue.file}: ${issue.message}` });
    }
  }
  issues.push(...loss);
  return issues;
}
