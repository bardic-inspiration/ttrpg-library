// @vitest-environment happy-dom
// The submissions provider contract (docs/site/user-library.md#submissions), run against any adapter `make` builds over a
// user library, and `entryStatus` over every slot and submission combination.
import { describe, expect, it } from 'vitest';
import type { StorageBackend, UserProfile } from '#site/lib/auth/types.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { createLocalSubmissionsProvider } from '#site/lib/submissions/local-provider.ts';
import type { SubmissionsProvider } from '#site/lib/submissions/provider.ts';
import { collision } from '#site/lib/submissions/view.ts';
import { entryStatus, holdsId } from '#site/lib/submissions/status.ts';
import type { Submission } from '#site/lib/submissions/types.ts';
import { createLocalUserLibraryProvider } from '#site/lib/user-library/local-provider.ts';
import type { UserLibraryProvider } from '#site/lib/user-library/provider.ts';
import type { Slot, UserEntry } from '#site/lib/user-library/types.ts';
import { fixtures } from '../create/helpers.ts';

const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const KEY = 'dnd-5e-2024/creature/troll';
const pip: UserProfile = { id: 'demo-user', username: 'pip', displayName: 'Pip', role: 'user', bio: '', createdAt: '' };
const sable: UserProfile = { id: 'demo-moderator', username: 'sable', displayName: 'Sable', role: 'moderator', bio: '', createdAt: '' };

function memory(): StorageBackend {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}
function ticking(): () => Date {
  let t = Date.parse('2026-01-01T00:00:00Z');
  return () => new Date((t += 60_000));
}
const slot = (name = troll.name, id = 'troll'): Slot => ({ entry: { ...(troll as Entry), id, name }, components: [] });

interface World {
  subs: SubmissionsProvider;
  lib: UserLibraryProvider;
  as: (u: UserProfile | null) => void;
}

/** A user library and a submissions store that read the same signed-in profile and clock. */
function world(): World {
  let who: UserProfile | null = pip;
  const now = ticking();
  let subs: SubmissionsProvider;
  const lib = createLocalUserLibraryProvider({
    store: memory(),
    scope: () => (who ? { kind: 'user', userId: who.id } : { kind: 'guest' }),
    now,
    submissions: () => subs.getSnapshot(),
  });
  subs = createLocalSubmissionsProvider({ store: memory(), currentUser: () => who, userLibrary: () => lib, now });
  return { subs, lib, as: (u) => void (who = u) };
}

async function savedEntry(w: World, name = troll.name, key = KEY): Promise<void> {
  await w.lib.autosave(key, slot(name, key.split('/').pop()));
  await w.lib.save(key);
}
const record = (w: World, key = KEY): UserEntry => w.lib.getSnapshot().find((r) => r.id === key)!;
const statusOf = (w: World, key = KEY) => entryStatus(record(w, key), w.subs.getSnapshot().filter((s) => s.userEntryId === key).sort((a, b) => b.version - a.version)[0]).status;
const kinds = (w: World) => w.subs.getEvents().map((e) => e.kind);
const OK = { problems: 0, policyChecked: true };

