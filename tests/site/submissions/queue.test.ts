// @vitest-environment happy-dom
// The moderation page's Submissions queue (docs/site/user-library.md#moderation): the switch, filters, order, the User
// filter, the collision flag, Approve, Comment, Reject, the own-submission rule, and the Moderation count.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AccountMenu from '#site/components/auth/AccountMenu.tsx';
import ModerationPage from '#site/components/reviews/ModerationPage.tsx';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { getReviewsProvider, resetReviewsProvider } from '#site/lib/reviews/provider.ts';
import { isReported } from '#site/lib/reviews/types.ts';
import { TOAST_ID } from '#site/lib/shared/toast.ts';
import { SUBMISSIONS_STORAGE_KEY } from '#site/lib/submissions/local-provider.ts';
import { getSubmissionsProvider, resetSubmissionsProvider } from '#site/lib/submissions/provider.ts';
import type { Submission, SubmissionEvent } from '#site/lib/submissions/types.ts';
import { queueRows } from '#site/lib/submissions/view.ts';
import { fixtures } from '../create/helpers.ts';

const troll = fixtures.find((f) => f.id === 'troll')!.entry;
const NOW = new Date('2026-06-01T12:00:00Z');

const sub = (n: number, patch: Partial<Submission> = {}): Submission => ({
  id: `sub-${n}`, userEntryId: `dnd-5e-2024/creature/e${n}`, ownerId: 'demo-user', ownerUsername: 'pip', ruleset: 'dnd-5e-2024', type: 'creature',
  entryId: `e${n}`, name: `Entry ${n}`, version: 1, kind: 'new', entry: { entry: { ...troll, id: `e${n}`, name: `Entry ${n}` }, components: [] },
  status: 'pending', submittedAt: `2026-05-2${n}T12:00:00Z`, ...patch,
});
const SUBS: Submission[] = [
  sub(3),
  sub(1),
  sub(2, { ownerId: 'demo-admin', ownerUsername: 'archivist', status: 'changes_requested' }),
  sub(4, { status: 'approved' }),
  sub(5, { status: 'rejected', ownerId: 'demo-moderator', ownerUsername: 'sable' }),
  sub(6, { status: 'withdrawn' }),
  sub(7, { ownerId: 'demo-moderator', ownerUsername: 'sable' }),
];
const EVENTS: SubmissionEvent[] = [];

let root: HTMLDivElement;
const flush = () => act(async () => {});
const button = (label: string, within: ParentNode = root) => [...within.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label);
const click = async (el: Element | undefined | null) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
  await flush();
};
const names = () => [...root.querySelectorAll('.entry-row--ledger .entry-row__name')].map((n) => n.textContent);
const rowOf = (name: string) => [...root.querySelectorAll('.entry-row--ledger')].find((r) => r.querySelector('.entry-row__name')!.textContent === name)!;
const records = [{ ruleset: 'dnd-5e-2024', type: 'creature', id: 'troll', name: 'Troll' }];

async function open(username: string, subs = SUBS) {
  window.localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify({ submissions: subs, events: EVENTS }));
  await getAuthProvider().signIn({ username, password: 'demo' });
  window.history.replaceState(null, '', '/moderation/?queue=submissions');
  await act(async () => render(h(ModerationPage, { base: '/', records: records as never }), root));
  await flush();
}

beforeEach(() => {
  window.localStorage.clear();
  resetAuthProvider();
  resetReviewsProvider();
  resetSubmissionsProvider();
  document.body.innerHTML = `<div id="${TOAST_ID}"></div>`;
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  render(null, root);
  window.history.replaceState(null, '', '/');
});

