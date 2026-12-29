// @vitest-environment happy-dom
// The moderation page and the account menu's link (docs/site/reviews.md#moderation).
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import AccountMenu from '#site/components/auth/AccountMenu.tsx';
import ModerationPage from '#site/components/reviews/ModerationPage.tsx';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { getReviewsProvider, resetReviewsProvider } from '#site/lib/reviews/provider.ts';
import registryJson from '@library/config/types.json' with { type: 'json' };
import type { Registry } from '#site/lib/gallery/config.ts';
import { sourceNames } from '#site/lib/gallery/list.ts';
import { isReported } from '#site/lib/reviews/types.ts';

let root: HTMLDivElement;
const flush = () => act(async () => {});
async function signIn(username: string | null) {
  const auth = getAuthProvider();
  if (username) await auth.signIn({ username, password: 'demo' });
  else await auth.signOut();
  await flush();
}
const mount = async () => {
  await act(async () => render(h(ModerationPage, { base: '/', records: [] }), root));
  await flush();
};
const button = (label: string, within: ParentNode = root) => [...within.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const click = async (el: Element | undefined) => {
  expect(el).toBeDefined();
  await act(async () => (el as HTMLElement).click());
  await flush();
};
const reported = () => getReviewsProvider().getSnapshot().filter(isReported);

beforeEach(() => {
  window.localStorage.clear();
  resetAuthProvider();
  resetReviewsProvider();
  root = document.createElement('div');
  document.body.append(root);
});
afterEach(() => {
  render(null, root);
  root.remove();
});

describe('moderation page', () => {
  it('shows a notice and no review text to a guest or a user', async () => {
    await mount();
    expect(root.textContent).toContain('Moderators only.');
    expect(button('Sign in')).toBeDefined();
    expect(root.querySelector('.review')).toBeNull();
    await signIn('pip');
    expect(root.textContent).toContain('Moderators only.');
    expect(button('Sign in')).toBeUndefined();
    expect(root.querySelector('.review')).toBeNull();
  });

  it('links each entry to its page, whose url already holds the site base', async () => {
    await signIn('sable');
    const key = reported()[0]!.entryKey;
    const [ruleset, type, id] = key.split('/');
    const record = { ruleset, type, id, name: 'Linked entry', author: 'someone', source: null, url: `/ttrpg-library/${key}/` };
    await act(async () => render(h(ModerationPage, { base: '/ttrpg-library/', records: [record as never] }), root));
    await flush();
    const link = [...root.querySelectorAll<HTMLAnchorElement>('.moderation__entry a')].find((a) => a.textContent === 'Linked entry');
    expect(link?.getAttribute('href')).toBe(`/ttrpg-library/${key}/`);
    const source = sourceNames([record as never], registryJson as unknown as Registry).get(record.url);
    expect(link?.parentElement?.querySelector('.meta')?.textContent).toBe(source);
  });

  it('lists reported reviews, oldest report first', async () => {
    await signIn('sable');
    await mount();
    const expected = reported()
      .sort((a, b) => a.reports.map((r) => r.at).sort()[0]!.localeCompare(b.reports.map((r) => r.at).sort()[0]!))
      .map((r) => r.id);
    expect(expected.length).toBeGreaterThan(0);
    expect([...root.querySelectorAll('.moderation__row .review')].map((el) => el.id)).toEqual(expected.map((id) => `review-${id}`));
  });

  it('moves focus through the following row, previous row and empty state as decisions remove rows', async () => {
    await signIn('archivist');
    const provider = getReviewsProvider();
    const examples = provider.getSnapshot().filter((r) => r.state === 'live' && !isReported(r)).slice(0, 2);
    for (const review of examples) await provider.report(review.id);
    await mount();
    const rows = () => [...root.querySelectorAll('.moderation__row')];
    const [first, next, last] = rows();
    expect(last).toBeDefined();
    await click(button('Keep', first));
    expect(document.activeElement).toBe(next);
    await click(button('Remove', last));
    expect(document.activeElement).toBe(next);
    await click(button('Keep'));
    expect(root.querySelector('.moderation__empty')).not.toBeNull();
    expect(document.activeElement).toBe(root.querySelector('.moderation__empty'));
    const heading = root.querySelector('h2')?.textContent;
    await click(button('Removed'));
    expect(root.querySelector('h2')?.textContent).not.toBe(heading);
    await click(button('Restore'));
    expect(document.activeElement).toBe(rows()[0]);
    await click(button('Restore'));
    expect(document.activeElement).toBe(root.querySelector('.moderation__empty'));
  });

  it('Keep clears the reports and leaves the review live', async () => {
    await signIn('sable');
    await mount();
    const target = reported()[0]!;
    const before = reported().length;
    await click(button('Keep'));
    const after = getReviewsProvider().getSnapshot().find((r) => r.id === target.id)!;
    expect(after.state).toBe('live');
    expect(after.reports).toEqual([]);
    expect(reported().length).toBe(before - 1);
  });

  it('Remove takes a review off the queue and into Removed, where only an admin can restore it', async () => {
    await signIn('sable');
    await mount();
    const target = reported()[0]!;
    await click(button('Remove'));
    expect(getReviewsProvider().getSnapshot().find((r) => r.id === target.id)!.state).toBe('removed');
    await click(button('Removed'));
    expect(root.querySelector(`#review-${target.id}`)).not.toBeNull();
    expect(root.textContent).toContain('Removed by');
    const removed = getReviewsProvider().getSnapshot().find((r) => r.id === target.id)!;
    const row = root.querySelector(`#review-${target.id}`)!.closest('.moderation__row')!;
    expect(row.querySelector('.moderation__actions time')?.getAttribute('datetime')).toBe(removed.removedAt);
    expect(button('Restore')).toBeUndefined();
    await signIn('archivist');
    await click(button('Restore'));
    const restored = getReviewsProvider().getSnapshot().find((r) => r.id === target.id)!;
    expect(restored.state).toBe('live');
    expect(restored.removedBy).toBeUndefined();
  });

  it('refuses a restore from anyone but an admin, calling the provider directly', async () => {
    const removed = getReviewsProvider().getSnapshot().find((r) => r.state === 'removed')!;
    for (const who of [null, 'pip', 'sable']) {
      await signIn(who);
      const res = await getReviewsProvider().restore(removed.id);
      expect(res.ok).toBe(false);
    }
    await signIn('archivist');
    expect((await getReviewsProvider().restore(removed.id)).ok).toBe(true);
  });
});

describe('account menu link', () => {
  const open = async () => {
    await act(async () => render(null, root));
    await act(async () => render(h(AccountMenu, { base: '/' }), root));
    await flush();
    await click(root.querySelector('.account-trigger') ?? undefined);
  };
  it('shows Moderation with the count only for a moderator', async () => {
    await signIn('pip');
    await open();
    expect(root.querySelector('a[href="/profile/"]')).not.toBeNull();
    expect(root.querySelector('a[href="/moderation/"]')).toBeNull();
    await signIn('sable');
    await open();
    const link = root.querySelector('a[href="/moderation/"]')!;
    expect(link.textContent).toContain(String(reported().length));
  });
});
