// The default submissions adapter: one browser-wide store in local storage, shared by every profile and the guest, as the
// reviews are (docs/site/user-library.md#submissions), so a demo moderator sees a demo author's submission. It doesn't use
// `scopedKey`. With storage blocked, submissions last only for the page.
import { AUTH_EVENT, getAuthProvider } from '#site/lib/auth/provider.ts';
import { browserStorage } from '#site/lib/auth/scoped-storage.ts';
import type { StorageBackend, UserProfile } from '#site/lib/auth/types.ts';
import { createLocalUserLibraryProvider, freeEntryId, renamed } from '#site/lib/user-library/local-provider.ts';
import { getUserLibraryProvider, type UserLibraryProvider } from '#site/lib/user-library/provider.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { userEntryKey, type Slot, type UserEntry } from '#site/lib/user-library/types.ts';
import { SUBMISSIONS_EVENT, type ReleaseResult, type SubmissionErrorCode, type SubmissionResult, type SubmissionsProvider, type SubmitInput } from './provider.ts';
import { decideBlock, releaseBlock, submitBlock, textProblem, unpublishBlock, type Decision } from './rules.ts';
import { isOf, latestSubmission, refOf } from './status.ts';
import {
  LIBRARY_ACTOR,
  parseEvent,
  parseRelease,
  parseSubmission,
  type Release,
  type Submission,
  type SubmissionEvent,
  type SubmissionEventKind,
  type SubmissionStatus,
} from './types.ts';

/** The local storage key the shared submissions are kept under. */
export const SUBMISSIONS_STORAGE_KEY = 'ttrpg-library:submissions';

export interface LocalSubmissionsOptions {
  /** Storage to use; `window.localStorage` when omitted, nothing when it is blocked. */
  store?: StorageBackend | null;
  /** The signed-in profile; the active auth provider's session when omitted. */
  currentUser?: () => UserProfile | null;
  /** The signed-in profile's user library; the active one when omitted. */
  userLibrary?: () => UserLibraryProvider;
  /** Any profile's user library, for a release to mark its entries published; a local adapter on that profile's partition when omitted. */
  userLibraryFor?: (ownerId: string) => UserLibraryProvider;
  now?: () => Date;
}

interface Stored {
  submissions: Submission[];
  events: SubmissionEvent[];
  releases?: Release[];
}

function parseStored(raw: string | null): Stored {
  if (raw === null) return { submissions: [], events: [], releases: [] };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { submissions: [], events: [], releases: [] };
  }
  const v = (typeof value === 'object' && value !== null ? value : {}) as { submissions?: unknown; events?: unknown; releases?: unknown };
  const submissions = Array.isArray(v.submissions) ? v.submissions.map(parseSubmission).filter((s): s is Submission => s !== null) : [];
  const ids = new Set(submissions.map((s) => s.id));
  const events = Array.isArray(v.events) ? v.events.map(parseEvent).filter((e): e is SubmissionEvent => e !== null && ids.has(e.submissionId)) : [];
  const releases = Array.isArray(v.releases) ? v.releases.map(parseRelease).filter((r): r is Release => r !== null) : [];
  return { submissions, events, releases };
}

const nextNumber = (ids: readonly string[], prefix: string): number =>
  ids.reduce((max, id) => Math.max(max, Number(new RegExp(`^${prefix}-(\\d+)$`).exec(id)?.[1] ?? 0)), 0) + 1;

/** Statuses a submission is in review with: a new entry's id can't be taken while another submission holds it in one. */
const HOLDS_ID: readonly SubmissionStatus[] = ['pending', 'changes_requested', 'approved'];