describe('the Submissions queue', () => {
  it('shows a user "Moderators only." and no submission', async () => {
    await open('pip');
    expect(root.textContent).toContain('Moderators only.');
    expect(root.textContent).not.toContain('Entry 1');
  });

  it('opens from ?queue=submissions, with each side’s count, and Pending oldest first', async () => {
    await open('sable');
    const [reviews, submissions] = [...root.querySelectorAll<HTMLButtonElement>('.moderation__switch button')];
    expect(reviews!.querySelector('.count')!.textContent).toContain(String(getReviewsProvider().getSnapshot().filter(isReported).length));
    expect(submissions!.querySelector('.count')!.textContent).toContain('3');
    expect(submissions!.getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Entry 1', 'Entry 3', 'Entry 7']);
    const status = root.querySelector<HTMLSelectElement>('.submissions-queue__filter-narrow')!;
    expect([...status.options].map((o) => o.textContent)).toEqual(['Pending (3)', 'Changes requested (1)', 'Approved (1)', 'Rejected (1)', 'All (6)']);
    const heading = root.querySelector('h2')?.textContent;
    await click(reviews);
    expect(root.querySelector('h2')?.textContent).not.toBe(heading);
    expect(window.location.search).toBe('');
    expect(root.querySelector('.submissions-queue')).toBeNull();
  });

  const approved = async () => {
    const status = root.querySelector<HTMLSelectElement>('.submissions-queue__filter-narrow')!;
    await act(async () => {
      status.value = 'approved';
      status.dispatchEvent(new Event('change', { bubbles: true }));
    });
  };

  it('uses the release bar as the only empty state when nothing is approved', async () => {
    await open('archivist', [sub(1)]);
    await approved();
    expect(root.querySelector('.release-bar')).not.toBeNull();
    expect(root.querySelector('.submissions-queue > .moderation__empty')).toBeNull();
    expect(button('Start release')).toBeUndefined();
  });

  it('keeps the filtered-out notice when another author has approved submissions', async () => {
    await open('archivist');
    await click(button('@sable', rowOf('Entry 7')));
    await approved();
    expect(names()).toEqual([]);
    expect(root.querySelector('.moderation__empty')).not.toBeNull();
    expect(button('Start release')).toBeDefined();
  });

  it('orders every other filter by newest activity, and never lists a withdrawn version', () => {
    const rows = queueRows(SUBS, [{ id: 'ev-1', submissionId: 'sub-1', actorId: 'x', actorName: 'x', kind: 'comment', at: '2026-05-30T00:00:00Z' }], { filter: 'all', user: '', type: '' });
    expect(rows.map((s) => s.id)).toEqual(['sub-1', 'sub-7', 'sub-5', 'sub-4', 'sub-3', 'sub-2']);
  });

  it('filters by user from a row’s @author', async () => {
    await open('sable');
    await click(button('@pip', rowOf('Entry 1')));
    expect(root.querySelector<HTMLSelectElement>('select[aria-label="User"]')!.value).toBe('demo-user');
    expect(names()).toEqual(['Entry 1', 'Entry 3']);
    expect([...root.querySelectorAll<HTMLSelectElement>('select[aria-label="User"] option')].map((o) => o.textContent)).toEqual(['All users', '@archivist (1)', '@pip (3)', '@sable (2)']);
  });

  it('flags a name collision with the library or another submission in review', async () => {
    await open('sable', [sub(1, { entryId: 'troll' }), sub(2, { name: 'Entry 1', userEntryId: 'x/y/z' }), sub(3)]);
    expect(rowOf('Entry 3').textContent).toContain('✓ No problems');
    expect(rowOf('Entry 1').textContent).toContain('Name collision');
  });

  it('confirms Approve in place, then approves', async () => {
    await open('sable');
    await click(button('Approve', rowOf('Entry 1')));
    const panel = rowOf('Entry 1').querySelector('.submission-panel')!;
    expect(panel.textContent).toContain('Approve Entry 1? It joins the next release and is published under @pip when that release is merged.');
    await click(button('Approve', panel));
    expect(getSubmissionsProvider().getSnapshot().find((s) => s.id === 'sub-1')).toMatchObject({ status: 'approved', decidedBy: 'sable' });
    expect(document.getElementById(TOAST_ID)!.textContent).toBe('Approved Entry 1. It joins the next release.');
  });

  it('comments with "Needs changes" ticked by default, and needs text to send', async () => {
    await open('sable');
    await click(button('Comment', rowOf('Entry 1')));
    const row = rowOf('Entry 1');
    expect(row.querySelector<HTMLInputElement>('input[type="checkbox"]')!.checked).toBe(true);
    expect(button('Send', row)!.disabled).toBe(true);
    const box = row.querySelector<HTMLTextAreaElement>('textarea')!;
    expect(box.getAttribute('aria-label')).toBe('Comment to @pip');
    await act(async () => {
      box.value = 'Lower the CR.';
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click(button('Send', row));
    expect(getSubmissionsProvider().getSnapshot().find((s) => s.id === 'sub-1')!.status).toBe('changes_requested');
    expect(document.getElementById(TOAST_ID)!.textContent).toBe('Sent back to @pip for changes');
  });

  it('rejects only with a reason, which the chips fill in', async () => {
    await open('sable');
    await click(button('Reject', rowOf('Entry 1')));
    let row = rowOf('Entry 1');
    await click(button('Reject', row.querySelector('.submission-panel')!));
    expect(document.activeElement).toBe(row.querySelector('textarea'));
    expect(getSubmissionsProvider().getSnapshot().find((s) => s.id === 'sub-1')!.status).toBe('pending');
    await click(button('Not original content', row));
    row = rowOf('Entry 1');
    expect(row.querySelector('textarea')!.value).toBe('Not original content.');
    await click(button('Reject', row.querySelector('.submission-panel')!));
    expect(getSubmissionsProvider().getSnapshot().find((s) => s.id === 'sub-1')).toMatchObject({ status: 'rejected' });
  });

  it('waits on the author while changes are requested, and keeps a moderator off their own submission', async () => {
    await open('sable');
    expect(rowOf('Entry 7').textContent).toContain('Your own: only an admin can approve it');
    await click([...root.querySelectorAll('.submissions-queue__filter-wide button')].find((b) => b.textContent!.startsWith('Changes requested')));
    expect(button('Waiting on the author', rowOf('Entry 2'))!.disabled).toBe(true);
  });

  it('lets an admin approve their own', async () => {
    await open('archivist', [sub(1, { ownerId: 'demo-admin', ownerUsername: 'archivist' })]);
    expect(button('Approve', rowOf('Entry 1'))!.disabled).toBe(false);
  });

  it('counts reported reviews and pending submissions on the account menu’s Moderation link', async () => {
    window.localStorage.setItem(SUBMISSIONS_STORAGE_KEY, JSON.stringify({ submissions: SUBS, events: [] }));
    await getAuthProvider().signIn({ username: 'sable', password: 'demo' });
    await act(async () => render(h(AccountMenu, { base: '/' }), root));
    await flush();
    await click(root.querySelector('.account-trigger'));
    const reported = getReviewsProvider().getSnapshot().filter(isReported).length;
    expect(root.querySelector('a[href="/moderation/"]')!.textContent).toContain(String(reported + 3));
  });
});
