// @vitest-environment happy-dom
// The profile's Your reviews, sample reset, and review cleanup on account deletion (docs/site/reviews.md#on-the-profile).
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ProfilePage from '#site/components/auth/ProfilePage.tsx';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { getReviewsProvider, resetReviewsProvider } from '#site/lib/reviews/provider.ts';
import { SEED_REVIEWS } from '#site/lib/reviews/seed.ts';
import { summarize } from '#site/lib/reviews/summary.ts';

let root: HTMLDivElement;
const flush = () => act(async () => {});
const mount = async () => {
  await act(async () => render(h(ProfilePage, { base: '/', records: [] }), root));
  await flush();
};
const signIn = async (username: string) => {
  await getAuthProvider().signIn({ username, password: 'demo' });
  await flush();
};
const button = (label: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const click = async (el: Element | undefined) => {
  expect(el).toBeDefined();
  await act(async () => (el as HTMLElement).click());
  await flush();
};
const userId = async () => (await getAuthProvider().getSession())!.user!.id;
const mineOf = (id: string) => getReviewsProvider().getSnapshot().filter((r) => r.authorId === id);
const yours = () => root.querySelectorAll('[aria-label="Your reviews"] .review');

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

describe('profile reviews', () => {
  it('lists only the signed-in profile’s reviews', async () => {
    await signIn('pip');
    await mount();
    const id = await userId();
    expect(mineOf(id).length).toBeGreaterThan(0);
    expect([...yours()].map((el) => el.id).sort()).toEqual(mineOf(id).map((r) => `review-${r.id}`).sort());
    expect(root.textContent).toContain(`Reviews written: ${mineOf(id).length} (shared in this browser)`);
  });

  it('links each review to its entry, whose url already holds the site base', async () => {
    await signIn('pip');
    const key = mineOf(await userId()).find((r) => r.state === 'live')!.entryKey;
    const [ruleset, type, id] = key.split('/');
    const record = { ruleset, type, id, name: 'Linked entry', author: 'someone', source: null, url: `/ttrpg-library/${key}/` };
    await act(async () => render(h(ProfilePage, { base: '/ttrpg-library/', records: [record as never] }), root));
    await flush();
    const links = [...root.querySelectorAll<HTMLAnchorElement>('[aria-label="Your reviews"] a')].map((a) => a.getAttribute('href'));
    expect(links).toContain(`/ttrpg-library/${key}/`);
    expect(links).toContain(`/ttrpg-library/${key}/#reviews-edit`);
  });

  it('shows no Your reviews section to a guest', async () => {
    await mount();
    expect(root.querySelector('[aria-label="Your reviews"]')).toBeNull();
  });

  it('Delete removes a review and updates the entry’s summary', async () => {
    await signIn('pip');
    await mount();
    const id = await userId();
    const target = mineOf(id).find((r) => r.state === 'live')!;
    const before = summarize(getReviewsProvider().getSnapshot(), target.entryKey).count;
    await click(root.querySelector(`#review-${target.id} .review__actions button`) ?? undefined);
    expect(getReviewsProvider().getSnapshot().some((r) => r.id === target.id)).toBe(false);
    expect(summarize(getReviewsProvider().getSnapshot(), target.entryKey).count).toBe(before - 1);
    expect(document.activeElement).toBe(root.querySelector('[aria-label="Your reviews"] h2'));
  });

  it('deleting the account removes that profile’s reviews only', async () => {
    await signIn('pip');
    await mount();
    const id = await userId();
    const others = getReviewsProvider().getSnapshot().filter((r) => r.authorId !== id).length;
    await click(button('Delete local account'));
    await click(button('Confirm delete'));
    expect(mineOf(id)).toHaveLength(0);
    expect(getReviewsProvider().getSnapshot()).toHaveLength(others);
    expect(others).toBeGreaterThan(0);
  });

  it('Reset sample reviews restores the seed and keeps reviews readers wrote', async () => {
    await signIn('pip');
    await mount();
    const id = await userId();
    const provider = getReviewsProvider();
    const mine = mineOf(id).find((r) => r.state === 'live')!;
    await provider.remove(mine.id);
    const written = await provider.add({ entryKey: 'r/spell/unlisted', author: 'someone' }, { rating: 4, text: 'A comment that is comfortably long enough.' });
    expect(written.ok).toBe(true);
    await click(button('Reset sample reviews'));
    const all = provider.getSnapshot();
    expect(all.some((r) => r.authorId === id && r.entryKey === mine.entryKey && r.seeded)).toBe(true);
    expect(all.some((r) => r.entryKey === 'r/spell/unlisted')).toBe(true);
    expect(all.filter((r) => r.entryKey !== 'r/spell/unlisted')).toHaveLength(SEED_REVIEWS.length);
  });
});
