// The create page's problems (docs/site/create.md#problems): the validator's own checks on the draft's entry, and the
// round-trip loss, which keeps the count from reading clean while the form drops data from an entry it opened.
import { checkEntry, type CheckContext, type Issue } from '#lib/check/index.ts';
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

/** What `toEntry(toDraft(original))` drops from `original`, as problems. */
export function roundTripLoss(original: Entry, form: Pick<FormModule, 'toDraft' | 'toEntry'>): Issue[] {
  const meta: DraftMeta = { ruleset: original.ruleset, type: original.type, id: original.id, author: original.author, meta: original.meta };
  const rebuilt = form.toEntry(form.toDraft(original), meta);
  const content = (entry: Entry) => Object.fromEntries(Object.entries(entry).filter(([key]) => !IDENTITY.has(key)));
  return lostPaths(content(original), content(rebuilt)).map((path) => ({
    level: 'error',
    message: `${path}: lost on save`,
  }));
}

/** The validator's issues for `entry`, then the round-trip loss of the entry the draft was opened from, if any. */
export function draftProblems(entry: Entry, context: CheckContext, loss: Issue[] = []): Issue[] {
  return [...checkEntry(entry, context), ...loss];
}
