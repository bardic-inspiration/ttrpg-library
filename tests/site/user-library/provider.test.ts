// @vitest-environment happy-dom
// The user-library provider contract (docs/site/user-library.md#the-provider). The contract cases run against any adapter
// made by `make`, so a hosted adapter can run them too; the local adapter's partitioning, fallback, and migration follow.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import type { PartitionScope } from '#site/lib/auth/scoped-storage.ts';
import type { StorageBackend } from '#site/lib/auth/types.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { entryStatus } from '#site/lib/submissions/status.ts';
import { movedMessage, watchGuestMove } from '#site/lib/user-library/guest-move.ts';
import { createLocalUserLibraryProvider, LEGACY_DRAFTS_KEY, userLibraryStorageKey } from '#site/lib/user-library/local-provider.ts';
import { getUserLibraryProvider, resetUserLibraryProvider, type UserLibraryProvider } from '#site/lib/user-library/provider.ts';
import { SITE_CONTENT_LICENSE, type Slot } from '#site/lib/user-library/types.ts';
import { showToast, TOAST_ID } from '#site/lib/shared/toast.ts';
import { fixtures } from '../create/helpers.ts';

const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const slot = (entry: Entry, name = entry.name): Slot => ({ entry: { ...entry, name }, components: [] });
const BASE = 'dnd-5e-2024/creature/';
const KEY = `${BASE}troll`;

function memory(): StorageBackend & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

/** A clock that moves a minute on each read, so every write has its own time. */
function ticking(): () => Date {
  let t = Date.parse('2026-01-01T00:00:00Z');
  return () => new Date((t += 60_000));
}

