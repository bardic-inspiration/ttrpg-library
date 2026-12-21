// @vitest-environment happy-dom
// Releases in the local scaffold (docs/site/user-library.md#releases): a release takes exactly the approved submissions,
// publishes or unpublishes each with its event and `publishedKey`, refuses with every `releaseBlock` code, downloads the
// batch as `content/` files, and shows the bar to an admin and a moderator.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ReleaseBar from '#site/components/moderation/ReleaseBar.tsx';
import type { StorageBackend, UserProfile } from '#site/lib/auth/types.ts';
import { entryJson } from '#site/lib/create/meta.ts';
import type { Entry } from '#site/lib/data/library.ts';
import { createLocalSubmissionsProvider, SUBMISSIONS_STORAGE_KEY } from '#site/lib/submissions/local-provider.ts';
import { resetSubmissionsProvider } from '#site/lib/submissions/provider.ts';
import { latestRelease, releaseFiles, REMOVE_FILE } from '#site/lib/submissions/release-files.ts';
import { releaseBlock } from '#site/lib/submissions/rules.ts';
import { entryStatus } from '#site/lib/submissions/status.ts';
import type { Release, Submission } from '#site/lib/submissions/types.ts';
import { createLocalUserLibraryProvider } from '#site/lib/user-library/local-provider.ts';
import type { UserLibraryProvider } from '#site/lib/user-library/provider.ts';
import type { UserEntry } from '#site/lib/user-library/types.ts';
import { fixtures } from '../create/helpers.ts';

const troll = fixtures.find((f) => f.id === 'troll')!.entry as Entry;
const pip: UserProfile = { id: 'demo-user', username: 'pip', displayName: 'Pip', role: 'user', bio: '', createdAt: '' };
const sable: UserProfile = { ...pip, id: 'demo-moderator', username: 'sable', role: 'moderator' };
const archivist: UserProfile = { ...pip, id: 'demo-admin', username: 'archivist', role: 'admin' };

function memory(): StorageBackend {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}
const entry = (id: string): Entry => ({ ...troll, id, name: id });
const sub = (n: number, patch: Partial<Submission> = {}): Submission => ({
  id: `sub-${n}`, userEntryId: `dnd-5e-2024/creature/e${n}`, ownerId: 'demo-user', ownerUsername: 'pip', ruleset: 'dnd-5e-2024', type: 'creature',
  entryId: `e${n}`, name: `e${n}`, version: 1, kind: 'new', entry: { entry: entry(`e${n}`), components: [] }, status: 'approved', submittedAt: '2026-05-01T00:00:00Z', ...patch,
});
const userEntry = (n: number, patch: Partial<UserEntry> = {}): UserEntry => ({
  id: `dnd-5e-2024/creature/e${n}`, ownerId: 'demo-user', ruleset: 'dnd-5e-2024', type: 'creature', entryId: `e${n}`, name: `e${n}`,
  working: null, workingAt: null, saved: { entry: entry(`e${n}`), components: [] }, savedAt: '2026-05-01T00:00:00Z', license: 'CC-BY-4.0', ...patch,
});

/** An admin's submissions store over pip's library partition, seeded with `submissions` and pip's records. */
async function world(submissions: Submission[], records: UserEntry[], who: UserProfile = archivist) {
  const libStore = memory();
  const pipLibrary = createLocalUserLibraryProvider({ store: libStore, scope: () => ({ kind: 'user', userId: 'demo-user' }), submissions: () => [] });
  for (const r of records) await pipLibrary.restore(r);
  const store = memory();
  store.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify({ submissions, events: [] }));
  const libraries = new Map<string, UserLibraryProvider>([['demo-user', pipLibrary]]);
  const subs = createLocalSubmissionsProvider({ store, currentUser: () => who, userLibraryFor: (id) => libraries.get(id)!, userLibrary: () => pipLibrary });
  return { subs, pipLibrary, store };
}

describe('startRelease', () => {
  it('takes exactly the approved submissions, publishes or unpublishes each, and sets or clears publishedKey', async () => {
    const { subs, pipLibrary } = await world(
      [sub(1), sub(2, { kind: 'unpublish' }), sub(3, { status: 'pending' }), sub(4, { kind: 'update' })],
      [userEntry(1), userEntry(2, { publishedKey: 'dnd-5e-2024/creature/e2' }), userEntry(3), userEntry(4, { publishedKey: 'dnd-5e-2024/creature/e4' })],
    );
    const res = await subs.startRelease();
    expect(res.ok && res.release).toMatchObject({ id: 'rel-1', status: 'published', startedBy: 'archivist', submissionIds: ['sub-1', 'sub-2', 'sub-4'] });
    expect(subs.getSnapshot().map((s) => [s.id, s.status, s.releaseId])).toEqual([
      ['sub-1', 'published', 'rel-1'],
      ['sub-2', 'unpublished', 'rel-1'],
      ['sub-3', 'pending', undefined],
      ['sub-4', 'published', 'rel-1'],
    ]);
    expect(subs.getEvents().map((e) => [e.submissionId, e.kind, e.actorName])).toEqual([
      ['sub-1', 'published', 'library'],
      ['sub-2', 'unpublished', 'library'],
      ['sub-4', 'published', 'library'],
    ]);
    const byId = new Map(pipLibrary.getSnapshot().map((r) => [r.entryId, r]));
    expect(byId.get('e1')!.publishedKey).toBe('dnd-5e-2024/creature/e1');
    expect(byId.get('e2')!.publishedKey).toBeUndefined();
    expect(byId.get('e3')!.publishedKey).toBeUndefined();
    const latest = (n: number) => subs.getSnapshot().find((s) => s.id === `sub-${n}`);
    expect(entryStatus(byId.get('e1')!, latest(1)).status).toBe('published');
    expect(entryStatus(byId.get('e2')!, latest(2)).status).toBe('saved');
    expect(subs.releases()).toHaveLength(1);
  });

  it('refuses with every releaseBlock code and changes nothing', async () => {
    const running: Release = { id: 'rel-1', status: 'validating', startedBy: 'archivist', startedAt: '', submissionIds: [] };
    expect(releaseBlock(null, [sub(1)])).toBe('guest');
    expect(releaseBlock(sable, [sub(1)])).toBe('forbidden');
    expect(releaseBlock(archivist, [sub(1, { status: 'pending' })])).toBe('empty');
    expect(releaseBlock(archivist, [sub(1)], [running])).toBe('running');
    expect(releaseBlock(archivist, [sub(1)], [{ ...running, status: 'published' }])).toBeNull();
    const { subs } = await world([sub(1)], [userEntry(1)], sable);
    expect(await subs.startRelease()).toEqual({ ok: false, code: 'forbidden' });
    expect(subs.getSnapshot()[0]!.status).toBe('approved');
  });
});

