// A local release's download (docs/site/user-library.md#releases): the batch laid out as `content/`, one file per published
// entry and component, written as the create page's Download writes it, and `REMOVE.txt` listing the files of unpublished
// entries, so an admin can open a `manual/` pull request from it.
import { entryJson } from '#site/lib/create/meta.ts';
import type { ZipFile } from '#site/exporters/zip.ts';
import type { Entry } from '#site/lib/data/library.ts';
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

/** The release's files: each published snapshot's entry and components, and REMOVE.txt when anything was unpublished. */
export function releaseFiles(batch: readonly Submission[]): ZipFile[] {
  const encode = (text: string) => new TextEncoder().encode(text);
  const files: ZipFile[] = [];
  const removed: string[] = [];
  for (const s of batch) {
    if (s.status === 'unpublished') {
      removed.push(contentPath({ ruleset: s.ruleset, type: s.type, id: s.entryId }), ...s.entry.components.map(contentPath));
      continue;
    }
    if (s.status !== 'published') continue;
    for (const entry of [s.entry.entry, ...s.entry.components]) files.push({ name: contentPath(entry), data: encode(entryJson(entry)) });
  }
  if (removed.length > 0) files.push({ name: REMOVE_FILE, data: encode(`${removed.join('\n')}\n`) });
  return files;
}
