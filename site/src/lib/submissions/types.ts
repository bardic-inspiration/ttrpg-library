// The submission record (docs/site/user-library.md#submissions): one version of a user entry sent to the moderators, with
// a snapshot that never changes after it is taken, and the append-only events of its thread.
import { parseSlot, type Slot } from '#site/lib/user-library/types.ts';

export const SUBMISSION_STATUSES = ['pending', 'changes_requested', 'approved', 'published', 'unpublished', 'rejected', 'withdrawn'] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const SUBMISSION_KINDS = ['new', 'update', 'unpublish'] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

export const EVENT_KINDS = [
  'submitted',
  'resubmitted',
  'comment',
  'reply',
  'changes_requested',
  'approved',
  'rejected',
  'withdrawn',
  'unpublish',
  'dropped',
  'published',
  'unpublished',
] as const;
export type SubmissionEventKind = (typeof EVENT_KINDS)[number];

export interface Submission {
  /** `sub-<n>`, unique in the store. */
  id: string;
  /** The user entry's key, `<ruleset>/<type>/<entryId>`. */
  userEntryId: string;
  ownerId: string;
  /** The owner's username when submitted: the `author` a published entry carries. */
  ownerUsername: string;
  ruleset: string;
  type: string;
  entryId: string;
  name: string;
  version: number;
  kind: SubmissionKind;
  /** The snapshot: never changes after it is taken. */
  entry: Slot;
  status: SubmissionStatus;
  submittedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  releaseId?: string;
}

export interface SubmissionEvent {
  /** `ev-<n>`, unique in the store. */
  id: string;
  submissionId: string;
  actorId: string;
  /** The actor's username when it happened. */
  actorName: string;
  kind: SubmissionEventKind;
  body?: string;
  at: string;
}

/** Characters a comment, reply, or reason needs after trimming, and allows. */
export const MIN_TEXT = 1;
export const MAX_TEXT = 2000;

const isString = (value: unknown): value is string => typeof value === 'string';

/** Reads a stored value as a submission, or null when it isn't fully valid. */
export function parseSubmission(value: unknown): Submission | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (![r.id, r.userEntryId, r.ownerId, r.ownerUsername, r.ruleset, r.type, r.entryId, r.name, r.submittedAt].every(isString)) return null;
  if (typeof r.version !== 'number' || !Number.isInteger(r.version) || r.version < 1) return null;
  if (!SUBMISSION_KINDS.includes(r.kind as SubmissionKind) || !SUBMISSION_STATUSES.includes(r.status as SubmissionStatus)) return null;
  const entry = parseSlot(r.entry);
  if (!entry) return null;
  for (const key of ['decidedBy', 'decidedAt', 'releaseId']) if (r[key] !== undefined && !isString(r[key])) return null;
  return { ...(r as unknown as Submission), entry };
}

/** Reads a stored value as an event, or null when it isn't fully valid. */
export function parseEvent(value: unknown): SubmissionEvent | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (![r.id, r.submissionId, r.actorId, r.actorName, r.at].every(isString)) return null;
  if (!EVENT_KINDS.includes(r.kind as SubmissionEventKind)) return null;
  if (r.body !== undefined && !isString(r.body)) return null;
  return r as unknown as SubmissionEvent;
}

export const RELEASE_STATUSES = ['collecting', 'validating', 'open', 'merged', 'published'] as const;
export type ReleaseStatus = (typeof RELEASE_STATUSES)[number];

/** A batch of approved submissions published together (docs/site/user-library.md#releases). */
export interface Release {
  /** `rel-<n>`, unique in the store. */
  id: string;
  status: ReleaseStatus;
  /** The admin's username. */
  startedBy: string;
  startedAt: string;
  submissionIds: string[];
  prNumber?: number;
  mergedAt?: string;
}

/** The actor a release's own events are logged under. */
export const LIBRARY_ACTOR = 'library';

/** Reads a stored value as a release, or null when it isn't fully valid. */
export function parseRelease(value: unknown): Release | null {
  if (typeof value !== 'object' || value === null) return null;
  const r = value as Record<string, unknown>;
  if (![r.id, r.startedBy, r.startedAt].every(isString)) return null;
  if (!RELEASE_STATUSES.includes(r.status as ReleaseStatus)) return null;
  if (!Array.isArray(r.submissionIds) || !r.submissionIds.every(isString)) return null;
  if (r.prNumber !== undefined && typeof r.prNumber !== 'number') return null;
  if (r.mergedAt !== undefined && !isString(r.mergedAt)) return null;
  return r as unknown as Release;
}
