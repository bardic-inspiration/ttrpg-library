// What differs between two versions of an entry, by name, for a type whose form has no preview lines to mark: Compare
// (docs/site/create.md#fork-and-compare) and a submission's Changes since (docs/site/user-library.md#reading-a-submission).
import { label as wordingLabel } from '#lib/wording/grammar.ts';
import { lostPaths } from '#site/lib/create/problems.ts';
import type { Entry } from '#site/lib/data/library.ts';
import type { Slot } from '#site/lib/user-library/types.ts';

const differs = (a: unknown, b: unknown): boolean => lostPaths(a, b).length > 0 || lostPaths(b, a).length > 0;

/** `value` with the refs to `parentId`'s own components under a neutral id: they follow the entry's id, so a moved id alone changes nothing. */
const neutral = (value: unknown, parentId: string): unknown => (value === undefined ? undefined : JSON.parse(JSON.stringify(value).replaceAll(`/${parentId}-`, '/~-')));

/** The fields of an entry that differ between two versions, by name. */
export function changedFields(before: Entry, after: Entry): string[] {
  const fields = (e: Entry): Record<string, unknown> => ({ name: e.name, summary: e.summary, description: e.description, ...(neutral(e.stats ?? {}, e.id) as Record<string, unknown>) });
  const [a, b] = [fields(before), fields(after)];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => differs(a[key], b[key])).map(wordingLabel);
}

/** The components added, removed, or changed between two versions, by name. */
export function changedParts(before: Slot, after: Slot): string[] {
  const byName = ({ entry, components }: Slot) => {
    const found = new Map<string, unknown[]>();
    for (const part of components) found.set(part.name, [...(found.get(part.name) ?? []), neutral(part.stats, entry.id)]);
    return found;
  };
  const [a, b] = [byName(before), byName(after)];
  return [...new Set([...a.keys(), ...b.keys()])].filter((name) => differs(a.get(name), b.get(name)));
}

/** Every changed field, then every changed component, by name. */
export const changesBetween = (before: Slot, after: Slot): string[] => [...changedFields(before.entry, after.entry), ...changedParts(before, after)];
