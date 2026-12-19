// Ruleset-independent checks across the library (docs/content-model.md#ids-and-names, docs/content-model.md#images, docs/content-model.md#validation "All types").

import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { editDistance, normalizeName } from '#lib/check/names.ts';
import { checkDiagram, diagramPath } from '#lib/diagram/check.ts';
import type { EntryHead } from '#lib/library-index.ts';

export interface FileIssue {
  level: 'error' | 'warning';
  file: string;
  message: string;
}

const IMAGE_WARN_BYTES = 500 * 1024;
const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/** The file must sit at `<ruleset>/<type>/<id>.json` under the content root. */
export function checkPath(entry: EntryHead): string | undefined {
  const expected = `${entry.ruleset}/${entry.type}/${entry.id}.json`;
  return entry.file === expected ? undefined : `file path must be content/${expected} to match ruleset, type, and id`;
}

/**
 * Unique IDs and names within a type (errors), and near-duplicate names within
 * a type (warnings) (docs/content-model.md#ids-and-names). A spell and a creature may share a name. Two SRD
 * entries are never warned about, since neither name can change. A component's name is checked
 * within its parent instead (`checkComponents`).
 */
export function checkUniqueness(entries: EntryHead[]): FileIssue[] {
  const issues: FileIssue[] = [];
  const byId = new Map<string, EntryHead>();
  const byName = new Map<string, EntryHead>();
  for (const entry of entries) {
    const idKey = `${entry.type}/${entry.id}`;
    const sameId = byId.get(idKey);
    if (sameId) issues.push({ level: 'error', file: entry.file, message: `id "${entry.id}" is already used by ${sameId.file}` });
    else byId.set(idKey, entry);
    if (entry.component) continue;
    const key = `${entry.type}/${entry.name.toLowerCase()}`;
    const sameName = byName.get(key);
    if (sameName) issues.push({ level: 'error', file: entry.file, message: `name "${entry.name}" is already used by ${sameName.file}` });
    else byName.set(key, entry);
  }
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const [a, b] = [entries[i], entries[j]];
      if (!a || !b || a.type !== b.type || a.component || a.name.toLowerCase() === b.name.toLowerCase() || (a.official && b.official)) continue;
      if (editDistance(normalizeName(a.name), normalizeName(b.name)) <= 2) {
        issues.push({ level: 'warning', file: b.file, message: `name "${b.name}" is close to "${a.name}" (${a.file})` });
      }
    }
  }
  return issues;
}

/** `image` names this entry's art and the file exists within the size limits (docs/content-model.md#images). */
export async function checkImage(entry: EntryHead, assetsRoot: string): Promise<FileIssue[]> {
  if (entry.image === undefined) return [];
  const pattern = new RegExp(`^assets/images/${entry.ruleset}/${entry.type}/${entry.id}\\.(png|jpg|webp)$`);
  if (!pattern.test(entry.image)) {
    return [{ level: 'error', file: entry.file, message: `image must be assets/images/${entry.ruleset}/${entry.type}/${entry.id}.(png|jpg|webp)` }];
  }
  return checkImageFile(entry.file, 'image', entry.image, assetsRoot);
}

/** The image file at `path` exists within the size limits; `what` names it in messages. */
async function checkImageFile(file: string, what: string, path: string, assetsRoot: string): Promise<FileIssue[]> {
  let size: number;
  try {
    size = (await stat(join(assetsRoot, path))).size;
  } catch {
    return [{ level: 'error', file, message: `${what} ${path} does not exist` }];
  }
  const kb = Math.round(size / 1024);
  if (size > IMAGE_MAX_BYTES) return [{ level: 'error', file, message: `${what} is ${kb} KB, above the 2 MB limit` }];
  if (size > IMAGE_WARN_BYTES) return [{ level: 'warning', file, message: `${what} is ${kb} KB, above 500 KB` }];
  return [];
}

/** The type whose entries each have a diagram (docs/content-model.md#map-diagrams). */
export const MAP_TYPE = 'map';

/**
 * A map's diagram, at its derived path, exists within the image size limits and passes the
 * diagram checks against the map's zones (docs/content-model.md#map-diagrams). Errors, but the size warning.
 */
export async function checkMapDiagram(entry: EntryHead, zones: readonly string[], assetsRoot: string): Promise<FileIssue[]> {
  const path = diagramPath(entry);
  const found = await checkImageFile(entry.file, 'diagram', path, assetsRoot);
  if (found.some((i) => i.level === 'error')) return found;
  const source = await readFile(join(assetsRoot, path), 'utf8');
  return [...found, ...checkDiagram(source, zones).map((message) => ({ level: 'error' as const, file: entry.file, message: `diagram ${path}: ${message}` }))];
}

export { checkComponents, type ComponentListing } from '#lib/check/components.ts';
