// Ruleset rules data (docs/rulesets.md#rules-data): primitives, groups, and rules pages, and where
// each primitive and group appears. Pure functions with no Node imports, so the
// validator and the site place rules the same way.

/** One SRD rule, from rulesets/<ruleset>/rules/<type>/<id>.json. */
export interface Primitive {
  type: string;
  id: string;
  name: string;
  stats: Record<string, unknown>;
}

/** One group of a rules type, from rulesets/<ruleset>/rules/<type>-groups.json. */
export interface RulesGroup {
  id: string;
  name: string;
  qualifier?: string;
  noun?: string;
  sortBy?: string[];
  parent?: string;
  union?: string[];
  note?: string;
  text?: string;
  /** The heading it takes on its rules page when that reads shorter than its name under its parent ("Melee" under "Simple Weapons"). */
  heading?: string;
}

/** A group with its type, as a link target. */
export type TypedGroup = RulesGroup & { type: string };

/** A section of SRD prose, with optional nested sections. */
export interface ProseSection {
  title: string;
  text?: string;
  sections?: ProseSection[];
  /** How the section reads: closed under its title, or its nested sections on a timeline of dots (`timeline`) or numbered steps (`steps`). */
  display?: ProseDisplay;
}

/** How a prose section reads, beside plain text under a heading. */
export type ProseDisplay = 'collapsible' | 'timeline' | 'steps';

export type PageBlock =
  | (Omit<ProseSection, 'title'> & { title?: string; kind: 'prose' })
  | { kind: 'primitives'; type: string; title?: string; text?: string; crossList?: string[]; view?: RulesView; rail?: 'alpha' }
  | { kind: 'group'; group: string; view?: RulesView };

/**
 * How a block's members read on a rules page: as sections, as one table per group, as one table
 * across groups, or (a group on a list-layout page) as a selectable list with a preview.
 */
export type RulesView = 'sections' | 'table' | 'combined' | 'list';

export interface RulesPage {
  id: string;
  title: string;
  layout?: 'sections' | 'list';
  /** On a list-layout page, each titled section closes under its title (open at first). */
  collapsible?: boolean;
  blocks: PageBlock[];
}

/** A rules type in ruleset.json's `rules` list. */
export interface RulesType {
  type: string;
  /** Whether custom entries of the type (extensions) may be authored. */
  extensions: boolean;
}

/** Something that sits in a group: a primitive, or an extension entry. */
export interface Member {
  type: string;
  id: string;
  name: string;
  stats: unknown;
}

export const ruleKey = (item: { type: string; id: string }): string => `${item.type}/${item.id}`;

/** The anchor of a primitive's or group's section on its page: `<type>-<id>`, so two types on a page can't collide. */
export const anchorId = (key: string): string => key.replace('/', '-');

/** A rules page's path under the site base. */
export const rulesPagePath = (ruleset: string, page: string): string => `${ruleset}/rules/${page}/`;

/** The path under the site base of a primitive or group: its page, at its anchor. */
export const rulePath = (ruleset: string, page: string, key: string): string => `${rulesPagePath(ruleset, page)}#${anchorId(key)}`;

/** The leaf group a member names, if any. */
export const memberGroup = (member: { stats: unknown }): string | undefined => {
  const group = (member.stats as { group?: unknown } | null)?.group;
  return typeof group === 'string' ? group : undefined;
};

/** One rules type's groups, with lookups. */
export class GroupTree {
  readonly byId: Map<string, RulesGroup>;

  constructor(
    readonly type: string,
    readonly groups: RulesGroup[],
  ) {
    this.byId = new Map(groups.map((g) => [g.id, g]));
  }

  /** The groups nested directly in `id` (or the categories, for undefined), in file order, unions last. */
  children(id: string | undefined): RulesGroup[] {
    const kids = this.groups.filter((g) => g.parent === id);
    return [...kids.filter((g) => !g.union), ...kids.filter((g) => g.union)];
  }

  /**
   * The groups a rules page shows as sections under `id`, in file order: its children without the
   * unions, which exist for filters and for naming a group of groups, not as sections of their own.
   */
  sections(id: string | undefined): RulesGroup[] {
    return this.groups.filter((g) => g.parent === id && !g.union);
  }

  /** `id` and every group nested in it, at any depth. */
  descendants(id: string): Set<string> {
    const out = new Set<string>([id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const g of this.groups) {
        if (g.parent !== undefined && out.has(g.parent) && !out.has(g.id)) {
          out.add(g.id);
          grew = true;
        }
      }
    }
    return out;
  }

  /** A group members may name: one with no child groups and no union. */
  isLeaf(id: string): boolean {
    const group = this.byId.get(id);
    return group !== undefined && !group.union && !this.groups.some((g) => g.parent === id);
  }

  /** Whether `member` belongs to `id`: its leaf group is `id` or nested in it, or in a group `id` joins. */
  contains(id: string, member: { stats: unknown }): boolean {
    const leaf = memberGroup(member);
    if (leaf === undefined) return false;
    const group = this.byId.get(id);
    if (group?.union) return group.union.some((part) => this.contains(part, member));
    return this.descendants(id).has(leaf);
  }

  /** The members directly in a leaf group, by name. */
  membersOf<T extends Member>(id: string, members: T[]): T[] {
    return members.filter((m) => memberGroup(m) === id).sort(byName);
  }

  /** Every member of a group, at any depth or through a union, by name. */
  allMembers<T extends Member>(id: string, members: T[]): T[] {
    return members.filter((m) => this.contains(id, m)).sort(byName);
  }
}

/** A group's heading on its rules page. */
export const groupHeading = (group: Pick<RulesGroup, 'name' | 'heading'>): string => group.heading ?? group.name;

