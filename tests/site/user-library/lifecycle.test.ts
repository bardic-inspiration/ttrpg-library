// @vitest-environment happy-dom
// The author's side of submissions in Your library (docs/site/user-library.md#submissions): each status's actions and line,
// the Submit step and its checkbox, the problems gate, the thread and Reply, and the submission view.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import UserLibraryPage from '#site/components/user-library/UserLibraryPage.tsx';
import type { Problems } from '#site/components/user-library/use-problems.ts';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { TOAST_ID } from '#site/lib/shared/toast.ts';
import { SUBMISSIONS_STORAGE_KEY } from '#site/lib/submissions/local-provider.ts';
import { getSubmissionsProvider, resetSubmissionsProvider } from '#site/lib/submissions/provider.ts';
import type { Submission, SubmissionEvent } from '#site/lib/submissions/types.ts';
import { getUserLibraryProvider, resetUserLibraryProvider } from '#site/lib/user-library/provider.ts';
import type { UserEntry } from '#site/lib/user-library/types.ts';
import { fixtures } from '../create/helpers.ts';

const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const KEY = 'dnd-5e-2024/creature/troll';
const NOW = new Date('2026-06-01T12:00:00Z');
const clean: Problems = { count: () => 0, libraryIds: () => [] };

const record = (patch: Partial<UserEntry> = {}): UserEntry => ({
  id: KEY, ownerId: 'demo-user', ruleset: 'dnd-5e-2024', type: 'creature', entryId: 'troll', name: troll.name,
  working: null, workingAt: null, saved: { entry: troll, components: [] }, savedAt: '2026-05-31T12:00:00Z', license: 'CC-BY-4.0', ...patch,
});
const submission = (patch: Partial<Submission> = {}): Submission => ({
  id: 'sub-1', userEntryId: KEY, ownerId: 'demo-user', ownerUsername: 'pip', ruleset: 'dnd-5e-2024', type: 'creature', entryId: 'troll', name: troll.name,
  version: 1, kind: 'new', entry: { entry: troll, components: [] }, status: 'pending', submittedAt: '2026-05-29T12:00:00Z', ...patch,
});
const ev = (patch: Partial<SubmissionEvent>): SubmissionEvent => ({ id: 'ev-1', submissionId: 'sub-1', actorId: 'demo-user', actorName: 'pip', kind: 'submitted', at: '2026-05-29T12:00:00Z', ...patch });

let root: HTMLDivElement;
const flush = () => act(async () => {});
const mount = async (problems: Problems = clean) => {
  await act(async () => render(h(UserLibraryPage, { base: '/', now: NOW, problems }), root));
  await flush();
};
const row = () => root.querySelector('.entry-row--ledger')!;
const button = (label: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const click = async (el: Element | undefined | null) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await flush();
};
const toast = () => document.getElementById(TOAST_ID)!;
const menu = async (label: string) => {
  await click(row().querySelector('.user-library__more button'));
  await click([...document.querySelectorAll<HTMLButtonElement>('.menu__item')].find((b) => b.textContent === label));
};
async function seed(r: UserEntry, submissions: Submission[] = [], events: SubmissionEvent[] = []) {
  await getUserLibraryProvider().restore(r);
  window.localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify({ submissions, events }));
}

beforeEach(async () => {
  window.localStorage.clear();
  resetAuthProvider();
  resetUserLibraryProvider();
  resetSubmissionsProvider();
  document.body.innerHTML = `<div id="${TOAST_ID}"></div>`;
  root = document.createElement('div');
  document.body.append(root);
  await getAuthProvider().switchProfile!('demo-user');
});
afterEach(() => render(null, root));

describe('Submit', () => {
  it('needs the policy checkbox, then sends the entry for review', async () => {
    await seed(record());
    await mount();
    await click(button('Submit'));
    const panel = row().querySelector('.submission-panel')!;
    expect(panel.textContent).toContain(`Submitting sends ${troll.name} to the moderators.`);
    expect(panel.querySelector('a[href="/content-policy/"]')).not.toBeNull();
    const submit = [...panel.querySelectorAll('button')].find((b) => b.textContent === 'Submit')!;
    await click(submit);
    expect(document.activeElement).toBe(panel.querySelector('input[type="checkbox"]'));
    expect(getSubmissionsProvider().getSnapshot()).toEqual([]);
    await click(panel.querySelector('input[type="checkbox"]'));
    await click(submit);
    expect(getSubmissionsProvider().getSnapshot()).toMatchObject([{ status: 'pending', version: 1 }]);
    expect(toast().textContent).toBe(`Submitted ${troll.name} for review`);
    expect(row().querySelector('.status-tag')!.textContent).toBe('Pending review');
  });

  it('is disabled with the problems linked to the form when the validator isn’t clean', async () => {
    await seed(record());
    await mount({ count: () => 2, libraryIds: () => [] });
    expect(button('Submit')!.disabled).toBe(true);
    const link = row().querySelector(`a.user-library__warn`)!;
    expect(link.textContent).toBe('2 problems');
    expect(link.getAttribute('href')).toBe(`/dnd-5e-2024/create/creature/?draft=${encodeURIComponent(KEY)}`);
  });
});

