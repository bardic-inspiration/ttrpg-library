// The moderators' Submissions queue (docs/site/user-library.md#moderation): one row per submission with Approve, Comment,
// and Reject, the history thread, and filters by status, user, and type. A row's name opens the submission view. The
// provider enforces every gate; the queue only decides what to show.
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { can } from '#site/lib/auth/permissions.ts';
import type { UserProfile } from '#site/lib/auth/types.ts';
import type { Registry } from '#site/lib/gallery/config.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { getSubmissionsProvider, type SubmissionResult } from '#site/lib/submissions/provider.ts';
import { decideBlock, textProblem } from '#site/lib/submissions/rules.ts';
import { refOf } from '#site/lib/submissions/status.ts';
import type { Submission, SubmissionEvent } from '#site/lib/submissions/types.ts';
import { typePath } from '#site/lib/gallery/library-url.ts';
import { collision as collisionOf, QUEUE_FILTERS, QUEUE_LABELS, queueCounts, queueRows, userOptions, type Collision, type QueueFilter } from '#site/lib/submissions/view.ts';
import { ago } from '#site/lib/user-library/view.ts';
import Button from '../shared/Button.tsx';
import { Checkbox, Chip, Segmented } from '../shared/Controls.tsx';
import Count from '../shared/Count.tsx';
import { DisclosureButton } from '../shared/Disclosure.tsx';
import EntryRow from '../shared/EntryRow.tsx';
import Tag from '../shared/Tag.tsx';
import SubmissionThread, { threadOf } from '../submissions/SubmissionThread.tsx';
import SubmissionView from '../submissions/SubmissionView.tsx';
import '../submissions/submissions.css';
import './submissions-queue.css';

/** The reasons a Reject's chips fill in. */
export const REJECT_REASONS = ['Copies SRD or published text', 'Not original content', 'Breaks the review guidelines', 'Duplicate of a library entry'];

