// Component id assignment and zip export for parent drafts (docs/content-model.md#components, docs/site/create.md#drafts).
// A class, subclass, or species owns its features, options, or traits as separate component entries.
import { slug } from '#lib/check/names.ts';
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

/** The first level a component is gained at, when its stats carry one (class features). */
function firstLevel(stats: unknown): number | undefined {
  if (typeof stats !== 'object' || stats === null) return undefined;
  const record = stats as Record<string, unknown>;
  if (Array.isArray(record.levels) && typeof record.levels[0] === 'number') return record.levels[0];
  if (typeof record.level === 'number') return record.level;
  return undefined;
}

/** Recursively rewrites `{ ref }` objects whose key is in `refMap`. */
function rewriteRefs<T>(value: T, refMap: ReadonlyMap<string, string>): T {
  if (refMap.size === 0) return value;
  if (Array.isArray(value)) return value.map((item) => rewriteRefs(item, refMap)) as unknown as T;
  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (key === 'ref' && typeof val === 'string' && refMap.has(val)) {
        out[key] = refMap.get(val)!;
      } else {
        out[key] = rewriteRefs(val, refMap);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Recomputes every component's id from `parent.id`, aligns each component's `author` and `source`
 * with the parent, and rewrites the parent's `{ ref }` objects in the same pass.
 */
export function assignIds(parent: Entry, components: readonly Entry[]): { entry: Entry; components: Entry[] } {
  if (components.length === 0) return { entry: parent, components: [] };
  const seen = new Set<string>();
  const refMap = new Map<string, string>();
  const parentSource = typeof parent.source === 'string' ? parent.source : undefined;

  const updatedComponents = components.map((component) => {
    const nameKey = `${component.type}/${component.name.toLowerCase()}`;
    const repeated = seen.has(nameKey);
    seen.add(nameKey);
    const level = repeated ? firstLevel(component.stats) : undefined;
    const nextId = componentId(parent.id, component.name, level);
    const oldRef = `${component.type}/${component.id}`;
    const nextRef = `${component.type}/${nextId}`;
    if (oldRef !== nextRef) refMap.set(oldRef, nextRef);

    const { source: _oldSource, ...rest } = component;
    return {
      ...rest,
      id: nextId,
      author: parent.author,
      ...(parentSource !== undefined ? { source: parentSource } : {}),
    } as Entry;
  });

  const updatedParent: Entry = refMap.size > 0
    ? { ...parent, stats: rewriteRefs(parent.stats, refMap) }
    : parent;

  return { entry: updatedParent, components: updatedComponents };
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