describe('submissions provider contract (local adapter)', () => {
  it('submit snapshots the saved slot as pending version 1 and logs it', async () => {
    const w = world();
    await savedEntry(w);
    await w.lib.autosave(KEY, slot('Working copy'));
    const res = await w.subs.submit(KEY, OK);
    expect(res.ok && res.submission).toMatchObject({ userEntryId: KEY, ownerUsername: 'pip', version: 1, kind: 'new', status: 'pending', name: troll.name });
    expect(res.ok && res.submission.entry.entry.name).toBe(troll.name);
    expect(kinds(w)).toEqual(['submitted']);
    expect(statusOf(w)).toBe('pending');
  });

  it('refuses every blocked submit with its code and changes nothing', async () => {
    const w = world();
    await w.lib.autosave(KEY, slot());
    expect(await w.subs.submit(KEY, OK)).toEqual({ ok: false, code: 'no-saved' });
    await w.lib.save(KEY);
    expect(await w.subs.submit(KEY, { problems: 2, policyChecked: true })).toEqual({ ok: false, code: 'problems' });
    expect(await w.subs.submit(KEY, { problems: 0 })).toEqual({ ok: false, code: 'policy' });
    expect(await w.subs.submit('dnd-5e-2024/creature/none', OK)).toEqual({ ok: false, code: 'not-owner' });
    w.as(null);
    expect(await w.subs.submit(KEY, OK)).toEqual({ ok: false, code: 'guest' });
    w.as(pip);
    await w.subs.submit(KEY, OK);
    expect(await w.subs.submit(KEY, OK)).toEqual({ ok: false, code: 'already-pending' });
    expect(w.subs.getSnapshot()).toHaveLength(1);
  });

  it('never changes a snapshot after it is taken; resubmit sends the working copy as version n+1', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    const v1 = first.ok ? first.submission : (undefined as never);
    await w.lib.autosave(KEY, slot('Troll, revised'));
    const second = await w.subs.resubmit(v1.id, { problems: 0 });
    expect(second.ok && second.submission).toMatchObject({ version: 2, status: 'pending' });
    expect(second.ok && second.submission.entry.entry.name).toBe('Troll, revised');
    const old = w.subs.getSnapshot().find((s) => s.id === v1.id)!;
    expect(old.entry).toEqual(v1.entry);
    expect(old.status).toBe('withdrawn');
    expect(kinds(w)).toEqual(['submitted', 'resubmitted']);
    expect(await w.subs.resubmit(v1.id, { problems: 0 })).toEqual({ ok: false, code: 'wrong-status' });
    expect(await w.subs.resubmit(second.ok ? second.submission.id : '', { problems: 1 })).toEqual({ ok: false, code: 'problems' });
  });

  it.each(['pending', 'changes_requested', 'rejected'] as const)('resubmit (%s) checkpoints the copy it sent, so later sends use it', async (status) => {
    const w = world();
    await savedEntry(w, 'Version one');
    const first = await w.subs.submit(KEY.replace('troll', 'version-one'), OK);
    const id = first.ok ? first.submission.id : '';
    const key = first.ok ? first.submission.userEntryId : '';
    w.as(sable);
    if (status === 'changes_requested') await w.subs.comment(id, 'Change it.', true);
    if (status === 'rejected') await w.subs.reject(id, 'No.');
    w.as(pip);
    await w.lib.autosave(key, slot('Version two', 'version-one'));
    // A rejected entry whose id the library has taken since is renamed on the way.
    const second = await w.subs.resubmit(id, { problems: 0, libraryIds: status === 'rejected' ? ['version-one'] : [] });
    const sent = second.ok ? second.submission : (undefined as never);
    expect(sent.userEntryId).toBe(status === 'rejected' ? `${key}-2` : key);
    const kept = record(w, sent.userEntryId);
    expect(kept.saved!.entry.name).toBe('Version two');
    expect(kept.working).toBeNull();
    await w.subs.withdraw(sent.id);
    const again = await w.subs.submit(sent.userEntryId, OK);
    expect(again.ok && again.submission.entry).toEqual(sent.entry);
  });

  it('a refused resubmit leaves both copies alone', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    await w.lib.autosave(KEY, slot('Working copy'));
    const before = record(w);
    await w.subs.resubmit(first.ok ? first.submission.id : '', { problems: 1 });
    expect(record(w)).toEqual(before);
  });

  it('submit again after a rejection starts the next version and keeps the rejected one', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    const id = first.ok ? first.submission.id : '';
    // A rejection as the moderator's side writes it.
    const raw = w.subs.getSnapshot().map((s): Submission => (s.id === id ? { ...s, status: 'rejected', decidedBy: 'sable' } : s));
    const again = await rejectThen(w, raw, id);
    expect(again.ok && again.submission.version).toBe(2);
    expect(w.subs.getSnapshot().find((s) => s.id === id)!.status).toBe('rejected');
  });

  it('withdraw returns a pending entry to Saved, and it can be submitted again', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    const id = first.ok ? first.submission.id : '';
    w.as(sable);
    expect(await w.subs.withdraw(id)).toEqual({ ok: false, code: 'not-author' });
    w.as(pip);
    expect((await w.subs.withdraw(id)).ok).toBe(true);
    expect(statusOf(w)).toBe('saved');
    expect(await w.subs.withdraw(id)).toEqual({ ok: false, code: 'wrong-status' });
    const again = await w.subs.submit(KEY, OK);
    expect(again.ok && again.submission.version).toBe(2);
    expect(kinds(w)).toEqual(['submitted', 'withdrawn', 'submitted']);
  });

  it('unpublish is approved with no moderator, only on a published entry, and an update submits as kind update', async () => {
    const w = world();
    await savedEntry(w);
    expect(await w.subs.unpublish(KEY)).toEqual({ ok: false, code: 'not-published' });
    const before = record(w);
    await w.lib.remove(KEY);
    await w.lib.restore({ ...before, publishedKey: KEY });
    expect(statusOf(w)).toBe('published');
    const update = await w.subs.submit(KEY, OK);
    expect(update.ok && update.submission.kind).toBe('update');
    await w.subs.withdraw(update.ok ? update.submission.id : '');
    expect(statusOf(w)).toBe('published');
    const res = await w.subs.unpublish(KEY);
    expect(res.ok && res.submission).toMatchObject({ kind: 'unpublish', status: 'approved' });
    expect(res.ok && res.submission.decidedBy).toBeUndefined();
    expect(statusOf(w)).toBe('unpublishing');
    expect(kinds(w).at(-1)).toBe('unpublish');
  });

  it('reply adds the owner’s event, and refuses empty or long text and other profiles', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    const id = first.ok ? first.submission.id : '';
    expect(await w.subs.reply(id, '   ')).toEqual({ ok: false, code: 'too-short' });
    expect(await w.subs.reply(id, 'x'.repeat(2001))).toEqual({ ok: false, code: 'too-long' });
    w.as(sable);
    expect(await w.subs.reply(id, 'Hi')).toEqual({ ok: false, code: 'not-author' });
    w.as(pip);
    expect((await w.subs.reply(id, '  Fixed the CR.  ')).ok).toBe(true);
    expect(w.subs.getEvents().at(-1)).toMatchObject({ kind: 'reply', body: 'Fixed the CR.', actorName: 'pip' });
  });

  it('gives a new entry whose id is taken the next free id, in the snapshot and the user entry', async () => {
    const w = world();
    await savedEntry(w);
    const res = await w.subs.submit(KEY, { ...OK, libraryIds: ['troll', 'troll-2'] });
    expect(res.ok && res.submission).toMatchObject({ entryId: 'troll-3', userEntryId: `${KEY}-3` });
    expect(res.ok && res.submission.entry.entry.id).toBe('troll-3');
    expect(w.lib.getSnapshot().map((r) => r.id)).toEqual([`${KEY}-3`]);
    expect(w.subs.getEvents()[0]!.body).toBe('id: troll → troll-3');
  });

  it('approve, comment, and reject change the status and log the decision', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    const id = first.ok ? first.submission.id : '';
    w.as(sable);
    expect((await w.subs.comment(id, 'Nice.', false)).ok).toBe(true);
    expect(w.subs.getSnapshot()[0]!.status).toBe('pending');
    const back = await w.subs.comment(id, ' Lower the CR. ', true);
    expect(back.ok && back.submission.status).toBe('changes_requested');
    expect(await w.subs.approve(id)).toEqual({ ok: false, code: 'waiting-on-author' });
    w.as(pip);
    const v2 = await w.subs.resubmit(id, { problems: 0 });
    const id2 = v2.ok ? v2.submission.id : '';
    w.as(sable);
    const approved = await w.subs.approve(id2);
    expect(approved.ok && approved.submission).toMatchObject({ status: 'approved', decidedBy: 'sable' });
    expect(approved.ok && approved.submission.decidedAt).toBeDefined();
    expect(await w.subs.reject(id2, 'No.')).toEqual({ ok: false, code: 'wrong-status' });
    expect(kinds(w)).toEqual(['submitted', 'comment', 'changes_requested', 'resubmitted', 'approved']);
    expect(w.subs.getEvents()[2]).toMatchObject({ body: 'Lower the CR.', actorName: 'sable' });
  });

  it('reject needs a reason and works on pending and changes requested', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    const id = first.ok ? first.submission.id : '';
    w.as(sable);
    expect(await w.subs.reject(id, '  ')).toEqual({ ok: false, code: 'too-short' });
    expect(await w.subs.comment(id, '', true)).toEqual({ ok: false, code: 'too-short' });
    const res = await w.subs.reject(id, 'Copies SRD or published text.');
    expect(res.ok && res.submission).toMatchObject({ status: 'rejected', decidedBy: 'sable' });
    expect(w.subs.getEvents().at(-1)).toMatchObject({ kind: 'rejected', body: 'Copies SRD or published text.' });
  });

  it('refuses decisions from a user, and a moderator’s on their own; an admin may approve their own', async () => {
    const w = world();
    const archivist: UserProfile = { ...sable, id: 'demo-admin', username: 'archivist', role: 'admin' };
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    const id = first.ok ? first.submission.id : '';
    expect(await w.subs.approve(id)).toEqual({ ok: false, code: 'forbidden' });
    w.as(null);
    expect(await w.subs.reject(id, 'x')).toEqual({ ok: false, code: 'guest' });
    // Sable's own submission.
    w.as(sable);
    await savedEntry(w);
    const own = await w.subs.submit(KEY, OK);
    const ownId = own.ok ? own.submission.id : '';
    expect(await w.subs.approve(ownId)).toEqual({ ok: false, code: 'own-submission' });
    expect(await w.subs.comment(ownId, 'Me', false)).toEqual({ ok: false, code: 'own-submission' });
    w.as(archivist);
    await savedEntry(w);
    const mine = await w.subs.submit(KEY, OK);
    expect((await w.subs.approve(mine.ok ? mine.submission.id : '')).ok).toBe(true);
    expect(w.subs.getSnapshot().find((s) => s.id === ownId)!.status).toBe('pending');
  });

  it('keeps a submitted or published entry from being deleted', async () => {
    const w = world();
    await savedEntry(w);
    await w.subs.submit(KEY, OK);
    expect(await w.lib.remove(KEY)).toEqual({ ok: false, code: 'submitted' });
    expect(w.lib.getSnapshot()).toHaveLength(1);
  });
});

