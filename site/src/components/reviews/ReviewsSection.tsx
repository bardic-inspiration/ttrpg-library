// A homebrew entry's Reviews section (docs/site/reviews.md#on-the-detail-page): the summary and histogram, a sort,
// the list, and whatever the reader may do next (sign in, write, edit their own, or nothing).
// The heading is static in EntrySheet; this island renders under it.
import { useEffect, useRef, useState } from 'preact/hooks';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { can } from '#site/lib/auth/permissions.ts';
import { getReviewsProvider, type ReviewResult } from '#site/lib/reviews/provider.ts';
import { reviewBlock } from '#site/lib/reviews/rules.ts';
import { summarize } from '#site/lib/reviews/summary.ts';
import { useReviewsSnapshot } from '#site/lib/reviews/use-reviews.ts';
import type { Review, StarRating } from '#site/lib/reviews/types.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { useFocusAfterRender } from '#site/lib/shared/use-focus.ts';
import Button from '../shared/Button.tsx';
import { Segmented } from '../shared/Controls.tsx';
import RatingSummary from './RatingSummary.tsx';
import ReviewForm, { COMMENT_ERRORS } from './ReviewForm.tsx';
import ReviewItem from './ReviewItem.tsx';
import './reviews.css';

export interface ReviewsSectionProps {
  entry: { ruleset: string; type: string; id: string; author?: unknown };
  /** Renders before hydration; for tests. */
  ready?: boolean;
}

type Sort = 'highest' | 'newest' | 'lowest';
const SHOWN = 10;

const stamp = (r: Review): string => r.updatedAt ?? r.createdAt;
const SORTS: Record<Sort, (a: Review, b: Review) => number> = {
  newest: (a, b) => stamp(b).localeCompare(stamp(a)),
  highest: (a, b) => b.rating - a.rating || stamp(b).localeCompare(stamp(a)),
  lowest: (a, b) => a.rating - b.rating || stamp(b).localeCompare(stamp(a)),
};

export default function ReviewsSection({ entry, ready: initial = false }: ReviewsSectionProps) {
  const { user, ready } = useAuth();
  const snapshot = useReviewsSnapshot();
  const reviews = snapshot ?? [];
  const [sort, setSort] = useState<Sort>('newest');
  const [filter, setFilter] = useState<StarRating | null>(null);
  const [all, setAll] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const wantsEdit = useRef(typeof location !== 'undefined' && location.hash === '#reviews-edit');
  const focusAfterRender = useFocusAfterRender();

  const entryKey = `${entry.ruleset}/${entry.type}/${entry.id}`;
  const mine = reviews.filter((r) => r.entryKey === entryKey);
  const own = user ? mine.find((r) => r.authorId === user.id) : undefined;
  const ownId = own?.state === 'live' ? own.id : null;
  const editing = editingId !== null && editingId === ownId;
  const summary = summarize(reviews, entryKey);
  const only = summary.count > 0 ? filter : null;
  useEffect(() => {
    if (!summary.count) setFilter(null);
  }, [summary.count]);

  // Consume the profile's edit link on the first snapshot only, never on a later account switch.
  useEffect(() => {
    if (!ready || !snapshot) return;
    if (wantsEdit.current) {
      wantsEdit.current = false;
      setEditingId(ownId);
    } else if (!ownId || ownId !== editingId) setEditingId(null);
  }, [ready, snapshot, ownId, editingId]);
  if (!initial && (!ready || !snapshot)) return null;

  const provider = getReviewsProvider();
  const block = reviewBlock(user, entry, entryKey, reviews);
  const moderator = can(user, 'moderate');
  // The reader's own review sits under "Your review", so the list leaves it out.
  const visible = mine.filter((r) => r !== own && (only === null || (r.state === 'live' && r.rating === only))).sort(SORTS[sort]);
  const shown = all ? visible : visible.slice(0, SHOWN);

  const focusReview = (id: string) => focusAfterRender(() => document.getElementById(`review-${id}`) ?? document.getElementById('reviews'));
  const done = (result: ReviewResult, message: string) => {
    if (result.ok) focusReview(result.review.id);
    showToast(result.ok ? message : 'That could not be saved.');
  };
  const submit = async (input: { rating: number; text: string }) => {
    const result = editing && own ? await provider.edit(own.id, input) : await provider.add({ entryKey, author: entry.author }, input);
    if (!result.ok) {
      return result.code === 'too-short' || result.code === 'too-long' ? COMMENT_ERRORS[result.code] : 'That could not be saved.';
    }
    setEditingId(null);
    done(result, editing ? 'Review updated' : 'Review posted');
    return null;
  };

  const actionsFor = (r: Review) => {
    if (!user || r.state === 'removed') return null;
    if (r.authorId === user.id) {
      return (
        <>
          <Button variant="ghost" onClick={() => setEditingId(r.id)}>
            Edit
          </Button>
          <Button variant="ghost" onClick={() => void provider.remove(r.id).then((res) => done(res, 'Review deleted'))}>
            Delete
          </Button>
        </>
      );
    }
    return (
      <>
        {can(user, 'review') && (
          r.reports.some((x) => x.by === user.id) ? <span class="review__reported">Reported</span> : (
            <Button variant="ghost" onClick={() => void provider.report(r.id).then((res) => done(res, 'Reported. A moderator will take a look.'))}>
              Report
            </Button>
          )
        )}
        {moderator && (
          <Button variant="ghost" onClick={() => void provider.takedown(r.id).then((res) => done(res, 'Review hidden'))}>
            Hide
          </Button>
        )}
      </>
    );
  };

  return (
    <div class="reviews">
      <RatingSummary summary={summary} only={only} onOnly={setFilter} empty={!visible.length} />
      {own && !editing && (
        <div class="reviews__yours">
          <h3 class="reviews__subhead">Your review</h3>
          <ul class="reviews__list">
            <ReviewItem review={own} own actions={actionsFor(own)} />
          </ul>
        </div>
      )}
      {editing && own && (
        <ReviewForm
          key={own.id}
          initial={{ rating: own.rating, text: own.text }}
          onSubmit={submit}
          onCancel={() => {
            setEditingId(null);
            focusReview(own.id);
          }}
          submitLabel="Save review"
        />
      )}
      {block === 'own-entry' && <p class="reviews__note">You can't review your own entry.</p>}
      {block === null && <ReviewForm key={user?.id} onSubmit={submit} />}
      {shown.length > 0 && (
        <>
          <Segmented
            label="Sort reviews"
            value={sort}
            onChange={setSort}
            options={[
              { value: 'highest', children: 'Highest' },
              { value: 'newest', children: 'Newest' },
              { value: 'lowest', children: 'Lowest' },
            ]}
          />
          <ul class="reviews__list">
            {shown.map((r) => (
              <ReviewItem key={r.id} review={r} actions={actionsFor(r)} />
            ))}
          </ul>
          {!all && visible.length > SHOWN && (
            <Button variant="link" onClick={() => {
              setAll(true);
              focusReview(visible[SHOWN]!.id);
            }}>
              Show all {visible.length}
            </Button>
          )}
        </>
      )}
      {block === 'guest' && (
        <Button variant="secondary" onClick={(e) => openAuthDialog({ mode: 'signin', trigger: e.currentTarget as HTMLElement })}>
          Sign in to write a review
        </Button>
      )}
    </div>
  );
}
