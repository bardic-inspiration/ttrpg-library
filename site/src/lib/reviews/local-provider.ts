// The default reviews adapter: one browser-wide store in local storage, shared by every profile
// and the signed-out guest (docs/site/reviews.md#the-store). It doesn't use `scopedKey`. With
// storage blocked, reviews last only for the page.
import { AUTH_EVENT, getAuthProvider } from '#site/lib/auth/provider.ts';
import { can } from '#site/lib/auth/permissions.ts';
import type { StorageBackend, UserProfile } from '#site/lib/auth/types.ts';
import { commentProblem, reviewBlock } from './rules.ts';
import { REVIEWS_EVENT, type ReviewErrorCode, type ReviewResult, type ReviewsProvider } from './provider.ts';
import { SEED_REVIEWS, seedToReviews, type SeedReview } from './seed.ts';
import { parseReview, STAR_RATINGS, type Review, type StarRating } from './types.ts';

/** The local storage key the shared reviews are kept under. */
export const REVIEWS_STORAGE_KEY = 'ttrpg-library:reviews';
export { REVIEWS_EVENT };

export interface LocalReviewsOptions {
  /** Storage to use; `window.localStorage` when omitted, nothing when it is blocked. */
  store?: StorageBackend | null;
  /** The signed-in profile; the active auth provider's session when omitted. */
  currentUser?: () => UserProfile | null;
  seed?: readonly SeedReview[];
  now?: () => Date;
}

function browserStore(): StorageBackend | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Reads stored reviews, dropping any record that isn't fully valid. Null when nothing is stored. */
function parseStored(raw: string | null): Review[] | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(value)) return [];
  return value.map(parseReview).filter((r): r is Review => r !== null);
}

const nextNumber = (reviews: readonly Review[]): number =>
  reviews.reduce((max, r) => Math.max(max, Number(/^rev-(\d+)$/.exec(r.id)?.[1] ?? 0)), 0) + 1;

export function createLocalReviewsProvider(options: LocalReviewsOptions = {}): ReviewsProvider {
  const seed = options.seed ?? SEED_REVIEWS;
  const now = options.now ?? (() => new Date());
  const store = (): StorageBackend | null => (options.store !== undefined ? options.store : browserStore());
  const user = options.currentUser ?? (() => getAuthProvider().getSessionSync()?.user ?? null);
  let cache: Review[] | null = null;
  const listeners = new Set<() => void>();

  function write(reviews: Review[], notify = true): void {
    cache = reviews;
    try {
      store()?.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(reviews));
    } catch {
      // Storage is blocked: the reviews last only for the page.
    }
    if (notify) {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(REVIEWS_EVENT));
      listeners.forEach((l) => l());
    }
  }

  function read(): Review[] {
    const s = store();
    if (s) {
      try {
        const stored = parseStored(s.getItem(REVIEWS_STORAGE_KEY));
        if (stored !== null) {
          cache = stored;
          return stored;
        }
        // First read: nothing is stored yet, so the seed set goes in.
        if (cache === null) {
          const seeded = seedToReviews(seed);
          write(seeded, false);
          return seeded;
        }
        return cache;
      } catch {
        // Storage is blocked: fall through to the page's copy.
      }
    }
    cache ??= seedToReviews(seed);
    return cache;
  }

  const fail = (code: ReviewErrorCode): ReviewResult => ({ ok: false, code });

  const stripRemoval = ({ removedBy: _by, removedAt: _at, ...rest }: Review): Review => rest;

  function change(id: string, apply: (r: Review, all: Review[]) => Review | ReviewErrorCode, gate: (u: UserProfile | null, r: Review) => ReviewErrorCode | null): ReviewResult {
    const all = read();
    const found = all.find((r) => r.id === id);
    if (!found) return fail('not-found');
    const blocked = gate(user(), found);
    if (blocked) return fail(blocked);
    const result = apply(found, all);
    if (typeof result === 'string') return fail(result);
    write(all.map((r) => (r.id === id ? result : r)));
    return { ok: true, review: result };
  }

  const checkInput = (input: { rating: number; text: string }): ReviewErrorCode | null =>
    !STAR_RATINGS.includes(input.rating as StarRating) ? 'invalid-rating' : commentProblem(input.text);

  const signedIn = (u: UserProfile | null): ReviewErrorCode | null => (!u ? 'guest' : !can(u, 'review') ? 'forbidden' : null);

  return {
    getSnapshot: () => [...read()],
    subscribe(listener) {
      listeners.add(listener);
      const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === REVIEWS_STORAGE_KEY) {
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
    async add(target, input) {
      const all = read();
      const u = user();
      const block = reviewBlock(u, target, target.entryKey, all);
      if (block) return fail(block);
      const problem = checkInput(input);
      if (problem) return fail(problem);
      const review: Review = {
        id: `rev-${nextNumber(all)}`,
        entryKey: target.entryKey,
        authorId: u!.id,
        authorName: u!.displayName || u!.username,
        rating: input.rating as StarRating,
        text: input.text.trim(),
        createdAt: now().toISOString(),
        updatedAt: null,
        state: 'live',
        reports: [],
      };
      write([...all, review]);
      return { ok: true, review };
    },
    async edit(id, input) {
      return change(
        id,
        (r) => checkInput(input) ?? { ...r, rating: input.rating as StarRating, text: input.text.trim(), updatedAt: now().toISOString() },
        (u, r) => signedIn(u) ?? (r.authorId !== u!.id ? 'not-author' : null),
      );
    },
    async remove(id) {
      const all = read();
      const found = all.find((r) => r.id === id);
      if (!found) return fail('not-found');
      const u = user();
      const blocked = signedIn(u) ?? (found.authorId !== u!.id ? 'not-author' : null);
      if (blocked) return fail(blocked);
      write(all.filter((r) => r.id !== id));
      return { ok: true, review: found };
    },
    async report(id) {
      return change(
        id,
        (r) => (r.state !== 'live' ? 'wrong-state' : { ...r, reports: [...r.reports, { by: user()!.id, at: now().toISOString() }] }),
        (u, r) => signedIn(u) ?? (r.authorId === u!.id ? 'own-review' : r.reports.some((p) => p.by === u!.id) ? 'already-reported' : null),
      );
    },
    async keep(id) {
      return change(id, (r) => (r.state !== 'live' ? 'wrong-state' : { ...r, reports: [] }), (u) => (can(u, 'moderate') ? null : u ? 'forbidden' : 'guest'));
    },
    async takedown(id) {
      return change(id, (r) => (r.state !== 'live' ? 'wrong-state' : { ...r, state: 'removed' as const, removedBy: user()!.displayName, removedAt: now().toISOString() }), (u) => (can(u, 'moderate') ? null : u ? 'forbidden' : 'guest'));
    },
    async restore(id) {
      return change(id, (r) => (r.state !== 'removed' ? 'wrong-state' : { ...stripRemoval(r), state: 'live' as const, reports: [] }), (u) => (can(u, 'admin') ? null : u ? 'forbidden' : 'guest'));
    },
    async deleteBy(authorId) {
      const u = user();
      if (!u || (u.id !== authorId && !can(u, 'admin'))) return 0;
      const all = read();
      const kept = all.filter((r) => r.authorId !== authorId);
      if (kept.length !== all.length) write(kept);
      return all.length - kept.length;
    },
    async resetSeed() {
      const all = read();
      const written = all.filter((r) => !r.seeded);
      const fresh = seedToReviews(seed, nextNumber(written));
      write([...fresh, ...written]);
    },
  };
}