describe('submissions over a published entry, a deleted entry, and a taken id', () => {
  const published = async (w: World) => {
    await savedEntry(w);
    await w.lib.markPublished(KEY, KEY);
  };
  const reject = async (w: World, id: string) => {
    w.as(sable);
    await w.subs.reject(id, 'Copies SRD or published text.');
    w.as(pip);
  };

  it('keeps a published entry whose update was rejected undeletable, and lets its owner unpublish it', async () => {
    const w = world();
    await published(w);
    const update = await w.subs.submit(KEY, OK);
    expect(await w.subs.unpublish(KEY)).toEqual({ ok: false, code: 'in-review' });
    await reject(w, update.ok ? update.submission.id : '');
    expect(statusOf(w)).toBe('rejected');
    expect(await w.lib.remove(KEY)).toEqual({ ok: false, code: 'published' });
    const res = await w.subs.unpublish(KEY);
    expect(res.ok && res.submission.kind).toBe('unpublish');
  });

  it('stamps the owner’s username and a user source on every entry it snapshots', async () => {
    const w = world();
    await savedEntry(w);
    const res = await w.subs.submit(KEY, OK);
    expect(res.ok && res.submission.entry.entry).toMatchObject({ author: 'pip', meta: { source: { kind: 'user' } } });
    expect(record(w).saved!.entry.author).not.toBe('pip');
  });

  it('never gives a new record the key of a deleted entry whose submissions remain', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    await w.subs.withdraw(first.ok ? first.submission.id : '');
    expect((await w.lib.remove(KEY)).ok).toBe(true);
    // A guest draft under the same key moves in under the next free one.
    w.as(null);
    await w.lib.autosave(KEY, slot());
    w.as(pip);
    expect(await w.lib.moveGuestEntries()).toBe(1);
    expect(w.lib.getSnapshot().map((r) => r.id)).toEqual([`${KEY}-2`]);
  });

  it('moves an entry’s earlier submissions with it when its id is taken', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    await w.subs.withdraw(first.ok ? first.submission.id : '');
    const again = await w.subs.submit(KEY, { ...OK, libraryIds: ['troll'] });
    expect(again.ok && again.submission).toMatchObject({ entryId: 'troll-2', version: 2 });
    expect(w.subs.getSnapshot().map((s) => s.userEntryId)).toEqual([`${KEY}-2`, `${KEY}-2`]);
    expect(w.lib.getSnapshot().map((r) => r.id)).toEqual([`${KEY}-2`]);
  });

  it('gives a new entry the next free id when another author’s published entry has it, until that is unpublished', async () => {
    const w = world();
    await savedEntry(w);
    const mine = await w.subs.submit(KEY, OK);
    const archivist: UserProfile = { ...sable, id: 'demo-admin', username: 'archivist', role: 'admin' };
    const release = async () => {
      w.as(archivist);
      expect((await w.subs.startRelease()).ok).toBe(true);
    };
    w.as(archivist);
    await w.subs.approve(mine.ok ? mine.submission.id : '');
    await release();
    w.as(sable);
    await savedEntry(w);
    const second = await w.subs.submit(KEY, OK);
    expect(second.ok && second.submission.entryId).toBe('troll-2');
    expect(holdsId(w.subs.getSnapshot()[0]!, w.subs.getSnapshot())).toBe(true);
    const gone = { ...w.subs.getSnapshot()[0]!, id: 'sub-9', version: 2, kind: 'unpublish', status: 'unpublished' } as Submission;
    expect(holdsId(w.subs.getSnapshot()[0]!, [...w.subs.getSnapshot(), gone])).toBe(false);
    expect(collision({ ...(second.ok ? second.submission : (undefined as never)), entryId: 'troll' }, w.subs.getSnapshot(), [])?.kind).toBe('submission');
  });

  it('carries the forks of an entry whose id is taken to its new key', async () => {
    const w = world();
    await savedEntry(w);
    const fork = await w.lib.fork(KEY);
    await w.subs.submit(KEY, { ...OK, libraryIds: ['troll'] });
    expect(record(w, fork.ok ? fork.entry.id : '').forkOf).toBe(`${KEY}-2`);
  });

  it('checks the id again when a rejected new entry is sent back', async () => {
    const w = world();
    await savedEntry(w);
    const first = await w.subs.submit(KEY, OK);
    await reject(w, first.ok ? first.submission.id : '');
    const back = await w.subs.resubmit(first.ok ? first.submission.id : '', { problems: 0, libraryIds: ['troll'] });
    expect(back.ok && back.submission).toMatchObject({ entryId: 'troll-2', userEntryId: `${KEY}-2`, version: 2 });
    expect(w.subs.getSnapshot().find((s) => s.version === 1)).toMatchObject({ status: 'rejected', userEntryId: `${KEY}-2` });
    expect(w.subs.getEvents().at(-1)).toMatchObject({ kind: 'resubmitted', body: 'id: troll → troll-2' });
  });
});

