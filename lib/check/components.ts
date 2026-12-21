// Component listing checks (docs/content-model.md#components): shared by the validator and the create page.
import type { Issue } from './index.ts';

export interface ComponentIssue extends Issue {
  file: string;
}

/** A component and the entries whose stats list it, by `{ ref }` object (docs/content-model.md#components). */
export interface ComponentListing {
  file: string;
  type: string;
  id: string;
  name: string;
  /** The types that may list it, from ruleset.json `components`. */
  parents: string[];
  listedBy: { file: string; type: string; id: string; source?: string; author: string }[];
  source?: string;
  author: string;
}

/**
 * Each component is listed by exactly one entry, of a type that may list it,
 * and its id starts with its parent's id and a hyphen. Within one parent, a
 * name repeats only where the later id adds a number (a level) to the earlier
 * one: "Improved Brutal Strike" at 13 and 17. Its `source` and `author` are its
 * parent's (docs/content-model.md#source-and-author). Errors.
 */
export function checkComponents(components: ComponentListing[]): ComponentIssue[] {
  const issues: ComponentIssue[] = [];
  const error = (file: string, message: string) => issues.push({ level: 'error', file, message });
  const byParent = new Map<string, ComponentListing[]>();
  for (const c of components) {
    // Only an entry of a parent type lists a component; a ref object from any other type is a link to
    // it, as a character's refs to its class's options are (docs/content-model.md#components).
    const listings = c.listedBy.filter((p) => c.parents.includes(p.type));
    const parents = [...new Map(listings.map((p) => [`${p.type}/${p.id}`, p])).values()];
    const key = `${c.type}/${c.id}`;
    if (parents.length === 0) {
      const others = [...new Set(c.listedBy.map((p) => `${p.type}/${p.id}`))];
      if (others.length > 0) error(c.file, `${key} is listed by ${others.join(' and ')}, but only a ${c.parents.join(' or ')} may list a ${c.type}`);
      else error(c.file, `${key} is listed by no parent; a ${c.parents.join(' or ')} lists it by ref in its stats`);
      continue;
    }
    if (parents.length > 1) {
      error(c.file, `${key} is listed by ${parents.map((p) => `${p.type}/${p.id}`).join(' and ')}; a component has exactly one parent`);
      continue;
    }
    const parent = parents[0]!;
    const parentKey = `${parent.type}/${parent.id}`;
    if (listings.length > 1) error(c.file, `${key} is listed more than once by ${parentKey}`);
    if (!c.id.startsWith(`${parent.id}-`)) error(c.file, `id "${c.id}" must start with its parent's id, "${parent.id}-"`);
    for (const field of ['source', 'author'] as const) {
      if (c[field] !== parent[field]) {
        const shown = (value: string | undefined) => (value === undefined ? 'none' : `"${value}"`);
        error(c.file, `${field}: ${shown(c[field])} must be its parent's, ${shown(parent[field])} (${parentKey})`);
      }
    }
    const siblings = byParent.get(parentKey) ?? [];
    byParent.set(parentKey, [...siblings, c]);
  }
  for (const siblings of byParent.values()) {
    const byName = new Map<string, ComponentListing[]>();
    for (const c of siblings) byName.set(`${c.type}/${c.name.toLowerCase()}`, [...(byName.get(`${c.type}/${c.name.toLowerCase()}`) ?? []), c]);
    for (const same of byName.values()) {
      // The shortest id is the first printing; each later one is it plus a level.
      const [first, ...later] = [...same].sort((a, b) => a.id.length - b.id.length || a.id.localeCompare(b.id));
      for (const c of later) {
        if (!new RegExp(`^${first!.id}-\\d+$`).test(c.id)) {
          error(c.file, `name "${c.name}" is already used by ${first!.file} in the same parent; a name printed again at a later level adds the level to its id ("${first!.id}-17")`);
        }
      }
    }
  }
  return issues;
}
