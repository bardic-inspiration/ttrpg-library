// The Your library page (docs/site/user-library.md#the-page): the active profile's drafts and saved entries. Drafts are
// plain links; entries are a ledger with a status, one primary action, and a ⋯ menu, and a panel under the row for the
// Submit step or the thread. It never edits an entry: Edit opens the create page. The providers enforce every gate.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#site/lib/gallery/config.ts';
import CloseIcon from '#site/icons/Close.tsx';
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { createPath, typePath } from '#site/lib/gallery/library-url.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { getSubmissionsProvider, type SubmissionResult } from '#site/lib/submissions/provider.ts';
import { textProblem } from '#site/lib/submissions/rules.ts';
import { latestSubmission, submissionsOf, type EntryStatus } from '#site/lib/submissions/status.ts';
import type { Submission } from '#site/lib/submissions/types.ts';
import { useSubmissions } from '#site/lib/submissions/use-submissions.ts';
import { getUserLibraryProvider } from '#site/lib/user-library/provider.ts';
import type { UserEntry } from '#site/lib/user-library/types.ts';
import { useUserLibrary } from '#site/lib/user-library/use-user-library.ts';
import {
  ago,
  displayName,
  draftRows,
  FILTER_LABELS,
  filterCounts,
  inFilter,
  LEDGER_FILTERS,
  ledgerRows,
  libraryCounts,
  mostPublished,
  statusIn,
  type LedgerFilter,
} from '#site/lib/user-library/view.ts';
import Button, { LinkButton } from '../shared/Button.tsx';
import { Checkbox, Segmented } from '../shared/Controls.tsx';
import { DisclosureButton } from '../shared/Disclosure.tsx';
import Count from '../shared/Count.tsx';
import EntryRow from '../shared/EntryRow.tsx';
import Facts from '../shared/Facts.tsx';
import PageHero from '../shared/PageHero.tsx';
import Menu, { type MenuItem } from '../shared/Menu.tsx';
import Tag from '../shared/Tag.tsx';
import SubmissionThread, { threadOf } from '../submissions/SubmissionThread.tsx';
import SubmissionView from '../submissions/SubmissionView.tsx';
import { useProblems, type Problems } from './use-problems.ts';
import './user-library.css';
import '../submissions/submissions.css';

export interface UserLibraryPageProps {
  /** Site base URL ending in `/`. */
  base: string;
  /** The registry; the built one when not given (tests). */
  registry?: Registry;
  /** The time "autosaved 4 min ago" counts from; now when not given (tests). */
  now?: Date;
  /** The problem counts; worked out from the page's check bundle when not given (tests). */
  problems?: Problems;
}

/** Every type with a create form, as the New menu lists them. */
export function creatableTypes(registry: Registry): { ruleset: string; type: string; label: string }[] {
  return Object.entries(registry).flatMap(([ruleset, config]) =>
    Object.entries(config.types)
      .filter(([, t]) => typeof t.form === 'string')
      .map(([type, t]) => ({ ruleset, type, label: t.label })),
  );
}

/** Each status's tag. */
export const STATUS_LABELS: Record<Exclude<EntryStatus, 'draft'>, string> = {
  saved: 'Saved',
  pending: 'Pending review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  published: 'Published',
  unpublishing: 'Unpublishing',
  rejected: 'Rejected',
};

/** A panel open under a row: the Submit step, or the thread. */
type Open = { key: string; panel: 'submit' | 'thread' };

