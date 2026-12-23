// A problem as the create page words it (docs/site/create.md#problems). The validator names a JSON path and a schema rule, which is what a
// pull request's author needs; someone filling in a form reads the field's name and what it still wants. The message itself stays the
// key a problem's link is found by.

import type { Issue } from '#lib/check/index.ts';

/** A missing key is reported against what holds it: `stats: missing required key "feat"`. As a problem of the key itself, it has a name and a control. */
export const locate = (message: string): string =>
  message.replace(/(^|: )(stats[^:]*): missing required key "([^"]+)"$/, '$1$2.$3: missing');

const PATH = /^(stats(?:[.[][^:]*)?|name|summary|description|author|id): (.*)$/s;

/** A schema rule's words, as the form says them. */
const RULES: readonly [RegExp, string][] = [
  [/^must NOT have fewer than 1 characters$/, 'still empty'],
  [/^must NOT have fewer than (\d+) characters$/, 'needs at least $1 characters'],
  [/^must NOT have more than (\d+) characters$/, 'takes at most $1 characters'],
  [/^must NOT have fewer than 1 items$/, 'needs at least one'],
  [/^must NOT have fewer than (\d+) items$/, 'needs at least $1'],
  [/^must NOT have more than (\d+) items$/, 'takes at most $1'],
  [/^must NOT have duplicate items.*$/, 'names the same thing twice'],
  [/^must be >= (\S+)$/, 'must be $1 or more'],
  [/^must be <= (\S+)$/, 'must be $1 or less'],
  [/^must be > (\S+)$/, 'must be more than $1'],
  // A ref's pattern: `<type>/<id>`.
  [/^must match pattern ".*\/.*"$/, 'needs a choice from the library'],
  [/^must NOT have fewer than 1 properties$/, 'still empty'],
  [/^missing$/, 'still empty'],
  [/^must match exactly one schema in oneOf$/, 'needs exactly one of its forms filled in'],
  // Written for an entry's file, with the JSON to add.
  [/^(an? \w+) needs a baseItem: .*$/, '$1 needs the equipment it is made from'],
];

/** The path's last words that only say how the value is stored. */
const STORED_AS = new Set(['ref', 'text', 'items', 'abilities']);

/** `stats.castingTime.trigger` as "Casting time trigger", `stats.effects[0].name` as "Effects 1 name". */
export function pathWords(path: string): string {
  const parts = path.replace(/^stats\.?/, '').replace(/\[(\d+)\]/g, (_, n: string) => `.${Number(n) + 1}`).split('.').filter(Boolean);
  while (parts.length > 1 && STORED_AS.has(parts[parts.length - 1]!)) parts.pop();
  const words = parts.join(' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : 'Entry';
}

/** `message` with each `<type>/<id>` that `names` knows reading as its name: "Feature 1 is at level 2, not one of Paladin's subclass levels". */
export const nameRefs = (message: string, names: ReadonlyMap<string, string>): string => message.replace(/(?<![:/\w-])[a-z-]+\/[a-z0-9-]+/g, (ref) => names.get(ref) ?? ref);

/** How many problems the hero links to; the count beside them opens the rest. */
const FIRST_PROBLEMS = 5;

/** The first problems by the field each names ("Casting time"), one for each field, for the hero's links. */
export function firstProblems(problems: readonly Issue[]): { label: string; issue: Issue }[] {
  const fields = new Map<string, Issue>();
  for (const issue of problems) {
    const [label, rest] = problemText(issue.message).split(': ', 2);
    if (label && rest !== undefined && !fields.has(label)) fields.set(label, issue);
  }
  return [...fields].slice(0, FIRST_PROBLEMS).map(([label, issue]) => ({ label, issue }));
}

/** `message` as the page shows it; one that names no path, or a component by its name, keeps that lead. */
export function problemText(reported: string): string {
  const message = locate(reported);
  const own = PATH.exec(message);
  if (!own) {
    const part = /^([^:]+): (stats[.[].*|name: .*|author: .*)$/s.exec(message);
    return part && PATH.test(part[2]!) ? `${part[1]}, ${problemText(part[2]!).replace(/^./, (c) => c.toLowerCase())}` : message;
  }
  const [, path, rule] = own;
  const said = RULES.find(([pattern]) => pattern.test(rule!));
  return `${pathWords(path!)}: ${said ? rule!.replace(said[0], said[1]) : rule}`;
}