function contract(make: () => UserLibraryProvider) {
  it('autosave creates a draft with a working copy and the site license', async () => {
    const p = make();
    const result = await p.autosave(KEY, slot(troll));
    expect(result.ok).toBe(true);
    const [record] = p.getSnapshot();
    expect(record).toMatchObject({ id: KEY, entryId: 'troll', saved: null, savedAt: null, license: SITE_CONTENT_LICENSE });
    expect(record!.working!.entry.name).toBe(troll.name);
    expect(entryStatus(record!)).toEqual({ status: 'draft', unsaved: false });
  });

  it('save moves the working copy into the saved slot and clears it; a newer working copy reads unsaved', async () => {
    const p = make();
    await p.autosave(KEY, slot(troll));
    const saved = await p.save(KEY);
    expect(saved.ok && saved.entry.working).toBeNull();
    let record = p.getSnapshot()[0]!;
    expect(record.saved!.entry.name).toBe(troll.name);
    expect(entryStatus(record)).toEqual({ status: 'saved', unsaved: false });
    await p.autosave(KEY, slot(troll, 'Troll King'));
    record = p.getSnapshot()[0]!;
    expect(record.name).toBe('Troll King');
    expect(record.saved!.entry.name).toBe(troll.name);
    expect(entryStatus(record)).toEqual({ status: 'saved', unsaved: true });
  });

  it('the first save fixes the id from the name the draft has by then', async () => {
    const p = make();
    await p.autosave(`${BASE}zug`, slot({ ...troll, id: 'zug' }, 'Zug'));
    await p.autosave(`${BASE}zug`, slot({ ...troll, id: 'zug' }, 'Zugrat Raider'));
    const saved = await p.save(`${BASE}zug`);
    expect(saved.ok && saved.entry).toMatchObject({ id: `${BASE}zugrat-raider`, entryId: 'zugrat-raider', working: null });
    expect(p.getSnapshot().map((r) => r.id)).toEqual([`${BASE}zugrat-raider`]);
    expect(p.getSnapshot()[0]!.saved!.entry.id).toBe('zugrat-raider');
    // A later rename and save keeps the id, and writes the same record.
    await p.autosave(`${BASE}zugrat-raider`, slot({ ...troll, id: 'zugrat-raider' }, 'Zugrat Chief'));
    await p.save(`${BASE}zugrat-raider`);
    expect(p.getSnapshot().map((r) => [r.id, r.name])).toEqual([[`${BASE}zugrat-raider`, 'Zugrat Chief']]);
  });

  it('a first save whose name’s id is taken gets -2, and forks of the draft follow it', async () => {
    const p = make();
    await p.autosave(`${BASE}zugrat`, slot({ ...troll, id: 'zugrat' }, 'Zugrat'));
    await p.autosave(`${BASE}zug`, slot({ ...troll, id: 'zug' }, 'Zugrat'));
    await p.fork(`${BASE}zug`);
    await p.save(`${BASE}zug`);
    const records = new Map(p.getSnapshot().map((r) => [r.id, r]));
    expect([...records.keys()].sort()).toEqual([`${BASE}zug-fork`, `${BASE}zugrat`, `${BASE}zugrat-2`]);
    expect(records.get(`${BASE}zug-fork`)!.forkOf).toBe(`${BASE}zugrat-2`);
  });

  it('a first save keeps the id of a fork, a published record, and a name too short for one', async () => {
    const p = make();
    await p.autosave(KEY, slot(troll));
    await p.fork(KEY);
    await p.autosave(`${KEY}-fork`, slot({ ...troll, id: 'troll-fork' }, 'Another name'));
    await p.save(`${KEY}-fork`);
    await p.autosave(`${BASE}live`, slot({ ...troll, id: 'live' }, 'Another name'));
    await p.markPublished(`${BASE}live`, `${BASE}live`);
    await p.save(`${BASE}live`);
    await p.autosave(`${BASE}short`, slot({ ...troll, id: 'short' }, 'Zz'));
    await p.save(`${BASE}short`);
    expect(p.getSnapshot().map((r) => r.id).sort()).toEqual([`${BASE}live`, `${BASE}short`, KEY, `${KEY}-fork`]);
  });

  it('save with nothing to save changes nothing', async () => {
    const p = make();
    await p.autosave(KEY, slot(troll));
    await p.save(KEY);
    const before = p.getSnapshot();
    expect(await p.save(KEY)).toEqual({ ok: false, code: 'nothing-to-save' });
    expect(await p.save('dnd-5e-2024/creature/none')).toEqual({ ok: false, code: 'not-found' });
    expect(p.getSnapshot()).toEqual(before);
  });

  it('refuses a key that is not <ruleset>/<type>/<id> or that disagrees with the entry', async () => {
    const p = make();
    expect(await p.autosave('troll', slot(troll))).toEqual({ ok: false, code: 'bad-key' });
    expect(await p.autosave('dnd-5e-2024/spell/troll', slot(troll))).toEqual({ ok: false, code: 'bad-key' });
    expect(p.getSnapshot()).toEqual([]);
  });

  it('discard drops a saved entry’s working copy, and removes a draft', async () => {
    const p = make();
    await p.autosave(KEY, slot(troll));
    await p.save(KEY);
    await p.autosave(KEY, slot(troll, 'Troll King'));
    await p.discard(KEY);
    expect(p.getSnapshot()[0]).toMatchObject({ name: troll.name, working: null });
    await p.autosave('dnd-5e-2024/creature/other', slot({ ...troll, id: 'other' }));
    await p.discard('dnd-5e-2024/creature/other');
    expect(p.getSnapshot().map((r) => r.id)).toEqual([KEY]);
  });

  it('fork copies the current slot to <id>-fork, -fork-2, … linked by forkOf', async () => {
    const p = make();
    await p.autosave(KEY, slot(troll));
    await p.save(KEY);
    await p.autosave(KEY, slot(troll, 'Troll King'));
    const first = await p.fork(KEY);
    const second = await p.fork(KEY);
    expect(first.ok && first.entry).toMatchObject({ id: `${KEY}-fork`, forkOf: KEY, saved: null });
    expect(first.ok && first.entry.working!.entry).toMatchObject({ id: 'troll-fork', name: 'Troll King' });
    expect(second.ok && second.entry.id).toBe(`${KEY}-fork-2`);
    const third = await p.fork(`${KEY}-fork`);
    expect(third.ok && third.entry.id).toBe(`${KEY}-fork-3`);
    expect(await p.fork('dnd-5e-2024/creature/none')).toEqual({ ok: false, code: 'not-found' });
  });

  it('remove deletes the record, and ids never replace another record', async () => {
    const p = make();
    await p.autosave(KEY, slot(troll));
    await p.fork(KEY);
    await p.fork(KEY);
    expect(new Set(p.getSnapshot().map((r) => r.id)).size).toBe(3);
    expect((await p.remove(KEY)).ok).toBe(true);
    expect(await p.remove(KEY)).toEqual({ ok: false, code: 'not-found' });
    expect(p.getSnapshot().map((r) => r.id).sort()).toEqual([`${KEY}-fork`, `${KEY}-fork-2`]);
  });

  it('restore puts a record back exactly as it was, and refuses a key in use', async () => {
    const p = make();
    await p.autosave(KEY, slot(troll));
    await p.save(KEY);
    const [record] = p.getSnapshot();
    await p.remove(KEY);
    expect(await p.restore(record!)).toEqual({ ok: true, entry: record });
    expect(p.getSnapshot()).toEqual([record]);
    expect(await p.restore(record!)).toEqual({ ok: false, code: 'taken' });
  });

  it('tells subscribers about each change', async () => {
    const p = make();
    let calls = 0;
    const stop = p.subscribe(() => calls++);
    await p.autosave(KEY, slot(troll));
    await p.save(KEY);
    stop();
    await p.remove(KEY);
    expect(calls).toBe(2);
  });
}