export default function UserLibraryPage({ base, registry = registryJson as unknown as Registry, now, problems: given }: UserLibraryPageProps) {
  const { user, ready } = useAuth();
  const records = useUserLibrary();
  const { submissions, events, releases } = useSubmissions();
  const loadedProblems = useProblems(base, records, given === undefined);
  const problems = given ?? loadedProblems;
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [type, setType] = useState('');
  const [open, setOpen] = useState<Open>();
  const [viewing, setViewing] = useState<Submission>();

  if (!ready) return <p class="meta">Loading…</p>;

  const provider = getUserLibraryProvider();
  const subs = getSubmissionsProvider();
  const label = (r: { ruleset: string; type: string }) => registry[r.ruleset]?.types[r.type]?.label ?? r.type;
  const formHref = (r: UserEntry) => `${base}${createPath(r.ruleset, r.type)}?draft=${encodeURIComponent(r.id)}`;
  const at = (iso: string) => ago(iso, now);
  const failed = () => showToast('That could not be done.');

  /** Runs a removal and offers to put the record back, unchanged, for 5 seconds. */
  const removeWithUndo = (record: UserEntry, message: string) =>
    void provider.remove(record.id).then((res) => {
      if (!res.ok) return failed();
      showToast(message, { action: { label: 'Undo', run: () => void provider.restore(record) } });
    });

  /** Records as plain lines: the name, its type and what `when` says of it, and a Delete action. */
  const plainList = (rows: readonly { record: UserEntry; fork: boolean }[], noun: string, when: (record: UserEntry) => string) => (
    <ul class="user-library__drafts">
      {rows.map(({ record, fork }) => (
        <li key={record.id} data-type={record.type} data-fork={fork ? '' : undefined}>
          <span class="entry-row__swatch" aria-hidden="true" />
          <a href={formHref(record)}>{displayName(record)}</a>
          <span class="meta">
            {label(record)} · {when(record)}
          </span>
          <Button variant="ghost" class="user-library__delete" label={`Delete ${noun} ${displayName(record)}`} onClick={() => removeWithUndo(record, `Deleted ${displayName(record)}`)}>
            <CloseIcon />
          </Button>
        </li>
      ))}
    </ul>
  );
  const drafts = draftRows(records);
  const draftList = (
    <>
      <div class="user-library__heading">
        <h2>Drafts</h2>
        <small>autosaved, only you can see them</small>
      </div>
      {drafts.length === 0 ? (
        <p class="user-library__empty">No drafts. Anything you start in a create form appears here.</p>
      ) : (
        plainList(drafts, 'draft', (record) => `autosaved ${at(record.workingAt ?? '')}`)
      )}
    </>
  );

  const entriesHeading = (
    <div class="user-library__heading">
      <h2>Entries</h2>
      <small>saved by you</small>
    </div>
  );

  if (!user) {
    const saved = ledgerRows(records);
    return (
      <div class="user-library">
        <PageHero size="tool" gilt inset eyebrow="Account" name="Your library" />
        <div class="user-library__notice" role="status">
          <p>
            {records.length === 0
              ? 'Sign in to keep a library.'
              : 'Sign in to keep a library. What you’ve made here is in this browser only, and moves into the first profile you sign in to.'}
          </p>
          <Button variant="primary" onClick={(e) => openAuthDialog({ mode: 'signin', trigger: e.currentTarget as HTMLElement })}>
            Sign in
          </Button>
        </div>
        {drafts.length > 0 && draftList}
        {saved.length > 0 && (
          <>
            {entriesHeading}
            {plainList(saved.map((record) => ({ record, fork: false })), 'entry', (record) => (record.working ? 'unsaved changes' : `saved ${at(record.savedAt ?? '')}`))}
          </>
        )}
      </div>
    );
  }

  const entries = ledgerRows(records, submissions, events);
  /** When the release that last published a record was merged, or when that version was approved before releases kept it. */
  const publishedAt = (record: UserEntry): string | undefined => {
    const version = submissionsOf(submissions, record).filter((s) => s.status === 'published').at(-1);
    return (version && releases.find((r) => r.id === version.releaseId)?.mergedAt) ?? version?.decidedAt;
  };
  const types = [...new Map(entries.map((r) => [`${r.ruleset}/${r.type}`, r])).values()];
  const counts = filterCounts(entries, submissions, type);
  const shown = entries.filter((r) => (type === '' || r.type === type) && inFilter(statusIn(r, submissions).status, filter));
  const published = mostPublished(records);
  const newItems: MenuItem[] = creatableTypes(registry).map((t) => ({ label: t.label, onSelect: () => window.location.assign(`${base}${createPath(t.ruleset, t.type)}`) }));
  const toggle = (key: string, panel: Open['panel']) => setOpen(open?.key === key && open.panel === panel ? undefined : { key, panel });
  const after = (run: Promise<SubmissionResult>, message: (s: Submission) => string, undo?: (s: Submission) => void) =>
    void run.then((res) => {
      if (!res.ok) return failed();
      showToast(message(res.submission), undo ? { action: { label: 'Undo', run: () => undo(res.submission) } } : {});
    });

  const row = (record: UserEntry) => {
    const latest = latestSubmission(submissions, record);
    const { status, unsaved } = statusIn(record, submissions);
    const name = displayName(record);
    const savedCount = problems.count(record.saved!);
    const resendSlot = record.working ?? record.saved!;
    const resendCount = problems.count(resendSlot);
    const view = latest ? { label: 'View submitted version', onSelect: () => setViewing(latest) } : undefined;
    const edit = { label: 'Edit', onSelect: () => window.location.assign(formHref(record)) };
    const libraryIds = problems.libraryIds(record.ruleset, record.type);
    const resubmit = () => {
      if (!latest) return;
      after(subs.resubmit(latest.id, { problems: resendCount ?? 1, libraryIds }), () => `Sent ${displayName({ ...record, saved: resendSlot, working: null })} back for review`);
      setOpen(undefined);
    };
    const openSubmit = () => setOpen({ key: record.id, panel: 'submit' });
    const comments = threadOf(submissions, events, record).filter((e) => e.actorId !== record.ownerId && e.body !== undefined).length;
    const panelId = `panel-${record.id.replaceAll('/', '-')}`;
    const panelToggle = (text: string) => (
      <DisclosureButton class="user-library__toggle" controls={panelId} open={open?.key === record.id && open.panel === 'thread'} onToggle={() => toggle(record.id, 'thread')} label={text} />
    );

    /** Submit, or a disabled Submit that names the problems and links the form. */
    const submitButton = (onClick: () => void) =>
      savedCount === undefined ? (
        <Button disabled title="Checking for problems">
          Submit
        </Button>
      ) : savedCount > 0 ? (
        <Button disabled title={`${savedCount} ${savedCount === 1 ? 'problem' : 'problems'}`}>
          Submit
        </Button>
      ) : (
        <Button variant="primary" onClick={onClick}>
          Submit
        </Button>
      );

    const discard: MenuItem = {
      label: 'Discard changes',
      onSelect: () =>
        void provider.discard(record.id).then((res) => {
          if (!res.ok) return failed();
          showToast(`Discarded changes to ${name}`, { action: { label: 'Undo', run: () => void provider.autosave(record.id, record.working!) } });
        }),
    };
    const unpublishItem: MenuItem = {
      label: 'Unpublish',
      onSelect: () => after(subs.unpublish(record.id), () => `Unpublished ${name}. It leaves the Library in the next release.`),
    };
    const line: ComponentChildren[] = [<span key="type">{label(record)}</span>];
    let primary: ComponentChildren = null;
    let items: MenuItem[] = [];
    if (status === 'saved' && unsaved) {
      line.push(<span key="warn" class="user-library__warn">Unsaved changes</span>);
      primary = <LinkButton href={formHref(record)}>Edit</LinkButton>;
      items = [discard, ...(savedCount === 0 ? [{ label: 'Submit last saved', onSelect: openSubmit }] : [])];
    } else if (status === 'saved') {
      line.push(<span key="when">saved {at(record.savedAt ?? '')}</span>);
      primary = submitButton(openSubmit);
      items = [edit, { label: 'Make a copy', onSelect: () => void provider.fork(record.id).then((res) => (res.ok ? showToast(`Made a copy of ${name}`) : failed())) }, { label: 'Delete', onSelect: () => removeWithUndo(record, `Deleted ${name}`) }];
    } else if (status === 'pending' && latest) {
      line.push(<span key="when">v{latest.version} submitted {at(latest.submittedAt)}</span>);
      primary = (
        <Button
          onClick={() =>
            after(subs.withdraw(latest.id), () => `Withdrew ${name}. It's back to Saved.`, () =>
              void subs.submit(record.id, { problems: savedCount ?? 1, policyChecked: true, libraryIds }),
            )
          }
        >
          Withdraw
        </Button>
      );
      items = view ? [view] : [];
    } else if (status === 'changes_requested' && latest) {
      line.push(<span key="comments">{panelToggle(`${comments} ${comments === 1 ? 'comment' : 'comments'}`)}</span>);
      primary = (
        <Button variant="primary" onClick={resubmit} disabled={resendCount !== 0} title={resendCount ? `${resendCount} problems` : undefined}>
          Resubmit
        </Button>
      );
      items = [edit, ...(view ? [view] : [])];
    } else if (status === 'approved') {
      line.push(<span key="note">In the next release; it appears in the Library once that release is merged</span>);
      items = view ? [view] : [];
    } else if (status === 'published') {
      const releasedAt = publishedAt(record);
      if (releasedAt) line.push(<span key="when">published {at(releasedAt)}</span>);
      primary =
        problems.libraryReady && !libraryIds.includes(record.entryId) ? (
          <span class="meta">Not in this build yet</span>
        ) : (
          <LinkButton href={`${base}${typePath(record.ruleset, record.type)}${record.entryId}/`}>View</LinkButton>
        );
      items = [
        edit,
        ...(savedCount === 0 ? [{ label: 'Submit an update', onSelect: openSubmit }] : []),
        unpublishItem,
      ];
    } else if (status === 'unpublishing') {
      line.push(<span key="note">Leaves the Library in the next release, and stays here as Saved</span>);
    } else if (status === 'rejected') {
      line.push(<span key="reason">{panelToggle('Reason')}</span>);
      primary = (
        <Button onClick={resubmit} disabled={resendCount !== 0} title={resendCount ? `${resendCount} problems` : undefined}>
          Submit again
        </Button>
      );
      // A rejected update leaves the live entry in the Library: it unpublishes, never deletes.
      items = record.publishedKey !== undefined ? [unpublishItem] : [{ label: 'Delete', onSelect: () => removeWithUndo(record, `Deleted ${name}`) }];
    }
    // A moderator's note leaves the status as it was, so any row with one opens the thread.
    if (comments > 0 && status !== 'changes_requested' && status !== 'rejected') {
      line.push(<span key="comments">{panelToggle(`${comments} ${comments === 1 ? 'comment' : 'comments'}`)}</span>);
    }
    // Unsaved changes is a flag on any saved entry, not a state: every status shows it, with Discard changes.
    if (unsaved && status !== 'saved') {
      line.push(<span key="warn" class="user-library__warn">Unsaved changes</span>);
      items = [...items, discard];
    }
    if (savedCount !== undefined && savedCount > 0 && (status === 'saved' || status === 'published')) {
      line.push(
        <a key="problems" class="user-library__warn" href={formHref(record)}>
          {savedCount} {savedCount === 1 ? 'problem' : 'problems'}
        </a>,
      );
    }

    const panel =
      open?.key === record.id && open.panel === 'submit' ? (
        <SubmitPanel
          name={name}
          base={base}
          onCancel={() => setOpen(undefined)}
          onSubmit={() => {
            after(subs.submit(record.id, { problems: savedCount ?? 1, policyChecked: true, libraryIds }), () => `Submitted ${name} for review`);
            setOpen(undefined);
          }}
        />
      ) : open?.key === record.id && open.panel === 'thread' && latest ? (
        <div class="submission-panel" id={panelId}>
          <SubmissionThread submissions={submissions} events={events} userEntryId={record.id} ownerId={record.ownerId} now={now} />
          {status === 'changes_requested' && <ReplyBox id={latest.id} next={latest.version + 1} />}
        </div>
      ) : null;

    return (
      <EntryRow
        key={record.id}
        variant="ledger"
        href={formHref(record)}
        name={name}
        type={record.type}
        line={line}
        status={
          <Tag variant="badge" class="status-tag" data-status={status}>
            {STATUS_LABELS[status as keyof typeof STATUS_LABELS]}
          </Tag>
        }
        actions={
          <>
            {primary}
            {items.length > 0 && (
              <Menu id={`more-${record.id.replaceAll('/', '-')}`} label={`More for ${name}`} class="menu user-library__more" trigger={<span aria-hidden="true">⋯</span>} items={items} />
            )}
          </>
        }
      >
        {panel}
      </EntryRow>
    );
  };

  const totals = libraryCounts(records);
  return (
    <div class="user-library">
      <PageHero
        size="tool"
        gilt
        inset
        eyebrow="Account"
        name="Your library"
        summary={published && <a href={`${base}${typePath(published.ruleset, published.type)}?f.author=${encodeURIComponent(user.username)}`}>Your published entries in the Library →</a>}
        corner={<Menu id="user-library-new" label="New" buttonClass="button button--primary" items={newItems} />}
        footer={<Facts layout="tiles" class="user-library__counts" lines={[{ label: 'Drafts', value: String(totals.drafts) }, { label: 'Entries', value: String(totals.entries) }, { label: 'Published', value: String(totals.published) }]} />}
      />
      {draftList}
      <div class="user-library__heading-row">
        {entriesHeading}
        <div class="user-library__filters">
          <Segmented
            label="Show"
            class="user-library__filter-wide"
            value={filter}
            onChange={setFilter}
            options={LEDGER_FILTERS.map((f) => ({ value: f, children: <>{FILTER_LABELS[f]} <Count value={counts[f]} variant="plain" hint="entries" /></> }))}
          />
          <select class="user-library__filter-narrow" aria-label="Show" value={filter} onChange={(e) => setFilter(e.currentTarget.value as LedgerFilter)}>
            {LEDGER_FILTERS.map((f) => (
              <option key={f} value={f}>
                {FILTER_LABELS[f]} ({counts[f]})
              </option>
            ))}
          </select>
          <select aria-label="Type" value={type} onChange={(e) => setType(e.currentTarget.value)}>
            <option value="">All types</option>
            {types.map((r) => (
              <option key={r.type} value={r.type}>
                {label(r)}
              </option>
            ))}
          </select>
        </div>
      </div>
      {shown.length === 0 ? (
        <p class="user-library__empty" role="status">{entries.length === 0 ? 'No saved entries yet.' : 'Nothing here with these filters.'}</p>
      ) : (
        <ul class="user-library__ledger">{shown.map(row)}</ul>
      )}
      <SubmissionView base={base} submission={viewing} submissions={submissions} onClose={() => setViewing(undefined)} registry={registry} />
    </div>
  );
}

