// What the moderators' Submissions queue shows (docs/site/user-library.md#moderation): its filters, order, counts, the
// User filter's options, and the name-collision flag, each worked out from the store.
import { label as wordingLabel } from '#lib/wording/grammar.ts';
import { lostPaths } from '#site/lib/create/problems.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { isOf, refOf } from './status.ts';
import type { Submission, SubmissionEvent, SubmissionStatus } from './types.ts';

export const QUEUE_FILTERS = ['pending', 'changes_requested', 'approved', 'rejected', 'all'] as const;
export type QueueFilter = (typeof QUEUE_FILTERS)[number];

export const QUEUE_LABELS: Record<QueueFilter, string> = {
  pending: 'Pending',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  rejected: 'Rejected',
  all: 'All',
};

/** The submissions the queue lists: every version but those withdrawn or replaced. */
export const listed = (submissions: readonly Submission[]): Submission[] => submissions.filter((s) => s.status !== 'withdrawn');

/** Whether `s` shows under the status filter. */
export const inQueue = (s: Submission, filter: QueueFilter): boolean => filter === 'all' || s.status === filter;

/** When anything last happened to `s`: its newest event, else when it was submitted. */
export const lastActivity = (s: Submission, events: readonly SubmissionEvent[]): string =>
  events.reduce((latest, e) => (e.submissionId === s.id && e.at > latest ? e.at : latest), s.submittedAt);

export interface QueueQuery {
  filter: QueueFilter;
  /** An owner's id, or '' for every user. */
  user: string;
  /** A type, or '' for every type. */
  type: string;
}

const byUserAndType = (s: Submission, q: Pick<QueueQuery, 'user' | 'type'>) => (q.user === '' || s.ownerId === q.user) && (q.type === '' || s.type === q.type);

/** The rows for a query: Pending oldest submitted first, every other filter newest activity first. */
export function queueRows(submissions: readonly Submission[], events: readonly SubmissionEvent[], q: QueueQuery): Submission[] {
  const rows = listed(submissions).filter((s) => inQueue(s, q.filter) && byUserAndType(s, q));
  return q.filter === 'pending'
    ? rows.sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
    : rows.sort((a, b) => lastActivity(b, events).localeCompare(lastActivity(a, events)));
}

/** How many rows each status filter holds under the User and type filters. */
export function queueCounts(submissions: readonly Submission[], q: Pick<QueueQuery, 'user' | 'type'>): Record<QueueFilter, number> {
  const rows = listed(submissions).filter((s) => byUserAndType(s, q));
  return Object.fromEntries(QUEUE_FILTERS.map((f) => [f, rows.filter((s) => inQueue(s, f)).length])) as Record<QueueFilter, number>;
}

/** The User filter's options: everyone with a listed submission, "@name (n)", by name. */
export function userOptions(submissions: readonly Submission[]): { id: string; label: string }[] {
  const found = new Map<string, { name: string; n: number }>();
  for (const s of listed(submissions)) {
    const u = found.get(s.ownerId) ?? { name: s.ownerUsername, n: 0 };
    u.n += 1;
    found.set(s.ownerId, u);
  }
  return [...found.entries()].sort(([, a], [, b]) => a.name.localeCompare(b.name)).map(([id, u]) => ({ id, label: `@${u.name} (${u.n})` }));
}

/** Pending submissions: the moderators' share of the Moderation count. */
export const pendingCount = (submissions: readonly Submission[]): number => submissions.filter((s) => s.status === 'pending').length;

/** Statuses that hold a new entry's id, as at submit: a collision with one of these is still to be settled. */
const IN_REVIEW: readonly SubmissionStatus[] = ['pending', 'changes_requested', 'approved'];

type LibraryRow = { ruleset: string; type: string; id: string; name: string };

/** What a new entry collides with: a library entry, or another submission in review. */
export type Collision = { kind: 'library'; record: LibraryRow } | { kind: 'submission'; submission: Submission };

/**
 * What a new entry's id or name matches: a library entry of its type, or another pending or approved submission's. An
 * update or unpublish is its own library entry, so it doesn't collide with it.
 */
export function collision(s: Submission, submissions: readonly Submission[], library: readonly LibraryRow[]): Collision | undefined {
  // Only a new entry still in review can collide; once published, the library entry it matches is its own.
  if (s.kind !== 'new' || !IN_REVIEW.includes(s.status)) return undefined;
  const name = s.name.toLowerCase();
  const same = (o: LibraryRow) => o.ruleset === s.ruleset && o.type === s.type && (o.id === s.entryId || o.name.toLowerCase() === name);
  const record = library.find(same);
  if (record) return { kind: 'library', record };
  const submission = submissions.find((o) => o.id !== s.id && !isOf(o, refOf(s)) && IN_REVIEW.includes(o.status) && same({ ...o, id: o.entryId }));
  return submission && { kind: 'submission', submission };
}

/** Whether a new entry collides with anything. */
export const collides = (s: Submission, submissions: readonly Submission[], library: readonly LibraryRow[]): boolean => collision(s, submissions, library) !== undefined;

/** The version before `s` of the same entry, whatever became of it, for Changes since. */
export function previousVersion(s: Submission, submissions: readonly Submission[]): Submission | undefined {
  let found: Submission | undefined;
  for (const o of submissions) if (isOf(o, refOf(s)) && o.version < s.version && (!found || o.version > found.version)) found = o;
  return found;
}

const differs = (a: unknown, b: unknown): boolean => lostPaths(a, b).length > 0 || lostPaths(b, a).length > 0;

/**
 * The fields of an entry that differ between two versions, by name, for a type whose form has no preview lines to mark.
 * A parent's refs follow its id, so a moved id alone changes nothing.
 */
export function changedFields(before: Entry, after: Entry): string[] {
  const statsOf = (e: Entry) => JSON.parse(JSON.stringify(e.stats ?? {}).replaceAll(`/${e.id}-`, '/~-')) as Record<string, unknown>;
  const fields = (e: Entry): Record<string, unknown> => ({ name: e.name, summary: e.summary, description: e.description, ...statsOf(e) });
  const [a, b] = [fields(before), fields(after)];
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => differs(a[key], b[key])).map(wordingLabel);
}

/** The components added, removed, or changed between two versions, by name. */
export function changedParts(before: readonly Entry[], after: readonly Entry[]): string[] {
  const byName = (parts: readonly Entry[]) => {
    const found = new Map<string, unknown[]>();
    for (const part of parts) found.set(part.name, [...(found.get(part.name) ?? []), part.stats]);
    return found;
  };
  const [a, b] = [byName(before), byName(after)];
  return [...new Set([...a.keys(), ...b.keys()])].filter((name) => differs(a.get(name), b.get(name)));
}