describe('user-library provider contract (local adapter)', () => {
  contract(() => createLocalUserLibraryProvider({ store: memory(), scope: () => ({ kind: 'guest' }), now: ticking() }));
});

describe('local adapter', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAuthProvider();
    resetUserLibraryProvider();
  });

  it('keeps each profile’s records in its own partition', async () => {
    const auth = getAuthProvider();
    const p = getUserLibraryProvider();
    await auth.switchProfile!('demo-user');
    await p.autosave(KEY, slot(troll));
    expect(window.localStorage.getItem(userLibraryStorageKey({ kind: 'user', userId: 'demo-user' }))).toContain(KEY);
    await auth.switchProfile!('demo-moderator');
    expect(p.getSnapshot()).toEqual([]);
    await p.autosave('dnd-5e-2024/creature/mod-troll', slot({ ...troll, id: 'mod-troll' }));
    await auth.switchProfile!('demo-user');
    expect(p.getSnapshot().map((r) => [r.id, r.ownerId])).toEqual([[KEY, 'demo-user']]);
  });

  it('removes an account’s records when the account is deleted', async () => {
    const auth = getAuthProvider();
    const p = getUserLibraryProvider();
    const created = await auth.signUp({ username: 'mira', password: 'secret' });
    await p.autosave(KEY, slot(troll));
    const key = userLibraryStorageKey({ kind: 'user', userId: created.ok ? created.value.id : '' });
    expect(window.localStorage.getItem(key)).not.toBeNull();
    await auth.deleteAccount();
    expect(window.localStorage.getItem(key)).toBeNull();
  });

  it('keeps records for the page when storage is blocked', async () => {
    const blocked: StorageBackend = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    const p = createLocalUserLibraryProvider({ store: blocked, scope: () => ({ kind: 'guest' }) });
    await p.autosave(KEY, slot(troll));
    expect(p.getSnapshot().map((r) => r.id)).toEqual([KEY]);
  });

  it('drops a malformed record and keeps the rest', async () => {
    const store = memory();
    const good = createLocalUserLibraryProvider({ store, scope: () => ({ kind: 'guest' }) });
    await good.autosave(KEY, slot(troll));
    const stored = JSON.parse(store.map.get(userLibraryStorageKey({ kind: 'guest' }))!);
    stored.bad = { id: 'bad', working: { entry: 1 } };
    stored.half = { ...stored[KEY], id: 'dnd-5e-2024/creature/half', working: null };
    store.map.set(userLibraryStorageKey({ kind: 'guest' }), JSON.stringify(stored));
    expect(createLocalUserLibraryProvider({ store, scope: () => ({ kind: 'guest' }) }).getSnapshot().map((r) => r.id)).toEqual([KEY]);
  });

  it('migrates the old drafts into whichever profile reads first, once, as saved entries', () => {
    const store = memory();
    store.map.set(LEGACY_DRAFTS_KEY, JSON.stringify({ [KEY]: { entry: troll, updatedAt: '2026-01-01T00:00:00.000Z', forkOf: 'x/y/z' } }));
    let who: PartitionScope = { kind: 'user', userId: 'demo-user' };
    const p = createLocalUserLibraryProvider({ store, scope: () => who });
    const [record] = p.getSnapshot();
    expect(record).toMatchObject({ id: KEY, ownerId: 'demo-user', working: null, savedAt: '2026-01-01T00:00:00.000Z', forkOf: 'x/y/z' });
    expect(record!.saved).toEqual({ entry: troll, components: [] });
    expect(store.map.has(LEGACY_DRAFTS_KEY)).toBe(false);
    who = { kind: 'user', userId: 'demo-moderator' };
    expect(p.getSnapshot()).toEqual([]);
  });

  it('moves a guest’s records into the account, renaming a clashing id', async () => {
    const store = memory();
    let who: PartitionScope = { kind: 'guest' };
    const p = createLocalUserLibraryProvider({ store, scope: () => who });
    await p.autosave(KEY, slot(troll));
    await p.autosave('dnd-5e-2024/creature/goblin', slot({ ...troll, id: 'goblin' }));
    expect(await p.moveGuestEntries()).toBe(0);
    who = { kind: 'user', userId: 'demo-user' };
    await p.autosave(KEY, slot(troll, 'Mine'));
    expect(await p.moveGuestEntries()).toBe(2);
    const ids = p.getSnapshot().map((r) => r.id).sort();
    expect(ids).toEqual(['dnd-5e-2024/creature/goblin', KEY, `${KEY}-2`]);
    const moved = p.getSnapshot().find((r) => r.id === `${KEY}-2`)!;
    expect(moved).toMatchObject({ entryId: 'troll-2', ownerId: 'demo-user' });
    expect(moved.working!.entry.id).toBe('troll-2');
    who = { kind: 'guest' };
    expect(p.getSnapshot()).toEqual([]);
  });
});

