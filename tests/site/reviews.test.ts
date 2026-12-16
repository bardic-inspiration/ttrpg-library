// @vitest-environment happy-dom
// The review store, its gates, the rating formula, and the seed (docs/site/reviews.md).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_ACCOUNTS } from '#site/lib/auth/local-provider.ts';
import type { StorageBackend, UserProfile } from '#site/lib/auth/types.ts';
import { createLocalReviewsProvider, REVIEWS_EVENT, REVIEWS_STORAGE_KEY } from '#site/lib/reviews/local-provider.ts';
import { commentProblem, isReviewable, reviewBlock } from '#site/lib/reviews/rules.ts';
import { SEED_REVIEWS, seedToReviews } from '#site/lib/reviews/seed.ts';
import { MIN_REVIEWS_RANKED, rankedEntries, summarize } from '#site/lib/reviews/summary.ts';
import { MAX_COMMENT, MIN_COMMENT, type Review } from '#site/lib/reviews/types.ts';

const ROOT = join(import.meta.dirname, '../..');
const profile = (username: string): UserProfile => {
  const { password: _password, ...p } = DEMO_ACCOUNTS.find((a) => a.username === username)!;
  return p;
};
const pip = profile('pip');
const sable = profile('sable');
const archivist = profile('archivist');
const text = 'A comment that is comfortably long enough.';