export const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

/** A ruleset's rules data, as loaded. */
export interface RulesData {
  ruleset: string;
  types: RulesType[];
  primitives: Primitive[];
  /** Groups by rules type; a type with no groups file has none. */
  groups: Map<string, GroupTree>;
  pages: RulesPage[];
}

export interface Placement {
  /** Page id by primitive or group key. */
  pages: Map<string, string>;
  /** Keys placed on more than one page, with every page that places them. */
  twice: { key: string; pages: string[] }[];
  /** Keys no page places. */
  unplaced: string[];
}

/** The keys a group block places: the group, every group nested in it, and every primitive in them. */
function groupBlockKeys(tree: GroupTree, id: string, primitives: Primitive[]): string[] {
  const groups = tree.descendants(id);
  return [
    ...[...groups].map((g) => ruleKey({ type: tree.type, id: g })),
    ...primitives.filter((p) => p.type === tree.type && groups.has(memberGroup(p) ?? '')).map(ruleKey),
  ];
}

/** The keys one block places. */
export function blockKeys(data: RulesData, block: PageBlock): string[] {
  if (block.kind === 'primitives') return data.primitives.filter((p) => p.type === block.type).map(ruleKey);
  if (block.kind === 'group') {
    const slash = block.group.indexOf('/');
    const tree = data.groups.get(block.group.slice(0, slash));
    const id = block.group.slice(slash + 1);
    return tree?.byId.has(id) ? groupBlockKeys(tree, id, data.primitives) : [];
  }
  return [];
}

/** Which page shows each primitive and group, with any placed twice or never. */
export function placeRules(data: RulesData): Placement {
  const seen = new Map<string, string[]>();
  for (const page of data.pages) {
    for (const block of page.blocks) {
      for (const key of blockKeys(data, block)) {
        const list = seen.get(key) ?? [];
        list.push(page.id);
        seen.set(key, list);
      }
    }
  }
  const all = [
    ...data.primitives.map(ruleKey),
    ...[...data.groups.values()].flatMap((tree) => tree.groups.map((g) => ruleKey({ type: tree.type, id: g.id }))),
  ];
  const pages = new Map<string, string>();
  const twice: Placement['twice'] = [];
  for (const [key, list] of seen) {
    pages.set(key, list[0]!);
    if (list.length > 1) twice.push({ key, pages: list });
  }
  return { pages, twice, unplaced: all.filter((key) => !seen.has(key)) };
}

/**
 * The page an extension is listed on: the page that shows its type's
 * primitives, or the one whose group tree holds its group.
 */
export function extensionPage(data: RulesData, extension: Member): string | undefined {
  for (const page of data.pages) {
    for (const block of page.blocks) {
      if (block.kind === 'primitives' && block.type === extension.type) return page.id;
      if (block.kind === 'group') {
        const slash = block.group.indexOf('/');
        if (block.group.slice(0, slash) !== extension.type) continue;
        const tree = data.groups.get(extension.type);
        if (tree?.contains(block.group.slice(slash + 1), extension)) return page.id;
      }
    }
  }
  return undefined;
}

/** The value at a dotted path such as `stats.armor.ac`, or undefined. */
function valueAt(value: unknown, path: string): unknown {
  let current = value;
  for (const key of path.split('.')) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * A group's members in print order: by its `sortBy` paths into each member's stats and derived
 * values, in turn, then by name; by name alone without `sortBy`.
 */
export function sortMembers<T extends Member>(group: RulesGroup, members: T[], derive: (member: T) => Record<string, unknown>): T[] {
  const keys = group.sortBy ?? [];
  const key = (m: T) => keys.map((path) => valueAt({ stats: m.stats, derived: derive(m) }, path));
  return [...members].sort((a, b) => {
    const [ka, kb] = [key(a), key(b)];
    for (let i = 0; i < keys.length; i++) {
      const [x, y] = [ka[i], kb[i]];
      if (x === y) continue;
      if (x === undefined) return 1;
      if (y === undefined) return -1;
      return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    }
    return byName(a, b);
  });
}

/** Every group of the ruleset, with its type. */
export const typedGroups = (data: RulesData): TypedGroup[] =>
  [...data.groups.values()].flatMap((tree) => tree.groups.map((g) => ({ ...g, type: tree.type })));

/**
 * Primitive and group key → path under the site base, for links. A union group has no section on
 * its page, so a link to it lands on the section of the group it sits in.
 */
export function rulePaths(data: RulesData): Map<string, string> {
  const { pages } = placeRules(data);
  const anchorKey = (key: string): string => {
    const slash = key.indexOf('/');
    const group = data.groups.get(key.slice(0, slash))?.byId.get(key.slice(slash + 1));
    return group?.union && group.parent !== undefined ? ruleKey({ type: key.slice(0, slash), id: group.parent }) : key;
  };
  return new Map([...pages].map(([key, page]) => [key, rulePath(data.ruleset, page, anchorKey(key))]));
}

/** Primitive and group key → name. */
export const ruleNames = (data: RulesData): Map<string, string> =>
  new Map([
    ...data.primitives.map((p) => [ruleKey(p), p.name] as const),
    ...typedGroups(data).map((g) => [ruleKey(g), g.name] as const),
  ]);

/**
 * The primitives that get a gallery card (docs/site/gallery.md#gallery): those of a rules type that takes
 * extensions and is in the type registry, so they sit beside the type's custom entries.
 */
export const cardedPrimitives = (data: RulesData, registered: (type: string) => boolean): Primitive[] => {
  const types = new Set(data.types.filter((t) => t.extensions && registered(t.type)).map((t) => t.type));
  return data.primitives.filter((p) => types.has(p.type));
};