export function createLocalSubmissionsProvider(options: LocalSubmissionsOptions = {}): SubmissionsProvider {
  const store = (): StorageBackend | null => (options.store !== undefined ? options.store : browserStorage());
  const user = options.currentUser ?? (() => getAuthProvider().getSessionSync()?.user ?? null);
  const library = options.userLibrary ?? getUserLibraryProvider;
  const libraryFor =
    options.userLibraryFor ??
    ((ownerId: string): UserLibraryProvider =>
      ownerId === user()?.id ? library() : createLocalUserLibraryProvider({ store: options.store, scope: () => ({ kind: 'user', userId: ownerId }) }));
  const now = options.now ?? (() => new Date());
  let cache: Stored | null = null;
  const listeners = new Set<() => void>();

  function write(next: Stored): void {
    next = { ...next, releases: next.releases ?? cache?.releases ?? [] };
    cache = next;
    try {
      store()?.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage is blocked: the submissions last only for the page.
    }
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(SUBMISSIONS_EVENT));
    listeners.forEach((l) => l());
  }

  function read(): Stored {
    const s = store();
    if (s) {
      try {
        cache = parseStored(s.getItem(SUBMISSIONS_STORAGE_KEY));
        return cache;
      } catch {
        // Storage is blocked: fall through to the page's copy.
      }
    }
    cache ??= { submissions: [], events: [], releases: [] };
    return cache;
  }

  const fail = (code: SubmissionErrorCode): SubmissionResult => ({ ok: false, code });

  function event(all: Stored, submission: Submission, kind: SubmissionEventKind, actor: UserProfile, body?: string): SubmissionEvent {
    return {
      id: `ev-${nextNumber(all.events.map((e) => e.id), 'ev')}`,
      submissionId: submission.id,
      actorId: actor.id,
      actorName: actor.username,
      kind,
      ...(body !== undefined && { body }),
      at: now().toISOString(),
    };
  }

  function newSubmission(all: Stored, record: UserEntry, owner: UserProfile, fields: Pick<Submission, 'kind' | 'entry' | 'status' | 'version'>): Submission {
    return {
      id: `sub-${nextNumber(all.submissions.map((s) => s.id), 'sub')}`,
      userEntryId: record.id,
      ownerId: owner.id,
      ownerUsername: owner.username,
      ruleset: record.ruleset,
      type: record.type,
      entryId: record.entryId,
      name: fields.entry.entry.name,
      submittedAt: now().toISOString(),
      ...fields,
    };
  }

  const recordOf = (key: string): UserEntry | undefined => library().getSnapshot().find((r) => r.id === key);

  /**
   * A new entry whose id the library or another submission in review already holds takes the next free id, in the
   * snapshot and the user entry alike, and the entry's earlier submissions follow it. Returns the record under its id, the
   * submissions relinked, and the note the thread logs if it moved; or `rename-failed` when the user library refused.
   */
  async function claimId(record: UserEntry, all: Stored, libraryIds: readonly string[]): Promise<{ record: UserEntry; submissions: Submission[]; note?: string } | 'rename-failed'> {
    const held = new Set(libraryIds);
    for (const s of all.submissions) {
      if (!isOf(s, record) && s.ruleset === record.ruleset && s.type === record.type && HOLDS_ID.includes(s.status)) held.add(s.entryId);
    }
    if (!held.has(record.entryId)) return { record, submissions: all.submissions };
    const mine = Object.fromEntries(library().getSnapshot().map((r) => [r.id, r]));
    const named = Object.fromEntries(all.submissions.filter((s) => s.ownerId === record.ownerId).map((s) => [s.userEntryId, true]));
    const taken: Record<string, true> = Object.fromEntries([...held].map((id) => [userEntryKey({ ...record, id }), true]));
    const id = freeEntryId({ ...mine, ...named, ...taken } as Record<string, UserEntry>, { ...record, id: record.entryId });
    const moved = renamed(record, id);
    const removed = await library().remove(record.id);
    if (!removed.ok) return 'rename-failed';
    const restored = await library().restore(moved);
    if (!restored.ok) {
      await library().restore(record);
      return 'rename-failed';
    }
    // The entry's earlier versions keep their snapshots and follow it to its new key, so its history stays whole.
    const submissions = all.submissions.map((s) => (isOf(s, record) ? { ...s, userEntryId: moved.id } : s));
    // The thread shows the move as "id: <old> → <new>".
    return { record: moved, submissions, note: `id: ${record.entryId} → ${id}` };
  }

  /** The snapshot a submission takes: the slot with every entry's `author` the owner's username and its source `user`. */
  const snapshot = (slot: Slot, owner: UserProfile): Slot => {
    const stamp = (e: Entry): Entry => ({ ...structuredClone(e), author: owner.username, meta: { ...e.meta, source: { kind: 'user' } } });
    return { entry: stamp(slot.entry), components: slot.components.map(stamp) };
  };

  async function sendVersion(previous: Submission, record: UserEntry, owner: UserProfile, slot: Slot, all: Stored, note?: string): Promise<SubmissionResult> {
    const next = newSubmission(all, record, owner, { kind: previous.kind, entry: snapshot(slot, owner), status: 'pending', version: previous.version + 1 });
    // A pending or changes-requested version is replaced; a rejected one keeps its decision.
    const replaced: Submission[] = all.submissions.map((s) => (s.id === previous.id && previous.status !== 'rejected' ? { ...s, status: 'withdrawn' as const } : s));
    const after = { submissions: [...replaced, next], events: all.events };
    write({ ...after, events: [...all.events, event(after, next, 'resubmitted', owner, note)] });
    // The working copy that was sent is checkpointed, so a later send of the saved copy sends the same content.
    if (record.working) await library().save(record.id);
    return { ok: true, submission: next };
  }

  /** Applies a moderator's decision: checks its gate and text, changes the submission, and logs the event, in one write. */
  function decide(id: string, decision: Decision, change: (s: Submission, u: UserProfile) => { submission: Submission; kind: SubmissionEventKind; body?: string } | SubmissionErrorCode): SubmissionResult {
    const all = read();
    const found = all.submissions.find((s) => s.id === id);
    if (!found) return fail('not-found');
    const u = user();
    const blocked = decideBlock(u, found, decision);
    if (blocked) return fail(blocked);
    const result = change(found, u!);
    if (typeof result === 'string') return fail(result);
    write({
      submissions: all.submissions.map((s) => (s.id === id ? result.submission : s)),
      events: [...all.events, event(all, found, result.kind, u!, result.body)],
    });
    return { ok: true, submission: result.submission };
  }

  return {
    getSnapshot: () => [...read().submissions],
    getEvents: () => [...read().events],
    subscribe(listener) {
      listeners.add(listener);
      const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === SUBMISSIONS_STORAGE_KEY) {
          cache = null;
          listener();
        }
      };
      const onAuth = () => listener();
      if (typeof window !== 'undefined') {
        window.addEventListener('storage', onStorage);
        window.addEventListener(AUTH_EVENT, onAuth);
      }
      return () => {
        listeners.delete(listener);
        if (typeof window !== 'undefined') {
          window.removeEventListener('storage', onStorage);
          window.removeEventListener(AUTH_EVENT, onAuth);
        }
      };
    },
    async submit(key, input) {
      const all = read();
      const u = user();
      const found = recordOf(key);
      const blocked = submitBlock(u, found, input.problems, all.submissions, input.policyChecked === true);
      if (blocked) return fail(blocked);
      const previous = latestSubmission(all.submissions, found!);
      const kind = found!.publishedKey !== undefined ? 'update' : 'new';
      const claimed = kind === 'new' ? await claimId(found!, all, input.libraryIds ?? []) : { record: found!, submissions: all.submissions };
      if (claimed === 'rename-failed') return fail(claimed);
      const { record, note } = claimed;
      const submission = newSubmission(all, record, u!, { kind, entry: snapshot(record.saved!, u!), status: 'pending', version: (previous?.version ?? 0) + 1 });
      const after = { submissions: [...claimed.submissions, submission], events: all.events };
      write({ ...after, events: [...all.events, event(after, submission, 'submitted', u!, note)] });
      return { ok: true, submission };
    },
    async resubmit(id, input) {
      const all = read();
      const u = user();
      const found = all.submissions.find((s) => s.id === id);
      if (!found) return fail('not-found');
      if (!u) return fail('guest');
      if (found.ownerId !== u.id) return fail('not-author');
      if (latestSubmission(all.submissions, refOf(found))?.id !== id || !['pending', 'changes_requested', 'rejected'].includes(found.status)) return fail('wrong-status');
      const current = recordOf(found.userEntryId);
      if (!current || !(current.working ?? current.saved)) return fail('no-saved');
      if (input.problems > 0) return fail('problems');
      // A rejected new entry no longer holds its id, so another submission may have taken it since.
      if (found.status === 'rejected' && found.kind === 'new') {
        const claimed = await claimId(current, all, input.libraryIds ?? []);
        if (claimed === 'rename-failed') return fail(claimed);
        const moved = claimed.record;
        const previous = claimed.submissions.find((s) => s.id === found.id)!;
        return sendVersion(previous, moved, u, (moved.working ?? moved.saved)!, { ...all, submissions: claimed.submissions }, claimed.note);
      }
      return sendVersion(found, current, u, (current.working ?? current.saved)!, all);
    },
    async withdraw(id) {
      const all = read();
      const u = user();
      const found = all.submissions.find((s) => s.id === id);
      if (!found) return fail('not-found');
      if (!u) return fail('guest');
      if (found.ownerId !== u.id) return fail('not-author');
      if (found.status !== 'pending') return fail('wrong-status');
      const withdrawn: Submission = { ...found, status: 'withdrawn' };
      write({ submissions: all.submissions.map((s) => (s.id === id ? withdrawn : s)), events: [...all.events, event(all, found, 'withdrawn', u)] });
      return { ok: true, submission: withdrawn };
    },
    async unpublish(key) {
      const all = read();
      const u = user();
      const record = recordOf(key);
      const blocked = unpublishBlock(u, record, all.submissions);
      if (blocked) return fail(blocked);
      const previous = latestSubmission(all.submissions, record!);
      const slot = record!.saved!;
      const submission = newSubmission(all, record!, u!, { kind: 'unpublish', entry: snapshot(slot, u!), status: 'approved', version: (previous?.version ?? 0) + 1 });
      const after = { submissions: [...all.submissions, submission], events: all.events };
      write({ ...after, events: [...all.events, event(after, submission, 'unpublish', u!)] });
      return { ok: true, submission };
    },
    async approve(id) {
      return decide(id, 'approve', (s, u) => ({ submission: { ...s, status: 'approved', decidedBy: u.username, decidedAt: now().toISOString() }, kind: 'approved' }));
    },
    async comment(id, body, needsChanges) {
      return decide(id, 'comment', (s) => {
        const problem = textProblem(body);
        if (problem) return problem;
        return needsChanges
          ? { submission: { ...s, status: 'changes_requested' }, kind: 'changes_requested', body: body.trim() }
          : { submission: s, kind: 'comment', body: body.trim() };
      });
    },
    async reject(id, reason) {
      return decide(id, 'reject', (s, u) => {
        const problem = textProblem(reason);
        if (problem) return problem;
        return { submission: { ...s, status: 'rejected', decidedBy: u.username, decidedAt: now().toISOString() }, kind: 'rejected', body: reason.trim() };
      });
    },
    async startRelease(): Promise<ReleaseResult> {
      const all = read();
      const u = user();
      const releases = all.releases ?? [];
      const blocked = releaseBlock(u, all.submissions, releases);
      if (blocked) return { ok: false, code: blocked };
      const at = now().toISOString();
      const batch = all.submissions.filter((s) => s.status === 'approved');
      const release: Release = {
        id: `rel-${nextNumber(releases.map((r) => r.id), 'rel')}`,
        status: 'published',
        startedBy: u!.username,
        startedAt: at,
        submissionIds: batch.map((s) => s.id),
        mergedAt: at,
      };
      const library = { id: LIBRARY_ACTOR, username: LIBRARY_ACTOR } as UserProfile;
      const done = new Map<string, Submission>();
      let events = all.events;
      for (const s of batch) {
        const unpublish = s.kind === 'unpublish';
        const next: Submission = { ...s, status: unpublish ? 'unpublished' : 'published', releaseId: release.id };
        done.set(s.id, next);
        events = [...events, event({ ...all, events }, s, unpublish ? 'unpublished' : 'published', library)];
        await libraryFor(s.ownerId).markPublished(s.userEntryId, unpublish ? undefined : `${s.ruleset}/${s.type}/${s.entryId}`);
      }
      write({ submissions: all.submissions.map((s) => done.get(s.id) ?? s), events, releases: [...releases, release] });
      return { ok: true, release, submissions: [...done.values()] };
    },
    releases: () => [...(read().releases ?? [])],
    async reply(id, body) {
      const all = read();
      const u = user();
      const found = all.submissions.find((s) => s.id === id);
      if (!found) return fail('not-found');
      if (!u) return fail('guest');
      if (found.ownerId !== u.id) return fail('not-author');
      const problem = textProblem(body);
      if (problem) return fail(problem);
      write({ submissions: all.submissions, events: [...all.events, event(all, found, 'reply', u, body.trim())] });
      return { ok: true, submission: found };
    },
  };
}