function memoryStore(): StorageBackend & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}
const blocked: StorageBackend = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('SecurityError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

let current: UserProfile | null;
const make = (store: StorageBackend | null = memoryStore(), seed = SEED_REVIEWS) =>
  createLocalReviewsProvider({ store, seed, currentUser: () => current });
const target = { entryKey: 'r/spell/x', author: 'someone' };

beforeEach(() => {
  current = pip;
});

describe('store', () => {
  it('seeds on the first read only', async () => {
    const store = memoryStore();
    const first = make(store);
    expect(first.getSnapshot()).toHaveLength(SEED_REVIEWS.length);
    expect(store.data.has(REVIEWS_STORAGE_KEY)).toBe(true);
    await first.remove(first.getSnapshot().find((r) => r.authorId === pip.id)!.id);
    expect(make(store).getSnapshot()).toHaveLength(SEED_REVIEWS.length - 1);
  });

  it('is shared by a guest and two signed-in profiles', async () => {
    const store = memoryStore();
    current = pip;
    await make(store).add(target, { rating: 4, text });
    for (const user of [null, sable]) {
      current = user;
      expect(make(store).getSnapshot().some((r) => r.entryKey === target.entryKey && r.authorId === pip.id)).toBe(true);
    }
  });

  it('falls back to memory when storage is blocked', async () => {
    const provider = make(blocked, []);
    expect((await provider.add(target, { rating: 5, text })).ok).toBe(true);
    expect(provider.getSnapshot()).toHaveLength(1);
  });

  it('drops a malformed stored record', () => {
    const store = memoryStore();
    const good = seedToReviews(SEED_REVIEWS.slice(0, 1))[0]!;
    store.data.set(
      REVIEWS_STORAGE_KEY,
      JSON.stringify([good, { ...good, id: 'rev-x', rating: 9 }, { ...good, id: 'rev-y', text: '' }, { ...good, id: 'rev-z', state: 'gone' }, null]),
    );
    expect(make(store).getSnapshot().map((r) => r.id)).toEqual([good.id]);
  });

  it('resets sample reviews and keeps reviews readers wrote', async () => {
    const provider = make();
    await provider.add(target, { rating: 3, text });
    const sample = provider.getSnapshot().find((r) => r.seeded)!;
    await provider.remove(provider.getSnapshot().find((r) => r.authorId === pip.id && r.seeded)!.id);
    await provider.resetSeed();
    const after = provider.getSnapshot();
    expect(after.filter((r) => r.seeded)).toHaveLength(SEED_REVIEWS.length);
    expect(after.filter((r) => !r.seeded)).toHaveLength(1);
    expect(sample).toBeTruthy();
    expect(new Set(after.map((r) => r.id)).size).toBe(after.length);
  });

  it('announces its own changes and another tab\'s', async () => {
    const provider = make();
    let calls = 0;
    const stop = provider.subscribe(() => calls++);
    const events: Event[] = [];
    window.addEventListener(REVIEWS_EVENT, (e) => events.push(e));
    await provider.add(target, { rating: 4, text });
    expect(calls).toBe(1);
    expect(events).toHaveLength(1);
    window.dispatchEvent(new StorageEvent('storage', { key: REVIEWS_STORAGE_KEY }));
    expect(calls).toBe(2);
    stop();
    window.dispatchEvent(new StorageEvent('storage', { key: REVIEWS_STORAGE_KEY }));
    expect(calls).toBe(2);
  });
});

describe('rules', () => {
  const entry = { author: 'bardic-inspiration' };
  const key = 'r/spell/x';
  const mine = { ...seedToReviews(SEED_REVIEWS.slice(0, 1))[0]!, entryKey: key, authorId: pip.id };

  it('gives every block code', () => {
    expect(reviewBlock(null, entry, key, [])).toBe('guest');
    expect(reviewBlock({ ...pip, role: 'nobody' as never }, entry, key, [])).toBe('forbidden');
    expect(reviewBlock(pip, { author: 'publisher' }, key, [])).toBe('official');
    expect(reviewBlock(pip, { author: 'pip' }, key, [])).toBe('own-entry');
    expect(reviewBlock(pip, entry, key, [mine])).toBe('already-reviewed');
    expect(reviewBlock(pip, entry, key, [{ ...mine, state: 'removed' }])).toBe('already-reviewed');
    expect(reviewBlock(pip, entry, key, [])).toBeNull();
    expect(isReviewable({ author: 'publisher' })).toBe(false);
  });

  it('bounds a comment', () => {
    expect(commentProblem('x'.repeat(MIN_COMMENT - 1))).toBe('too-short');
    expect(commentProblem(' '.repeat(10) + 'x'.repeat(MIN_COMMENT - 1))).toBe('too-short');
    expect(commentProblem('x'.repeat(MIN_COMMENT))).toBeNull();
    expect(commentProblem('x'.repeat(MAX_COMMENT + 1))).toBe('too-long');
  });

  it('refuses a review that breaks a rule', async () => {
    const provider = make(memoryStore(), []);
    expect(await provider.add({ ...target, author: 'publisher' }, { rating: 4, text })).toEqual({ ok: false, code: 'official' });
    expect(await provider.add(target, { rating: 4, text: 'short' })).toEqual({ ok: false, code: 'too-short' });
    expect(await provider.add(target, { rating: 6, text })).toEqual({ ok: false, code: 'invalid-rating' });
    current = null;
    expect(await provider.add(target, { rating: 4, text })).toEqual({ ok: false, code: 'guest' });
    current = pip;
    await provider.add(target, { rating: 4, text });
    expect(await provider.add(target, { rating: 4, text })).toEqual({ ok: false, code: 'already-reviewed' });
  });

  it('lets a profile report another\'s review once, never its own', async () => {
    const provider = make(memoryStore(), []);
    const { review } = (await provider.add(target, { rating: 4, text })) as { review: Review };
    expect(await provider.report(review.id)).toEqual({ ok: false, code: 'own-review' });
    current = sable;
    expect((await provider.report(review.id)).ok).toBe(true);
    expect(await provider.report(review.id)).toEqual({ ok: false, code: 'already-reported' });
    current = null;
    expect(await provider.report(review.id)).toEqual({ ok: false, code: 'guest' });
  });

  it('gates keep and takedown on moderate, and restore on admin', async () => {
    const provider = make(memoryStore(), []);
    const { review } = (await provider.add(target, { rating: 4, text })) as { review: Review };
    expect(await provider.takedown(review.id)).toEqual({ ok: false, code: 'forbidden' });
    expect(await provider.keep(review.id)).toEqual({ ok: false, code: 'forbidden' });
    current = sable;
    expect((await provider.takedown(review.id)).ok).toBe(true);
    expect(await provider.restore(review.id)).toEqual({ ok: false, code: 'forbidden' });
    current = archivist;
    expect((await provider.restore(review.id)).ok).toBe(true);
    expect((await provider.keep(review.id)).ok).toBe(true);
  });

  it('lets only the author edit or delete, and deleteBy only the owner or an admin', async () => {
    const provider = make(memoryStore(), []);
    const { review } = (await provider.add(target, { rating: 4, text })) as { review: Review };
    expect((await provider.edit(review.id, { rating: 2, text })).ok).toBe(true);
    current = sable;
    expect(await provider.edit(review.id, { rating: 1, text })).toEqual({ ok: false, code: 'not-author' });
    expect(await provider.remove(review.id)).toEqual({ ok: false, code: 'not-author' });
    expect(await provider.deleteBy(pip.id)).toBe(0);
    current = pip;
    expect(await provider.deleteBy(pip.id)).toBe(1);
  });
});

describe('summary', () => {
  const rev = (entryKey: string, rating: number, state: 'live' | 'removed' = 'live', n = 0): Review => ({
    id: `rev-${entryKey}-${n}`,
    entryKey,
    authorId: `a${n}`,
    authorName: 'A',
    rating: rating as Review['rating'],
    text,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: null,
    state,
    reports: [],
  });
  const many = (key: string, ratings: number[]) => ratings.map((r, i) => rev(key, r, 'live', i));

  it('ignores removed reviews, and its histogram sums to the count', () => {
    const s = summarize([...many('a/b/c', [5, 4, 4]), rev('a/b/c', 1, 'removed', 9)], 'a/b/c');
    expect(s.count).toBe(3);
    expect(s.histogram).toEqual([0, 0, 0, 2, 1]);
    expect(s.histogram.reduce((a, b) => a + b, 0)).toBe(s.count);
    expect(s.mean).toBeCloseTo(13 / 3);
    expect(summarize([], 'a/b/c')).toEqual({ count: 0, mean: 0, histogram: [0, 0, 0, 0, 0] });
  });

  it('ranks twenty 4.65 reviews above three 5.0 reviews when the rest of the library is lower', () => {
    const twenty = many('a/b/many', [...Array(13).fill(5), ...Array(7).fill(4)]);
    const middling = many('a/b/mid', Array(30).fill(3));
    const ranked = rankedEntries([...twenty, ...many('a/b/few', [5, 5, 5]), ...middling]);
    expect(ranked.map((e) => e.entryKey)).toEqual(['a/b/many', 'a/b/few', 'a/b/mid']);
  });

  it('leaves out entries under the minimum, filters by type, and breaks ties by count then name', () => {
    expect(rankedEntries(many('a/b/few', Array(MIN_REVIEWS_RANKED - 1).fill(5)))).toEqual([]);
    const all = [...many('a/spell/z', [4, 4, 4]), ...many('a/spell/a', [4, 4, 4]), ...many('a/item/m', [4, 4, 4, 4])];
    const names = (type?: string) => rankedEntries(all, { type }).map((e) => e.entryKey);
    expect(names()).toEqual(['a/item/m', 'a/spell/a', 'a/spell/z']);
    expect(names('spell')).toEqual(['a/spell/a', 'a/spell/z']);
  });
});

describe('seed', () => {
  const entryFor = (key: string): { author?: string } | null => {
    const file = join(ROOT, 'content', `${key.split('/')[0]}/${key.split('/')[1]}/${key.split('/')[2]}.json`);
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { author?: string }) : null;
  };

  it('points at real homebrew entries', () => {
    for (const s of SEED_REVIEWS) {
      const entry = entryFor(s.entry);
      expect(entry, s.entry).not.toBeNull();
      expect(isReviewable(entry!), s.entry).toBe(true);
    }
  });

  it('has whole ratings, comments within bounds, and one review per author per entry', () => {
    const pairs = new Set<string>();
    for (const s of SEED_REVIEWS) {
      expect([1, 2, 3, 4, 5]).toContain(s.rating);
      expect(commentProblem(s.text), s.text).toBeNull();
      const pair = `${s.entry}|${s.author}`;
      expect(pairs.has(pair), pair).toBe(false);
      pairs.add(pair);
    }
  });

  it('covers every state a page shows', () => {
    const reviews = seedToReviews();
    const entries = new Set(reviews.map((r) => r.entryKey));
    expect(entries.size).toBeGreaterThanOrEqual(12);
    expect(new Set([...entries].map((k) => k.split('/')[1])).size).toBeGreaterThanOrEqual(4);
    expect(reviews.some((r) => r.state === 'live' && r.reports.length > 0)).toBe(true);
    expect(reviews.some((r) => r.state === 'removed')).toBe(true);
    expect(reviews.some((r) => r.authorId === pip.id)).toBe(true);
    const ranked = rankedEntries(reviews).map((e) => e.entryKey);
    expect(ranked.length).toBeGreaterThanOrEqual(3);
    expect([...entries].some((k) => !ranked.includes(k) && summarize(reviews, k).count > 0)).toBe(true);
  });
});