/** Writes a rejected version straight into the store the adapter reads, then submits again. */
async function rejectThen(w: World, submissions: Submission[], id: string) {
  // The local adapter re-reads storage on every call, so a test can stand in for the moderator by writing it.
  const events = w.subs.getEvents();
  const store = memory();
  store.setItem('ttrpg-library:submissions', JSON.stringify({ submissions, events }));
  const rejected = createLocalSubmissionsProvider({ store, currentUser: () => pip, userLibrary: () => w.lib });
  const res = await rejected.resubmit(id, { problems: 0 });
  Object.assign(w, { subs: rejected });
  return res;
}

describe('entryStatus', () => {
  const base: UserEntry = {
    id: KEY, ownerId: 'demo-user', ruleset: 'dnd-5e-2024', type: 'creature', entryId: 'troll', name: 'Troll',
    working: null, workingAt: null, saved: slot(), savedAt: '2026-01-02', license: 'CC-BY-4.0',
  };
  const sub = (status: Submission['status'], kind: Submission['kind'] = 'new'): Submission => ({
    id: 'sub-1', userEntryId: KEY, ownerId: 'demo-user', ownerUsername: 'pip', ruleset: 'dnd-5e-2024', type: 'creature', entryId: 'troll', name: 'Troll',
    version: 1, kind, entry: slot(), status, submittedAt: '2026-01-03',
  });
  it.each([
    [{ saved: null, savedAt: null, working: slot(), workingAt: '2026-01-01' }, undefined, 'draft', false],
    [{}, undefined, 'saved', false],
    [{ working: slot('New'), workingAt: '2026-01-05' }, undefined, 'saved', true],
    [{}, sub('pending'), 'pending', false],
    [{}, sub('changes_requested'), 'changes_requested', false],
    [{}, sub('approved'), 'approved', false],
    [{}, sub('approved', 'unpublish'), 'unpublishing', false],
    [{}, sub('rejected'), 'rejected', false],
    [{}, sub('withdrawn'), 'saved', false],
    [{ publishedKey: KEY }, sub('published'), 'published', false],
    [{ publishedKey: KEY }, sub('withdrawn', 'update'), 'published', false],
    [{}, sub('unpublished', 'unpublish'), 'saved', false],
  ] as const)('reads %o with %o as %s', (patch, latest, status, unsaved) => {
    expect(entryStatus({ ...base, ...patch } as UserEntry, latest)).toEqual({ status, unsaved });
  });
});
