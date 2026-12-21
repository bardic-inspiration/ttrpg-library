// The create page's problems (docs/site/create.md#problems): the validator's own checks on the draft's entry
// (and its components, when the type owns any), the component listing rules, and the round-trip loss, which keeps
// the count from reading clean while the form drops data from an entry it opened.
import { checkEntry, type CheckContext, type Issue } from '#lib/check/index.ts';
import { checkComponents, type ComponentListing } from '#lib/check/components.ts';
import { objectRefs } from '#lib/refs.ts';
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

/**
 * The ruleset's checks that read a ref's target (docs/rulesets/dnd-5e-2024.md#consistency-checks), run on `entry` and its
 * `components` against `linked` (the library entries the form reads, with their components) and the draft's own set.
 */
function linkProblems(entry: Entry, context: CheckContext, components: readonly Entry[], linked: readonly Entry[]): Issue[] {
  const checkLinks = context.module.checkLinks;
  if (!checkLinks) return [];
  const targets = new Map<string, Entry>();
  for (const e of [...linked, ...components, entry]) targets.set(`${e.type}/${e.id}`, e);
  const target = (key: string) => {
    const found = targets.get(key);
    return found && found.stats !== undefined ? { type: found.type, stats: found.stats } : undefined;
  };
  const named = () => undefined;
  return [entry, ...components].flatMap((e) =>
    checkLinks(e.type, e.stats, target, named, `${e.type}/${e.id}`).map((issue) => ({
      level: issue.level,
      message: e === entry ? `${issue.path}: ${issue.message}` : `${e.name || e.id}: ${issue.path}: ${issue.message}`,
    })),
  );
}

/**
 * The validator's issues for `entry` and its `components` (if any), the link checks when the form reads `linked` entries,
 * then the round-trip loss of the entry the draft was opened from.
 */
export function draftProblems(
  entry: Entry,
  context: CheckContext,
  loss: Issue[] = [],
  components: readonly Entry[] = [],
  linked?: readonly Entry[],
): Issue[] {
  const issues: Issue[] = [...checkEntry(entry, context)];
  if (linked !== undefined) issues.push(...linkProblems(entry, context, components, linked));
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

    for (const c of components) {
      const label = c.name || c.id;
      for (const issue of checkEntry(c, context)) {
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