/** The Submit step under a row: one line linking the content policy and its checkbox, which must be ticked. */
function SubmitPanel({ name, base, onCancel, onSubmit }: { name: string; base: string; onCancel: () => void; onSubmit: () => void }) {
  const [checked, setChecked] = useState(false);
  const id = `submit-policy-${name.replace(/\W+/g, '-')}`;
  return (
    <div class="submission-panel">
      <p>
        Submitting sends <strong>{name}</strong> to the moderators. Content on the site follows the <a href={`${base}content-policy/`}>content policy</a>.
      </p>
      <div class="submission-panel__actions">
        <span class="submission-panel__check">
          <Checkbox id={id} checked={checked} onChange={setChecked}>
            I've read the content policy
          </Checkbox>
        </span>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" onClick={() => (checked ? onSubmit() : document.getElementById(id)?.focus())}>
          Submit
        </Button>
      </div>
    </div>
  );
}

/** The author's reply box under a Changes requested row. */
function ReplyBox({ id, next }: { id: string; next: number }) {
  const [text, setText] = useState('');
  const send = () =>
    void getSubmissionsProvider()
      .reply(id, text)
      .then((res) => {
        if (!res.ok) return showToast('That could not be sent.');
        setText('');
        showToast('Reply sent');
      });
  return (
    <div class="submission-panel__reply">
      <textarea aria-label="Reply to the moderator" placeholder="Reply to the moderator" value={text} onInput={(e) => setText(e.currentTarget.value)} />
      <div class="submission-panel__actions">
        <Button onClick={send} disabled={textProblem(text) !== null}>
          Reply
        </Button>
        <span class="meta">Edit the entry, then Resubmit to send version {next}.</span>
      </div>
    </div>
  );
}
