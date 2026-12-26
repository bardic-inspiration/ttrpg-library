// Component id assignment and zip export for parent drafts (docs/content-model.md#components, docs/site/create.md#drafts).
// A class, subclass, or species owns its features, options, or traits as separate component entries.
import { slug } from '#lib/check/names.ts';
import { capitalize } from '#lib/wording/grammar.ts';
import { zip, type ZipFile } from '#site/exporters/zip.ts';
import { entryJson } from '#site/lib/create/meta.ts';
import type { Entry } from '#site/lib/data/library.ts';

/**
 * A component's id from its parent's id and its own name (docs/content-model.md#components):
 * `<parentId>-<slug of name>`, with `-<level>` when the same name repeats at a later level.
 */
export function componentId(parentId: string, name: string, level?: number): string {
  const base = slug(name) || 'untitled';
  return level !== undefined ? `${parentId}-${base}-${level}` : `${parentId}-${base}`;
}

let added = 0;
/** When the page loaded, so an id made now is never one an earlier visit made. */
const loadedAt = Date.now().toString(36);

/**
 * The id a part added in the form holds until a save, so a link can name it at once. `assignIds` gives it its own id from its
 * name and rewrites those links, however often it's renamed. No name's id has two hyphens together, so it is no entry's id, and
 * no two visits make the same one: a link left behind by a part that was removed is never taken over by a later part.
 */
export const newPartId = (): string => `new--${loadedAt}-${++added}`;

/** A `{ref:…}` token in `text` that still names such an id, which only a removed part leaves. */
export const namesRemovedPart = (text: string): boolean => /\{ref:[a-z-]+\/new--[a-z0-9-]+/.test(text);

/** What a problem and the form call a part with no name yet, by its place among its type's: "Feature 2", "Trait 1". */
export const partLabel = (type: string, index: number): string => `${capitalize(type.split('-').pop()!)} ${index + 1}`;

/** Each component's label: its name, or its place among its type's. */
export function partLabels(components: readonly Entry[]): string[] {
  const seen = new Map<string, number>();
  return components.map((c) => {
    const index = seen.get(c.type) ?? 0;
    seen.set(c.type, index + 1);
    return c.name || partLabel(c.type, index);
  });
}

/** The first level a component is gained at, when its stats carry one (class features). */
export function firstLevel(stats: unknown): number | undefined {
  if (typeof stats !== 'object' || stats === null) return undefined;
  const record = stats as Record<string, unknown>;
  const first: unknown = Array.isArray(record.levels) ? record.levels[0] : undefined;
  if (typeof first === 'number') return first;
  // A level with a note: `{ level, note }`.
  if (typeof first === 'object' && first !== null && typeof (first as { level?: unknown }).level === 'number') return (first as { level: number }).level;
  if (typeof record.level === 'number') return record.level;
  return undefined;
}

/**
 * Recursively rewrites `{ ref }` objects whose key is in `queues`, in document order: each occurrence of a key takes the
 * next new ref queued for it, so two components that still carry the same old id each keep their own ref.
 */
function rewriteRefs<T>(value: T, queues: ReadonlyMap<string, string[]>): T {
  if (Array.isArray(value)) return value.map((item) => rewriteRefs(item, queues)) as unknown as T;
  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      const queue = key === 'ref' && typeof val === 'string' ? queues.get(val) : undefined;
      out[key] = queue && queue.length > 0 ? queue.shift()! : rewriteRefs(val, queues);
    }
    return out as T;
  }
  return value;
}

/** `value` with every `{ref:<type>/<id>…}` token in its text that names a key of `renames` naming the new ref instead. */
export function rewriteTokens<T>(value: T, renames: ReadonlyMap<string, string>): T {
  if (renames.size === 0) return value;
  if (typeof value === 'string') return value.replace(/\{ref:([a-z-]+\/[a-z0-9-]+)/g, (token, ref: string) => (renames.has(ref) ? `{ref:${renames.get(ref)!}` : token)) as T;
  if (Array.isArray(value)) return value.map((item) => rewriteTokens(item, renames)) as unknown as T;
  if (typeof value === 'object' && value !== null) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewriteTokens(item, renames)])) as T;
  return value;
}

/** `value` with every `{ ref }` object and `{ref:…}` token that names a key of `renames` naming the new ref instead. */
export function renameRefs<T>(value: T, renames: ReadonlyMap<string, string>): T {
  const walk = (item: unknown): unknown => {
    if (Array.isArray(item)) return item.map(walk);
    if (typeof item !== 'object' || item === null) return item;
    return Object.fromEntries(Object.entries(item).map(([key, held]) => [key, key === 'ref' && typeof held === 'string' ? (renames.get(held) ?? held) : walk(held)]));
  };
  return rewriteTokens(walk(value) as T, renames);
}

/**
 * Recomputes every component's id from `parent.id`, aligns each component's `author` and `source`
 * with the parent, and rewrites the parent's `{ ref }` objects, and the refs to its components in its own and their text,
 * in the same pass.
 */
export function assignIds(parent: Entry, components: readonly Entry[]): { entry: Entry; components: Entry[] } {
  if (components.length === 0) return { entry: parent, components: [] };
  const seen = new Set<string>();
  // Each old ref's new refs, in component order; the parent lists its components in the same order.
  const queues = new Map<string, string[]>();
  let changed = false;
  const parentSource = typeof parent.source === 'string' ? parent.source : undefined;

  const updatedComponents = components.map((component) => {
    const nameKey = `${component.type}/${component.name.toLowerCase()}`;
    const repeated = seen.has(nameKey);
    seen.add(nameKey);
    const level = repeated ? firstLevel(component.stats) : undefined;
    const nextId = componentId(parent.id, component.name, level);
    const oldRef = `${component.type}/${component.id}`;
    const nextRef = `${component.type}/${nextId}`;
    queues.set(oldRef, [...(queues.get(oldRef) ?? []), nextRef]);
    if (oldRef !== nextRef) changed = true;

    const { source: _oldSource, ...rest } = component;
    return {
      ...rest,
      id: nextId,
      author: parent.author,
      ...(parentSource !== undefined ? { source: parentSource } : {}),
    } as Entry;
  });

  if (!changed) return { entry: parent, components: updatedComponents };
  const renames = new Map([...queues].flatMap(([from, [to]]): [string, string][] => (to !== undefined && to !== from ? [[from, to]] : [])));
  const updatedParent: Entry = rewriteTokens({ ...parent, stats: rewriteRefs(parent.stats, queues) }, renames);
  return { entry: updatedParent, components: updatedComponents.map((c) => rewriteTokens(c, renames)) };
}

/** The files a parent-and-components draft downloads as: `content/<ruleset>/<type>/<id>.json` for each entry. */
export function draftFiles(parent: Entry, components: readonly Entry[]): ZipFile[] {
  const encoder = new TextEncoder();
  return [parent, ...components].map((entry) => ({
    name: `content/${entry.ruleset}/${entry.type}/${entry.id}.json`,
    data: encoder.encode(entryJson(entry)),
  }));
}

/** A store-only zip archive of `parent` and its `components`, ready to unpack into `content/`. */
export function draftZip(parent: Entry, components: readonly Entry[], modified?: Date): Uint8Array<ArrayBuffer> {
  return zip(draftFiles(parent, components), modified);
}
