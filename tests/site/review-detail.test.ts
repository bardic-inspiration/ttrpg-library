// @vitest-environment happy-dom
// The detail page's reviews (docs/site/reviews.md#on-the-detail-page): the rating link, the section's reader
// states, posting, editing, reporting, hiding, the histogram filter, the sorts, and the margin entry.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import RatingLink from '#site/components/reviews/RatingLink.tsx';
import ReviewsSection from '#site/components/reviews/ReviewsSection.tsx';
import { OPEN_AUTH_DIALOG_EVENT } from '#site/lib/auth/dialog-event.ts';
import { getAuthProvider, resetAuthProvider } from '#site/lib/auth/provider.ts';
import { getReviewsProvider, resetReviewsProvider } from '#site/lib/reviews/provider.ts';
import { summarize } from '#site/lib/reviews/summary.ts';

const entry = { ruleset: 'dnd-5e-2024', type: 'spell', id: 'no-such-spell', name: 'No Such Spell', author: 'someone' };
const key = 'dnd-5e-2024/spell/no-such-spell';
const text = 'A comment that is comfortably long enough.';
let root: HTMLDivElement;

const flush = () => act(async () => {});
async function signIn(username: string | null) {
  const auth = getAuthProvider();
  if (username) await auth.signIn({ username, password: 'demo' });
  else await auth.signOut();
  await flush();
}
async function mount(props: Record<string, unknown> = {}) {
  await act(async () => {
    render(h('div', null,
      h(RatingLink, { entryKey: key }),
      h('h2', { id: 'reviews' }),
      h(ReviewsSection, { entry, ready: true, ...props }),
    ), root);
  });
  await flush();
}
const button = (label: string) => [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
const click = async (el: Element | undefined) => {
  expect(el).toBeDefined();
  await act(async () => (el as HTMLElement).click());
  await flush();
};
async function post(rating: number, comment: string) {
  await click(root.querySelectorAll('.rating-input__star')[rating - 1]);
  const area = root.querySelector('textarea')!;
  await act(async () => {
    area.value = comment;
    area.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await click(button('Post review'));
}
const link = () => root.querySelector('.entry-detail__rating')!.textContent;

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

describe('rating link', () => {
  it('defers any judgement about an empty store until the first browser snapshot', async () => {
    const page = document.createElement('div');
    page.innerHTML = renderToString(h(RatingLink, { entryKey: key }));
    const before = page.querySelector('a')!;
    expect(before.getAttribute('href')).toBe('#reviews');
    await mount();
    expect(before.textContent).not.toBe(link());
  });

  it('keeps the visible mean and count together in the accessible name for voice control', async () => {
    await signIn('pip');
    await mount();
    await post(4, text);
    const anchor = root.querySelector<HTMLAnchorElement>('.entry-detail__rating')!;
    const visible = anchor.querySelector(':not([aria-hidden])')!.textContent!.trim();
    expect(visible).toContain('4.0');
    expect(anchor.getAttribute('aria-label') ?? anchor.textContent).toContain(visible);
  });

  it('links to the section', async () => {
    await act(async () => render(h(RatingLink, { entryKey: key }), root));
    await flush();
    expect(root.querySelector('a.entry-detail__rating')!.getAttribute('href')).toBe('#reviews');
  });
});

describe('reader states', () => {
  it('shows a guest the sign-in button, which opens the auth dialog', async () => {
    await mount();
    expect(root.querySelector('textarea')).toBeNull();
    let mode: string | undefined;
    window.addEventListener(OPEN_AUTH_DIALOG_EVENT, (e) => (mode = (e as CustomEvent).detail.mode), { once: true });
    await click(button('Sign in to write a review'));
    expect(mode).toBe('signin');
  });

  it('shows a signed-in reader the form', async () => {
    await signIn('pip');
    await mount();
    expect(root.querySelector('textarea')).not.toBeNull();
    expect(root.textContent).toContain('Comment (required, 20 characters or more)');
    expect(root.querySelector('a[href$="review-guidelines/"]')).not.toBeNull();
  });

  it("tells the entry's author they can't review it", async () => {
    await signIn('pip');
    await mount({ entry: { ...entry, author: 'pip' } });
    expect(root.textContent).toContain("You can't review your own entry.");
    expect(root.querySelector('textarea')).toBeNull();
  });

  it('switches the form state with the profile, without a reload', async () => {
    await mount();
    expect(root.textContent).toContain('Sign in to write a review');
    await signIn('pip');
    expect(root.querySelector('textarea')).not.toBeNull();
    await signIn(null);
    expect(root.textContent).toContain('Sign in to write a review');
  });
});

describe('summary', () => {
  it('says an entry has no reviews yet, then shows its rating', async () => {
    await signIn('pip');
    await mount();
    const tally = () => root.querySelector('.rating-tally')!;
    expect(tally().textContent).toContain('No reviews yet');
    expect(tally().querySelector('.rating')).toBeNull();
    expect(tally().querySelector('.rating-tally__bars')).toBeNull();

    await post(4, text);
    expect(tally().textContent).not.toContain('No reviews yet');
    expect(tally().textContent).toContain('4.0 out of 5, 1 review');
    expect(tally().querySelectorAll('.rating-tally__row:disabled')).toHaveLength(4);
    expect(tally().querySelectorAll('.rating-tally__row:not(:disabled)')).toHaveLength(1);
  });
});

describe('posting', () => {
  it('needs a rating and 20 characters, then updates the summary, histogram, and hero link', async () => {
    await signIn('pip');
    await mount();
    expect(link()).toContain('No reviews yet');
    await click(button('Post review'));
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('rating');
    expect(document.activeElement).toBe(root.querySelector('.rating-input__star'));
    await click(root.querySelectorAll('.rating-input__star')[3]);
    await click(button('Post review'));
    expect(root.querySelector('[role="alert"]')!.textContent).toContain('at least 20');
    expect(document.activeElement).toBe(root.querySelector('textarea'));
    expect(root.querySelector('textarea')!.getAttribute('aria-invalid')).toBe('true');
    expect(summarize(getReviewsProvider().getSnapshot(), key).count).toBe(0);

    await post(4, text);
    expect(summarize(getReviewsProvider().getSnapshot(), key).count).toBe(1);
    expect(link()).toContain('★ 4.0 · 1 review');
    expect(root.textContent).toContain(text);
    expect(root.querySelector('textarea')).toBeNull();
    expect(root.querySelector('.rating-tally__row[aria-pressed]')).not.toBeNull();
  });

  it('keeps unsaved comments with the profile that is writing and validates trimmed limits', async () => {
    await signIn('pip');
    await mount();
    await post(4, '  ' + 'x'.repeat(19));
    expect(document.activeElement).toBe(root.querySelector('textarea'));
    await signIn('sable');
    expect(root.querySelector('textarea')?.value).toBe('');
    expect(root.querySelector('[role=alert]')).toBeNull();
    await post(5, 'x'.repeat(2001));
    expect(document.activeElement).toBe(root.querySelector('textarea'));
    await post(5, '  ' + 'x'.repeat(2000) + '  ');
    expect(root.querySelector('.review__text')?.textContent).toBe('x'.repeat(2000));
  });

  it("shows another profile's review to the next reader", async () => {
    await signIn('pip');
    await mount();
    await post(5, text);
    await signIn('sable');
    expect(root.textContent).toContain(text);
    expect(root.querySelector('textarea')).not.toBeNull();
  });
});

describe("acting on reviews", () => {
  it('edits and deletes only the author\'s own review', async () => {
    await signIn('pip');
    await mount();
    await post(2, text);
    await click(button('Edit'));
    const area = root.querySelector('textarea')!;
    expect(area.value).toBe(text);
    expect(document.activeElement).toBe(root.querySelector('.rating-input__star[aria-pressed=true]'));
    await click(root.querySelectorAll('.rating-input__star')[4]);
    await click(button('Save review'));
    const mine = getReviewsProvider().getSnapshot().find((r) => r.entryKey === key)!;
    expect(mine.rating).toBe(5);
    expect(mine.updatedAt).not.toBeNull();
    expect(document.activeElement).toBe(root.querySelector('.reviews__yours .review'));
    expect(root.querySelector('time')!.dateTime).toBe(mine.updatedAt);

    await signIn('sable');
    expect(button('Edit')).toBeUndefined();
    expect(button('Delete')).toBeUndefined();
    await signIn('pip');
    await click(button('Delete'));
    expect(document.activeElement).toBe(root.querySelector('#reviews'));
    expect(getReviewsProvider().getSnapshot().some((r) => r.entryKey === key)).toBe(false);
  });

  it('reports once per profile, and only moderators get Hide', async () => {
    await signIn('pip');
    await mount();
    await post(3, text);
    await signIn('archivist');
    expect(button('Hide')).toBeDefined();
    await click(button('Report'));
    expect(button('Report')).toBeUndefined();
    expect(root.textContent).toContain('Reported');
    expect(document.activeElement).toBe(root.querySelector('.review'));
    expect(getReviewsProvider().getSnapshot().find((r) => r.entryKey === key)!.reports).toHaveLength(1);
    await signIn('demo-nobody');
    await signIn('pip');
    expect(button('Hide')).toBeUndefined();
  });

  it('focuses the selected star on an edit link and never hands an edit to another profile', async () => {
    await signIn('pip');
    await getReviewsProvider().add({ entryKey: key }, { rating: 4, text });
    history.replaceState(null, '', '#reviews-edit');
    try {
      await mount();
      expect(document.activeElement).toBe(root.querySelector('.rating-input__star[aria-pressed=true]'));
      expect(root.querySelector('textarea')?.value).toBe(text);
      await signIn('sable');
      expect(root.querySelector('textarea')?.value).toBe('');
      expect(root.querySelector('.rating-input__star[aria-pressed=true]')).toBeNull();
    } finally {
      history.replaceState(null, '', '/');
    }
  });

  it('shows a hidden review as a tombstone and drops it from the mean and count', async () => {
    await signIn('pip');
    await mount();
    await post(5, text);
    await signIn('sable');
    await click(button('Hide'));
    expect(root.textContent).toContain('Removed by a moderator.');
    expect(root.textContent).not.toContain(text);
    expect(summarize(getReviewsProvider().getSnapshot(), key).count).toBe(0);
    expect(link()).toContain('No reviews yet');
  });
});

describe('list', () => {
  async function seedMany() {
    const base = { entryKey: key, updatedAt: null, state: 'live', reports: [] };
    const rows = [5, 1, 3].map((rating, i) => ({
      ...base,
      id: `rev-${i + 1}`,
      authorId: `seed-r${i}`,
      authorName: `Reader ${i}`,
      rating,
      text: `${text} number ${i}`,
      createdAt: `2026-01-0${i + 1}T00:00:00.000Z`,
    }));
    window.localStorage.setItem('ttrpg-library:reviews', JSON.stringify(rows));
    resetReviewsProvider();
  }
  const order = () => [...root.querySelectorAll('.review__text')].map((n) => n.textContent!.slice(-1));

  it('announces an empty filtered list when the only match is already shown separately', async () => {
    await signIn('pip');
    await mount();
    await post(4, text);
    await click(root.querySelectorAll('.rating-tally__row')[1]);
    expect(root.querySelector('.reviews [role=status]')).not.toBeNull();
    expect(root.querySelectorAll('.review')).toHaveLength(1);
    await click(root.querySelector('.rating-tally .button--link')!);
    expect(root.querySelector('.reviews [role=status]')).toBeNull();
    expect(root.querySelector('.rating-tally [aria-pressed=true]')).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('.rating-tally__row:not(:disabled)'));
  });

  it('keeps recovery available after the last matching review disappears', async () => {
    await seedMany();
    await signIn('sable');
    await mount();
    await click(root.querySelectorAll('.rating-tally__row')[0]);
    await click(button('Hide'));
    expect(root.querySelector('.reviews [role=status]')).not.toBeNull();
    expect(document.activeElement).toBe(root.querySelector('#reviews'));
    await click(root.querySelector('.rating-tally .button--link')!);
    expect(order()).toHaveLength(2);
    expect(root.querySelector('.review--removed')).not.toBeNull();
  });

  it('drops the filter on complete depletion and keeps the removed review visible', async () => {
    await signIn('pip');
    await mount();
    await post(4, text);
    await signIn('sable');
    await click(root.querySelectorAll('.rating-tally__row')[1]);
    await click(button('Hide'));
    expect(root.querySelector('.rating-tally button')).toBeNull();
    expect(root.querySelector('.review--removed')).not.toBeNull();
    await post(2, text);
    expect(root.querySelector('.rating-tally [aria-pressed=true]')).toBeNull();
    expect(root.querySelector('.review--removed')).not.toBeNull();
  });

  it('sorts by highest, newest, and lowest', async () => {
    await seedMany();
    await mount();
    expect(order()).toEqual(['2', '1', '0']);
    await click(button('Highest'));
    expect(order()).toEqual(['0', '2', '1']);
    await click(button('Lowest'));
    expect(order()).toEqual(['1', '2', '0']);
  });

  it('narrows to one rating from the histogram and clears', async () => {
    await seedMany();
    await mount();
    await click(root.querySelectorAll('.rating-tally__row')[0]);
    expect(order()).toEqual(['0']);
    expect(button('5★ only · Clear')).toBeDefined();
    await click(button('5★ only · Clear'));
    expect(order()).toHaveLength(3);
  });

  it('shows the first 10 reviews, then all on request', async () => {
    const row = { entryKey: key, updatedAt: null, state: 'live', reports: [], rating: 4, text, createdAt: '2026-01-01T00:00:00.000Z' };
    const rows = Array.from({ length: 12 }, (_, i) => ({ ...row, id: `rev-${i + 1}`, authorId: `seed-x${i}`, authorName: `Reader ${i}` }));
    window.localStorage.setItem('ttrpg-library:reviews', JSON.stringify(rows));
    resetReviewsProvider();
    await mount();
    expect(root.querySelectorAll('.review')).toHaveLength(10);
    await click(button('Show all 12'));
    expect(root.querySelectorAll('.review')).toHaveLength(12);
    expect(document.activeElement).toBe(root.querySelectorAll('.review')[10]);
  });
});
