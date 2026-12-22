// The rules lookups a stat block reads (docs/site/templates.md#templates): the names, qualifiers, and
// category nouns of the rules data's primitives and groups, by `<type>/<id>`. Pure, so the build
// reads them from the rules data and the create page from `data/<ruleset>/rules.json`, which carries
// the same entries (docs/site.md#index-build). It imports nothing from Node or the library loader.

import type { RulesData } from '#lib/rules.ts';

/** One primitive or group the lookups name. A group's `noun` is its category's. */
export interface LookupEntry {
  key: string;
  name: string;
  qualifier?: string;
  noun?: string;
  /** The top group it sits in, for an equipment primitive or group: `tools`. */
  root?: string;
  group: boolean;
  /** Its anchor on its rules page, as a path under the site base, when the build knows it. */
  path?: string;
}

type Found = Omit<LookupEntry, 'key'>;

/** What a stat block asks of the rules data. */
export interface Lookups {
  /** An equipment key's names, for wording an item's base item (docs/rulesets/dnd-5e-2024.md#items). */
  base: (key: string) => Found | undefined;
  /** An equipment group by id, for an equipment card's subtitle. */
  equipmentGroup: (id: string) => { name: string } | undefined;
}

/** The lookup entries of rules data: every primitive, then every group with its root's noun, each with the root it sits in and its path in `paths`. */
export function lookupEntries(rules: RulesData[], paths?: ReadonlyMap<string, string>): LookupEntry[] {
  const out = new Map<string, LookupEntry>();
  const at = (key: string) => {
    const path = paths?.get(key);
    return path === undefined ? {} : { path };
  };
  for (const data of rules) {
    const rootOf = (type: string, id: string) => {
      const tree = data.groups.get(type);
      let root = tree?.byId.get(id);
      while (root?.parent !== undefined && tree!.byId.has(root.parent)) root = tree!.byId.get(root.parent);
      return root;
    };
    for (const p of data.primitives) {
      const root = typeof p.stats.group === 'string' ? rootOf(p.type, p.stats.group) : undefined;
      out.set(`${p.type}/${p.id}`, { key: `${p.type}/${p.id}`, name: p.name, group: false, ...(root && { root: root.id }), ...at(`${p.type}/${p.id}`) });
    }
    for (const tree of data.groups.values()) {
      for (const g of tree.groups) {
        const root = rootOf(tree.type, g.id) ?? g;
        const key = `${tree.type}/${g.id}`;
        out.set(key, {
          key,
          name: g.name,
          group: true,
          ...(g.qualifier ? { qualifier: g.qualifier } : {}),
          ...(root.noun ? { noun: root.noun } : {}),
          root: root.id,
          ...at(key),
        });
      }
    }
  }
  return [...out.values()];
}

/** The lookups over a list of entries. */
export function lookupsFrom(entries: Iterable<LookupEntry>): Lookups {
  const byKey = new Map<string, Found>();
  for (const { key, ...found } of entries) byKey.set(key, found);
  return {
    base: (key) => byKey.get(key),
    equipmentGroup: (id) => {
      const found = byKey.get(`equipment/${id}`);
      return found?.group ? { name: found.name } : undefined;
    },
  };
}