export const QUEUE_STATUS_LABELS: Record<Submission['status'], string> = {
  pending: 'Pending review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  published: 'Published',
  unpublished: 'Unpublished',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

type Box = { id: string; kind: 'approve' | 'comment' | 'reject' | 'thread' };

export interface SubmissionsQueueProps {
  base: string;
  user: UserProfile;
  submissions: Submission[];
  events: SubmissionEvent[];
  /** The library's records, for the collision flag. */
  records: { ruleset: string; type: string; id: string; name: string }[];
  registry?: Registry;
  now?: Date;
  /** Shown under the list for the current filter, such as the release bar under Approved. */
  footer?: (filter: QueueFilter) => ComponentChildren;
}

export default function SubmissionsQueue({ base, user, submissions, events, records, registry = registryJson as unknown as Registry, now, footer }: SubmissionsQueueProps) {
  const [filter, setFilter] = useState<QueueFilter>('pending');
  const [owner, setOwner] = useState('');
  const [type, setType] = useState('');
  const [box, setBox] = useState<Box>();
  const [viewing, setViewing] = useState<Submission>();
  const boxFor = useRef<string | undefined>(undefined);
  const provider = getSubmissionsProvider();
  const label = (s: { ruleset: string; type: string }) => registry[s.ruleset]?.types[s.type]?.label ?? s.type;
  const counts = queueCounts(submissions, { user: owner, type });
  const rows = queueRows(submissions, events, { filter, user: owner, type });
  const bottom = footer?.(filter);
  // The release bar covers a globally empty Approved queue. Keep feedback when filters hide a waiting batch.
  const releaseEmpty = filter === 'approved' && bottom && !submissions.some((s) => s.status === 'approved');
  const types = [...new Map(submissions.map((s) => [s.type, s])).values()];
  const users = userOptions(submissions);
  const toggle = (id: string, kind: Box['kind']) => setBox(box?.id === id && box.kind === kind ? undefined : { id, kind });
  const viewingCollision = viewing ? collisionOf(viewing, submissions, records) : undefined;
  const viewingDecidable = viewing !== undefined && decideBlock(user, viewing, 'comment') === null;
  /** A decision from the drawer: closes it and opens the same box on the queue row, with focus in it. */
  const fromDrawer = (s: Submission, kind: 'approve' | 'comment' | 'reject') => {
    setViewing(undefined);
    setBox({ id: s.id, kind });
    boxFor.current = s.id;
  };
  /** The box a decision opened, as the drawer closes: the browser gives focus back to the row's name, so this follows it. */
  const boxFocus = () => {
    const panel = boxFor.current ? document.getElementById(`queue-panel-${boxFor.current}`) : null;
    boxFor.current = undefined;
    return panel?.querySelector<HTMLElement>('textarea, .button--primary');
  };
  const decided = (run: Promise<SubmissionResult>, message: string) =>
    void run.then((res) => {
      if (!res.ok) return showToast('That could not be done.');
      setBox(undefined);
      showToast(message);
    });

  const row = (s: Submission) => {
    const collision = collisionOf(s, submissions, records);
    const comments = threadOf(submissions, events, refOf(s)).filter((e) => e.body !== undefined).length;
    const panelId = `queue-panel-${s.id}`;
    const open = box?.id === s.id ? box.kind : undefined;
    const own = s.ownerId === user.id && !can(user, 'admin');
    const decidable = s.status === 'pending' || s.status === 'changes_requested';
    const line: ComponentChildren[] = [
      <span key="type">{label(s)}</span>,
      <Button key="owner" variant="link" onClick={() => setOwner(s.ownerId)}>
        @{s.ownerUsername}
      </Button>,
      <span key="version">
        v{s.version}
        {s.version > 1 ? ', resubmitted' : ''}
      </span>,
    ];
    if (s.kind === 'update') line.push(<span key="kind">Update to a published entry</span>);
    if (s.kind === 'unpublish') line.push(<span key="kind">Unpublish, no review needed</span>);
    line.push(<span key="when">submitted {ago(s.submittedAt, now)}</span>);
    line.push(
      <span key="check" class={collision ? 'submissions-queue__warn' : undefined}>
        {collision ? 'Name collision' : '✓ No problems'}
      </span>,
    );
    line.push(
      <span key="history">
        <DisclosureButton class="submissions-queue__toggle" controls={panelId} open={open === 'thread' || open === 'comment'} onToggle={() => toggle(s.id, 'thread')} label={`History · ${comments} ${comments === 1 ? 'comment' : 'comments'}`} />
      </span>,
    );

    const actions = !decidable ? null : own ? (
      <span class="meta">Your own: only an admin can approve it</span>
    ) : (
      <>
        <Button
          variant="primary"
          disabled={decideBlock(user, s, 'approve') !== null}
          title={s.status === 'changes_requested' ? 'Waiting on the author' : undefined}
          onClick={() => toggle(s.id, 'approve')}
        >
          {s.status === 'changes_requested' ? 'Waiting on the author' : 'Approve'}
        </Button>
        <Button onClick={() => toggle(s.id, 'comment')}>Comment</Button>
        <Button onClick={() => toggle(s.id, 'reject')}>Reject</Button>
      </>
    );

    let panel: ComponentChildren = null;
    if (open === 'approve') {
      panel = (
        <div class="submission-panel" id={panelId}>
          <p>
            Approve {s.name}? It joins the next release and is published under @{s.ownerUsername} when that release is merged.
            {collision && (
              <span class="submissions-queue__warn">
                {' '}
                <CollisionNote base={base} collision={collision} />
              </span>
            )}
          </p>
          <div class="submission-panel__actions">
            <Button variant="primary" onClick={() => decided(provider.approve(s.id), `Approved ${s.name}. It joins the next release.`)}>
              Approve
            </Button>
            <Button onClick={() => setBox(undefined)}>Cancel</Button>
          </div>
        </div>
      );
    } else if (open === 'thread' || open === 'comment') {
      panel = (
        <div class="submission-panel" id={panelId}>
          <SubmissionThread submissions={submissions} events={events} userEntryId={s.userEntryId} ownerId={s.ownerId} now={now} />
          {open === 'comment' && (
            <CommentBox
              username={s.ownerUsername}
              onCancel={() => setBox(undefined)}
              onSend={(body, needsChanges) => decided(provider.comment(s.id, body, needsChanges), needsChanges ? `Sent back to @${s.ownerUsername} for changes` : 'Comment added')}
            />
          )}
        </div>
      );
    } else if (open === 'reject') {
      panel = <RejectBox id={panelId} username={s.ownerUsername} onCancel={() => setBox(undefined)} onReject={(reason) => decided(provider.reject(s.id, reason), `Rejected ${s.name}`)} />;
    }

    return (
      <EntryRow
        key={s.id}
        variant="ledger"
        onOpen={() => setViewing(s)}
        name={s.name}
        type={s.type}
        line={line}
        status={
          <Tag variant="badge" class="status-tag" data-status={s.kind === 'unpublish' && s.status === 'approved' ? 'unpublishing' : s.status}>
            {s.kind === 'unpublish' && s.status === 'approved' ? 'Unpublishing' : QUEUE_STATUS_LABELS[s.status]}
          </Tag>
        }
        actions={actions}
      >
        {panel}
      </EntryRow>
    );
  };

  return (
    <div class="submissions-queue">
      <div class="submissions-queue__filters">
        <Segmented
          label="Status"
          class="submissions-queue__filter-wide"
          value={filter}
          onChange={setFilter}
          options={QUEUE_FILTERS.map((f) => ({ value: f, children: <>{QUEUE_LABELS[f]} <Count value={counts[f]} variant="plain" hint="submissions" /></> }))}
        />
        <select class="submissions-queue__filter-narrow" aria-label="Status" value={filter} onChange={(e) => setFilter(e.currentTarget.value as QueueFilter)}>
          {QUEUE_FILTERS.map((f) => (
            <option key={f} value={f}>
              {QUEUE_LABELS[f]} ({counts[f]})
            </option>
          ))}
        </select>
        <select aria-label="User" value={owner} onChange={(e) => setOwner(e.currentTarget.value)}>
          <option value="">All users</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
        <select aria-label="Type" value={type} onChange={(e) => setType(e.currentTarget.value)}>
          <option value="">All types</option>
          {types.map((s) => (
            <option key={s.type} value={s.type}>
              {label(s)}
            </option>
          ))}
        </select>
      </div>
      {rows.length > 0 ? (
        <ul class="user-library__ledger submissions-queue__list">{rows.map(row)}</ul>
      ) : !releaseEmpty && (
        <p class="moderation__empty" role="status">{filter === 'pending' && !owner && !type ? 'Queue is clear.' : 'Nothing here with these filters.'}</p>
      )}
      {bottom}
      <SubmissionView
        base={base}
        submission={viewing}
        submissions={submissions}
        onClose={() => setViewing(undefined)}
        returnFocus={boxFocus}
        registry={registry}
        notice={viewingCollision && (
          <p class="submissions-queue__warn" role="status">
            <CollisionNote base={base} collision={viewingCollision} />
          </p>
        )}
        foot={viewing && viewingDecidable && (
          <div class="submission-view__foot">
            <Button variant="primary" disabled={decideBlock(user, viewing, 'approve') !== null} onClick={() => fromDrawer(viewing, 'approve')}>
              {viewing.status === 'changes_requested' ? 'Waiting on the author' : 'Approve'}
            </Button>
            <Button onClick={() => fromDrawer(viewing, 'comment')}>Comment</Button>
            <Button onClick={() => fromDrawer(viewing, 'reject')}>Reject</Button>
          </div>
        )}
      />
    </div>
  );
}

/** A moderator's comment, with "Needs changes before approval" ticked by default. */
function CommentBox({ username, onCancel, onSend }: { username: string; onCancel: () => void; onSend: (body: string, needsChanges: boolean) => void }) {
  const [text, setText] = useState('');
  const [needs, setNeeds] = useState(true);
  return (
    <div class="submission-panel__reply">
      <textarea aria-label={`Comment to @${username}`} placeholder={`Comment to @${username}`} value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <div class="submission-panel__actions">
        <span class="submission-panel__check">
          <Checkbox id={`needs-changes-${username}`} checked={needs} onChange={setNeeds}>
            Needs changes before approval
          </Checkbox>
        </span>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" disabled={textProblem(text) !== null} onClick={() => onSend(text, needs)}>
          Send
        </Button>
      </div>
    </div>
  );
}

/** A rejection's reason, required; the chips fill it in. */
function RejectBox({ id, username, onCancel, onReject }: { id: string; username: string; onCancel: () => void; onReject: (reason: string) => void }) {
  const [text, setText] = useState('');
  const field = `${id}-reason`;
  return (
    <div class="submission-panel" id={id}>
      <label for={field}>Reason, shown to @{username}</label>
      <ul class="submissions-queue__chips">
        {REJECT_REASONS.map((reason) => (
          <li key={reason}>
            <Chip as="toggle" tone="neutral" onPress={() => setText(`${reason}.`)}>
              {reason}
            </Chip>
          </li>
        ))}
      </ul>
      <textarea id={field} placeholder="Why this can't be published" value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <div class="submission-panel__actions">
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" onClick={() => (textProblem(text) === null ? onReject(text) : document.getElementById(field)?.focus())}>
          Reject
        </Button>
      </div>
    </div>
  );
}

/** Names what a new entry collides with: the library entry, linked, or the other submission and its author. */
export function CollisionNote({ base, collision }: { base: string; collision: Collision }) {
  return collision.kind === 'library' ? (
    <>
      Name collision with <a href={`${base}${typePath(collision.record.ruleset, collision.record.type)}${collision.record.id}/`}>{collision.record.name}</a> in the
      Library.
    </>
  ) : (
    <>
      Name collision with {collision.submission.name}, submitted by @{collision.submission.ownerUsername}.
    </>
  );
}