describe('forks of moved guest records', () => {
  it('follow their original to its new key', async () => {
    let who: PartitionScope = { kind: 'guest' };
    const p = createLocalUserLibraryProvider({ store: memory(), scope: () => who, submissions: () => [] });
    await p.autosave(KEY, slot(troll));
    await p.fork(KEY);
    who = { kind: 'user', userId: 'demo-user' };
    await p.autosave(KEY, slot(troll, 'Mine'));
    await p.moveGuestEntries();
    expect(p.getSnapshot().find((r) => r.id === `${KEY}-fork`)!.forkOf).toBe(`${KEY}-2`);
  });
});

describe('refs to a renamed record', () => {
  const CLASS = 'dnd-5e-2024/class/weaver';
  const SUBCLASS = 'dnd-5e-2024/subclass/knot';
  const ofType = (type: string, id: string, stats: unknown): Slot => ({ entry: { ...troll, type, id, name: id, stats } as Slot['entry'], components: [] });
  const subclass = ofType('subclass', 'knot', { class: { ref: 'class/weaver' }, text: 'See {ref:class/weaver}.' });
  const classOf = (p: UserLibraryProvider) => p.getSnapshot().find((r) => r.type === 'subclass')!.working!.entry.stats;

  it('follow it when it moves, unless they mean the entry that has its old id', async () => {
    const p = createLocalUserLibraryProvider({ store: memory(), scope: () => ({ kind: 'guest' }), submissions: () => [] });
    await p.autosave(CLASS, ofType('class', 'weaver', {}));
    await p.autosave(SUBCLASS, subclass);
    await p.rename(CLASS, 'weaver-2', { keepRefs: true });
    expect(classOf(p)).toEqual(subclass.entry.stats);
    await p.rename(`${CLASS}-2`, 'weaver');
    await p.rename(CLASS, 'weaver-3');
    expect(classOf(p)).toEqual({ class: { ref: 'class/weaver-3' }, text: 'See {ref:class/weaver-3}.' });
  });

  it('follow it into an account whose own entry has its id', async () => {
    let who: PartitionScope = { kind: 'guest' };
    const p = createLocalUserLibraryProvider({ store: memory(), scope: () => who, submissions: () => [] });
    await p.autosave(CLASS, ofType('class', 'weaver', {}));
    await p.autosave(SUBCLASS, subclass);
    who = { kind: 'user', userId: 'demo-user' };
    await p.autosave(CLASS, ofType('class', 'weaver', {}));
    await p.moveGuestEntries();
    expect(classOf(p)).toMatchObject({ class: { ref: 'class/weaver-2' } });
  });
});

describe('moving guest drafts on sign-in', () => {
  let stop = () => {};
  beforeEach(() => {
    window.localStorage.clear();
    resetAuthProvider();
    resetUserLibraryProvider();
    document.body.innerHTML = `<div id="${TOAST_ID}"></div>`;
  });
  afterEach(() => stop());

  it('moves the guest’s records when a session starts, and says how many and to whom', async () => {
    await getUserLibraryProvider().autosave(KEY, slot(troll));
    stop = watchGuestMove();
    await getAuthProvider().switchProfile!('demo-user');
    // The control that signed in says so itself, which must not hide where the entries went.
    showToast('Signed in as Pip Goodbarrel');
    await new Promise((r) => setTimeout(r, 10));
    expect(getUserLibraryProvider().getSnapshot().map((r) => r.id)).toEqual([KEY]);
    expect(document.getElementById(TOAST_ID)!.textContent).toBe(movedMessage(1, 'Pip Goodbarrel'));
  });
});
