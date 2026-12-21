// A local release's download (docs/site/user-library.md#releases): the batch laid out as `content/`, one file per published
// entry and component, written as the create page's Download writes it, and `REMOVE.txt` listing the files of unpublished
// entries, so an admin can open a `manual/` pull request from it.
import { entryJson } from '#site/lib/create/meta.ts';
import type { ZipFile } from '#site/exporters/zip.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { isOf, refOf } from './status.ts';
import type { Release, Submission } from './types.ts';

/** Where an entry's file lives in the repository. */
export const contentPath = (entry: Pick<Entry, 'ruleset' | 'type' | 'id'>): string => `content/${entry.ruleset}/${entry.type}/${entry.id}.json`;

/** The name of the list of files to remove. */
export const REMOVE_FILE = 'REMOVE.txt';

/** The newest published release and the submissions it took, or undefined before any. */
export function latestRelease(submissions: readonly Submission[], releases: readonly Release[]): { release: Release; batch: Submission[] } | undefined {
  const release = releases.filter((r) => r.status === 'published').at(-1);
  if (!release) return undefined;
  const ids = new Set(release.submissionIds);
  return { release, batch: submissions.filter((s) => ids.has(s.id)) };
}

/** The components of `s`'s entry that the Library has until this release: those of its newest release before `s`, or none once that unpublished it. */
function publishedBefore(s: Submission, history: readonly Submission[]): Entry[] | undefined {
  let found: Submission | undefined;
  for (const o of history) if ((o.status === 'published' || o.status === 'unpublished') && o.version < s.version && isOf(o, refOf(s)) && (!found || o.version > found.version)) found = o;
  return found?.status === 'published' ? found.entry.components : undefined;
}

/**
 * The release's files: each published snapshot's entry and components, and REMOVE.txt when a release leaves files behind:
 * everything an unpublished entry had, and each component an update dropped or renamed. `history` is every submission.
 */
export function releaseFiles(batch: readonly Submission[], history: readonly Submission[] = batch): ZipFile[] {
  const encode = (text: string) => new TextEncoder().encode(text);
  const files: ZipFile[] = [];
  const removed: string[] = [];
  for (const s of batch) {
    if (s.status === 'unpublished') {
      removed.push(contentPath({ ruleset: s.ruleset, type: s.type, id: s.entryId }), ...(publishedBefore(s, history) ?? s.entry.components).map(contentPath));
      continue;
    }
    if (s.status !== 'published') continue;
    const kept = new Set(s.entry.components.map(contentPath));
    removed.push(...(publishedBefore(s, history) ?? []).map(contentPath).filter((path) => !kept.has(path)));
    for (const entry of [s.entry.entry, ...s.entry.components]) files.push({ name: contentPath(entry), data: encode(entryJson(entry)) });
  }
  if (removed.length > 0) files.push({ name: REMOVE_FILE, data: encode(`${removed.join('\n')}\n`) });
  return files;
}
