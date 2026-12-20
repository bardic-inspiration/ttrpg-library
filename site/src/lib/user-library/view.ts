// What the Your library page shows (docs/site/user-library.md#the-page): the drafts list, the entries ledger and its
// filters, the counts, and the link to the author's published entries, each worked out from the records.
import { groupForks } from '#site/lib/create/drafts.ts';
import { entryStatus, latestSubmission, type EntryStatus } from '#site/lib/submissions/status.ts';
import type { Submission, SubmissionEvent } from '#site/lib/submissions/types.ts';
import { changedAt, currentSlot, type UserEntry } from './types.ts';

/** The ledger's filters, in their order. */
export const LEDGER_FILTERS = ['all', 'progress', 'review', 'published'] as const;
export type LedgerFilter = (typeof LEDGER_FILTERS)[number];

export const FILTER_LABELS: Record<LedgerFilter, string> = { all: 'All', progress: 'In progress', review: 'In review', published: 'Published' };

/** Which filter, besides All, a status belongs to. */
const GROUP: Record<string, Exclude<LedgerFilter, 'all'> | undefined> = {
  saved: 'progress',
  changes_requested: 'progress',
  pending: 'review',
  approved: 'review',
  unpublishing: 'review',
  published: 'published',
};

/** Whether a record with `status` shows under `filter`. */
export const inFilter = (status: EntryStatus, filter: LedgerFilter): boolean => filter === 'all' || GROUP[status] === filter;

/** The drafts (records never saved), newest first, each with the forks of it after it. */
export function draftRows(records: readonly UserEntry[]): { record: UserEntry; fork: boolean }[] {
  const drafts = records
    .filter((r) => entryStatus(r).status === 'draft')
    .map((record) => ({ record, key: record.id, forkOf: record.forkOf }))
    .sort((a, b) => changedAt(b.record).localeCompare(changedAt(a.record)));
  return groupForks(drafts).map(({ draft, fork }) => ({ record: draft.record, fork }));
}

/** A record's status, read with its latest submission. */
export const statusIn = (record: UserEntry, submissions: readonly Submission[]) => entryStatus(record, latestSubmission(submissions, record.id));

/** When a record last changed: its slots, or any event of its submissions. */
export function lastChange(record: UserEntry, submissions: readonly Submission[] = [], events: readonly SubmissionEvent[] = []): string {
  const ids = new Set(submissions.filter((s) => s.userEntryId === record.id).map((s) => s.id));
  return events.reduce((latest, e) => (ids.has(e.submissionId) && e.at > latest ? e.at : latest), changedAt(record));
}

/** The entries (records with a saved slot), most recently changed first. */
export function ledgerRows(records: readonly UserEntry[], submissions: readonly Submission[] = [], events: readonly SubmissionEvent[] = []): UserEntry[] {
  return records.filter((r) => r.saved !== null).sort((a, b) => lastChange(b, submissions, events).localeCompare(lastChange(a, submissions, events)));
}

/** How many entries each filter holds, over the entries of `type` (or all types). */
export function filterCounts(entries: readonly UserEntry[], submissions: readonly Submission[], type = ''): Record<LedgerFilter, number> {
  const ofType = entries.filter((r) => type === '' || r.type === type);
  return Object.fromEntries(LEDGER_FILTERS.map((f) => [f, ofType.filter((r) => inFilter(statusIn(r, submissions).status, f)).length])) as Record<LedgerFilter, number>;
}

/** The header's counts. */
export function libraryCounts(records: readonly UserEntry[]): { drafts: number; entries: number; published: number } {
  return {
    drafts: records.filter((r) => r.saved === null).length,
    entries: records.filter((r) => r.saved !== null).length,
    published: records.filter((r) => r.publishedKey !== undefined).length,
  };
}

/** "3 drafts · 7 entries · 2 published". */
export const countLine = ({ drafts, entries, published }: ReturnType<typeof libraryCounts>): string =>
  `${drafts} ${drafts === 1 ? 'draft' : 'drafts'} · ${entries} ${entries === 1 ? 'entry' : 'entries'} · ${published} published`;

/** The ruleset and type with the most published entries (the first such, in record order, on a tie), or undefined with none. */
export function mostPublished(records: readonly UserEntry[]): { ruleset: string; type: string } | undefined {
  const counts = new Map<string, { ruleset: string; type: string; n: number }>();
  for (const r of records) {
    if (r.publishedKey === undefined) continue;
    const key = `${r.ruleset}/${r.type}`;
    const found = counts.get(key) ?? { ruleset: r.ruleset, type: r.type, n: 0 };
    found.n += 1;
    counts.set(key, found);
  }
  let best: { ruleset: string; type: string; n: number } | undefined;
  for (const c of counts.values()) if (!best || c.n > best.n) best = c;
  return best && { ruleset: best.ruleset, type: best.type };
}

/** The record's name to show: its current slot's, else its id. */
export const displayName = (record: UserEntry): string => currentSlot(record)?.entry.name || record.entryId;

/** How long ago `iso` was, in a few words: "just now", "4 min ago", "3 h ago", "2 days ago", else its date. */
export function ago(iso: string, now: Date = new Date()): string {
  const seconds = Math.max(0, (now.getTime() - Date.parse(iso)) / 1000);
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  return iso.slice(0, 10);
}
