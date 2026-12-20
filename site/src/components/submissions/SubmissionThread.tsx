// A submission's thread (docs/site/user-library.md#the-submit-step-and-the-thread): every event of an entry's submissions, oldest first, each
// "<who> <what> <when>" with its body. Moderators' events are marked. The caller adds a reply or comment box under it.
import { isOf, type EntryRef } from '#site/lib/submissions/status.ts';
import { LIBRARY_ACTOR, type Submission, type SubmissionEvent, type SubmissionEventKind } from '#site/lib/submissions/types.ts';
import { ago } from '#site/lib/user-library/view.ts';
import './submissions.css';

const WHAT: Record<SubmissionEventKind, (s: Submission | undefined) => string> = {
  submitted: (s) => `submitted version ${s?.version ?? 1}`,
  resubmitted: (s) => `sent version ${s?.version ?? 2}`,
  comment: () => 'commented',
  reply: () => 'replied',
  changes_requested: () => 'asked for changes',
  approved: () => 'approved it',
  rejected: () => 'rejected it',
  withdrawn: () => 'withdrew it',
  unpublish: () => 'asked to unpublish it',
  dropped: () => 'dropped it from the release',
  published: () => 'published it to the Library',
  unpublished: () => 'removed it from the Library',
};

/** The events of an entry's submissions, oldest first. */
export function threadOf(submissions: readonly Submission[], events: readonly SubmissionEvent[], entry: EntryRef): SubmissionEvent[] {
  const ids = new Set(submissions.filter((s) => isOf(s, entry)).map((s) => s.id));
  return events.filter((e) => ids.has(e.submissionId)).sort((a, b) => a.at.localeCompare(b.at));
}

export interface SubmissionThreadProps {
  submissions: readonly Submission[];
  events: readonly SubmissionEvent[];
  userEntryId: string;
  /** The entry's owner, whose events aren't marked. */
  ownerId: string;
  now?: Date;
}

export default function SubmissionThread({ submissions, events, userEntryId, ownerId, now }: SubmissionThreadProps) {
  const byId = new Map(submissions.map((s) => [s.id, s]));
  const thread = threadOf(submissions, events, { id: userEntryId, ownerId });
  return (
    <ol class="submission-thread">
      {thread.map((e) => (
        <li key={e.id} class="submission-thread__event" data-moderator={e.actorId !== ownerId && e.actorId !== LIBRARY_ACTOR ? '' : undefined}>
          <span class="submission-thread__mark" aria-hidden="true" />
          <p class="submission-thread__line">
            <strong>{e.actorId === LIBRARY_ACTOR ? 'Library' : `@${e.actorName}`}</strong> {WHAT[e.kind](byId.get(e.submissionId))} <span class="meta">{ago(e.at, now)}</span>
            {e.actorId !== ownerId && e.actorId !== LIBRARY_ACTOR && <span class="visually-hidden"> (moderator)</span>}
          </p>
          {e.body !== undefined && <p class="submission-thread__body">{e.body}</p>}
        </li>
      ))}
    </ol>
  );
}