describe('the download', () => {
  it('holds one file per published entry and component, as Download writes them, and lists unpublished files', () => {
    const component = { ...entry('claw'), type: 'trait' } as Entry;
    const files = releaseFiles([
      sub(1, { status: 'published', entry: { entry: entry('e1'), components: [component] } }),
      sub(2, { status: 'unpublished', kind: 'unpublish' }),
      sub(3, { status: 'pending' }),
    ]);
    const text = (data: Uint8Array) => new TextDecoder().decode(data);
    expect(files.map((f) => f.name)).toEqual(['content/dnd-5e-2024/creature/e1.json', 'content/dnd-5e-2024/trait/claw.json', REMOVE_FILE]);
    expect(text(files[0]!.data)).toBe(entryJson(entry('e1')));
    expect(text(files[1]!.data)).toBe(entryJson(component));
    expect(text(files[2]!.data)).toBe('content/dnd-5e-2024/creature/e2.json\n');
  });
});

describe('a release after an unpublish', () => {
  it('doesn’t list files the unpublish already removed', () => {
    const part = (id: string) => ({ ...entry(id), type: 'trait' }) as Entry;
    const version = (n: number, patch: Partial<Submission>) => sub(n, { userEntryId: 'dnd-5e-2024/creature/e1', entryId: 'e1', version: n, ...patch });
    const history = [
      version(1, { status: 'published', entry: { entry: entry('e1'), components: [part('claw')] } }),
      version(2, { status: 'unpublished', kind: 'unpublish' }),
      version(3, { status: 'published', entry: { entry: entry('e1'), components: [part('tail')] } }),
    ];
    expect(releaseFiles([history[2]!], history).map((f) => f.name)).toEqual(['content/dnd-5e-2024/creature/e1.json', 'content/dnd-5e-2024/trait/tail.json']);
    expect(new TextDecoder().decode(releaseFiles([history[1]!], history)[0]!.data)).toContain('trait/claw.json');
  });
});

describe('the release bar', () => {
  let root: HTMLDivElement;
  beforeEach(() => {
    window.localStorage.clear();
    resetSubmissionsProvider();
    root = document.createElement('div');
    document.body.append(root);
  });
  afterEach(() => render(null, root));

  it('keeps Download release across a remount and a reload, for admins only', async () => {
    const { subs, store } = await world([sub(1), sub(2, { status: 'pending' })], [userEntry(1), userEntry(2)]);
    await subs.startRelease();
    const bar = (user: UserProfile) => act(async () => render(h(ReleaseBar, { user, submissions: subs.getSnapshot(), releases: subs.releases(), local: true }), root));
    const buttons = () => [...root.querySelectorAll('button')].map((b) => b.textContent);
    await bar(archivist);
    expect(buttons()).toEqual(['Download release']);
    render(null, root);
    await bar(archivist);
    expect(buttons()).toEqual(['Download release']);
    render(null, root);
    await bar(sable);
    expect(buttons()).toEqual([]);
    const reloaded = createLocalSubmissionsProvider({ store, currentUser: () => archivist });
    const { release, batch } = latestRelease(reloaded.getSnapshot(), reloaded.releases())!;
    expect(release.id).toBe('rel-1');
    expect(releaseFiles(batch)).toEqual(releaseFiles(latestRelease(subs.getSnapshot(), subs.releases())!.batch));
    expect(releaseFiles(batch).map((f) => f.name)).toEqual(['content/dnd-5e-2024/creature/e1.json']);
  });

  it('offers Start release to an admin and says "Admins only" to a moderator', async () => {
    await act(async () => render(h(ReleaseBar, { user: archivist, submissions: [sub(1), sub(2)], releases: [], local: true }), root));
    expect(root.textContent).toContain('2 approved entries wait for the next release. In this preview, starting one marks them published and offers their files to download.');
    expect([...root.querySelectorAll('button')].map((b) => [b.textContent, b.disabled])).toEqual([['Start release', false]]);
    await act(async () => render(h(ReleaseBar, { user: sable, submissions: [sub(1)], releases: [], local: false }), root));
    expect(root.textContent).toContain('1 approved entry waits for the next release. Starting one runs the validator');
    expect(root.textContent).toContain('Admins only');
    expect(root.querySelector('button')).toBeNull();
    await act(async () => render(h(ReleaseBar, { user: archivist, submissions: [], releases: [], local: true }), root));
    expect(root.textContent).toContain('Nothing waiting for a release.');
  });
});