describe('each status', () => {
  it('pending: Withdraw returns it to Saved, and Undo submits it again', async () => {
    await seed(record(), [submission()], [ev({})]);
    await mount();
    expect(row().textContent).toContain('v1 submitted 3 days ago');
    await click(button('Withdraw'));
    expect(row().querySelector('.status-tag')!.textContent).toBe('Saved');
    expect(toast().textContent).toBe(`Withdrew ${troll.name}. It's back to Saved.Undo`);
    await click(toast().querySelector('button'));
    expect(row().querySelector('.status-tag')!.textContent).toBe('Pending review');
  });

  it('changes requested: counts the comments, opens the thread with Reply, and Resubmit sends the next version', async () => {
    await seed(record({ working: { entry: { ...troll, name: 'Troll, revised' }, components: [] }, workingAt: '2026-06-01T00:00:00Z' }), [submission({ status: 'changes_requested' })], [
      ev({}),
      ev({ id: 'ev-2', actorId: 'demo-moderator', actorName: 'sable', kind: 'changes_requested', body: 'Lower the CR.', at: '2026-05-30T12:00:00Z' }),
    ]);
    await mount();
    await click(button('1 comment'));
    const panel = row().querySelector('.submission-panel')!;
    expect(panel.textContent).toContain('@sable asked for changes');
    expect(panel.textContent).toContain('Lower the CR.');
    expect(panel.querySelector('[data-moderator]')).not.toBeNull();
    expect(panel.textContent).toContain('Edit the entry, then Resubmit to send version 2.');
    const box = panel.querySelector('textarea')!;
    await act(async () => {
      box.value = 'Done.';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(button('Reply'));
    expect(getSubmissionsProvider().getEvents().at(-1)).toMatchObject({ kind: 'reply', body: 'Done.' });
    await click(button('Resubmit'));
    const latest = getSubmissionsProvider().getSnapshot().at(-1)!;
    expect(latest).toMatchObject({ version: 2, status: 'pending' });
    expect(latest.entry.entry.name).toBe('Troll, revised');
    expect(toast().textContent).toBe(`Sent Troll, revised back for review`);
  });

  it('approved and unpublishing say what happens next and offer no primary action', async () => {
    await seed(record(), [submission({ status: 'approved' })]);
    await mount();
    expect(row().textContent).toContain('In the next release; it appears in the Library once that release is merged');
    expect(row().querySelector('.entry-row__actions > .button')).toBeNull();
    window.localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify({ submissions: [submission({ status: 'approved', kind: 'unpublish' })], events: [] }));
    window.dispatchEvent(new StorageEvent('storage', { key: SUBMISSIONS_STORAGE_KEY }));
    await flush();
    expect(row().textContent).toContain('Leaves the Library in the next release, and stays here as Saved');
  });

  it('published: View opens the live page, and Unpublish asks for it to leave the Library', async () => {
    await seed(record({ publishedKey: KEY }), [submission({ status: 'published', decidedAt: '2026-05-31T12:00:00Z' })]);
    await mount();
    expect(row().querySelector('.status-tag')!.textContent).toBe('Published');
    expect(row().textContent).toContain('published 1 day ago');
    expect(row().querySelector('a[href="/dnd-5e-2024/creature/troll/"]')!.textContent).toBe('View');
    await menu('Unpublish');
    expect(getSubmissionsProvider().getSnapshot().at(-1)).toMatchObject({ kind: 'unpublish', status: 'approved' });
    expect(toast().textContent).toBe(`Unpublished ${troll.name}. It leaves the Library in the next release.`);
    expect(row().querySelector('.status-tag')!.textContent).toBe('Unpublishing');
  });

  it('published but not in this build: says so in place of View', async () => {
    await seed(record({ publishedKey: KEY }), [submission({ status: 'published', decidedAt: '2026-05-31T12:00:00Z' })]);
    await mount({ count: () => 0, libraryIds: () => [], libraryReady: true });
    expect(row().textContent).toContain('Not in this build yet');
    expect(row().querySelector('a[href="/dnd-5e-2024/creature/troll/"]')).toBeNull();
  });

  it('rejected: the reason opens under the row, and Submit again sends the next version', async () => {
    await seed(record(), [submission({ status: 'rejected', decidedBy: 'sable' })], [
      ev({}),
      ev({ id: 'ev-2', actorId: 'demo-moderator', actorName: 'sable', kind: 'rejected', body: 'Copies SRD or published text', at: '2026-05-30T12:00:00Z' }),
    ]);
    await mount();
    await click(button('Reason'));
    expect(row().querySelector('.submission-panel')!.textContent).toContain('Copies SRD or published text');
    await click(button('Submit again'));
    expect(getSubmissionsProvider().getSnapshot().map((s) => [s.version, s.status])).toEqual([[1, 'rejected'], [2, 'pending']]);
  });

  it('opens the submitted version in the submission view, rendered with the type’s stat block', async () => {
    vi.stubGlobal('fetch', async () => new Response('[]', { status: 200 }));
    try {
      await seed(record(), [submission()], [ev({})]);
      await mount();
      await menu('View submitted version');
      expect(root.querySelector('#submission-view-title')!.textContent).toBe('Review mode · v1 by @pip');
      for (let i = 0; i < 100 && !root.querySelector('.submission-view__entry'); i++) await act(async () => new Promise((r) => setTimeout(r, 50)));
      expect(root.querySelector('.submission-view__entry')!.textContent).toContain(troll.name);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('a moderator’s note', () => {
  const note = ev({ actorId: 'demo-moderator', actorName: 'sable', kind: 'comment', body: 'Nice work.' });

  it.each([
    ['Pending review', 'pending', {}],
    ['Approved', 'approved', {}],
    ['Published', 'published', { publishedKey: KEY }],
  ] as const)('opens from a %s row', async (_label, status, patch) => {
    await seed(record(patch), [submission({ status })], [note]);
    await mount();
    await click(button('1 comment'));
    expect(row().querySelector('.submission-thread')!.textContent).toContain('Nice work.');
    expect(row().querySelector('.submission-panel__reply')).toBeNull();
  });
});
