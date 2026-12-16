// A homebrew entry's Reviews section (docs/site/reviews.md#on-the-detail-page): the summary and histogram, a sort,
// the list, and whatever the reader may do next (sign in, write, edit their own, or nothing).
// The heading is static in EntrySheet; this island renders under it.
import { useEffect, useState } from 'preact/hooks';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { can } from '#site/lib/auth/permissions.ts';
import { getReviewsProvider, type ReviewResult } from '#site/lib/reviews/provider.ts';
import { reviewBlock } from '#site/lib/reviews/rules.ts';
import { summarize } from '#site/lib/reviews/summary.ts';
import { useReviews } from '#site/lib/reviews/use-reviews.ts';
import type { Review, StarRating } from '#site/lib/reviews/types.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import Button from '../shared/Button.tsx';
import { Segmented } from '../shared/Controls.tsx';
import RatingSummary from './RatingSummary.tsx';
import ReviewForm from './ReviewForm.tsx';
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

const FAILURES: Record<string, string> = {
  'too-short': 'Write at least 20 characters.',
  'too-long': 'Keep it to 2000 characters or fewer.',
};

export default function ReviewsSection({ entry, ready: initial = false }: ReviewsSectionProps) {
  const [ready, setReady] = useState(initial);
  useEffect(() => setReady(true), []);
  // The profile's Edit link arrives on `#reviews-edit`: open the reader's own review in the form.
  const [wantsEdit, setWantsEdit] = useState(() => typeof location !== 'undefined' && location.hash === '#reviews-edit');
  const { user } = useAuth();
  const reviews = useReviews();
  const [sort, setSort] = useState<Sort>('newest');
  const [only, setOnly] = useState<StarRating | null>(null);
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const entryKey = `${entry.ruleset}/${entry.type}/${entry.id}`;
  useEffect(() => {
    if (!focusId) return;
    document.getElementById(`review-${focusId}`)?.focus();
    setFocusId(null);
  }, [focusId, reviews]);
  const ownId = user ? reviews.find((r) => r.entryKey === entryKey && r.authorId === user.id && r.state === 'live')?.id : undefined;
  useEffect(() => {
    if (!wantsEdit || !ownId) return;
    setEditing(true);
    setWantsEdit(false);
    document.getElementById('reviews')?.scrollIntoView();
  }, [wantsEdit, ownId]);
  if (!ready) return null;

  const provider = getReviewsProvider();
  const mine = reviews.filter((r) => r.entryKey === entryKey);
  const summary = summarize(reviews, entryKey);
  const block = reviewBlock(user, entry, entryKey, reviews);
  const own = user ? mine.find((r) => r.authorId === user.id) : undefined;
  const moderator = can(user, 'moderate');
  // The reader's own review sits under "Your review", so the list leaves it out.
  const visible = mine.filter((r) => r !== own && (only === null || (r.state === 'live' && r.rating === only))).sort(SORTS[sort]);
  const shown = all ? visible : visible.slice(0, SHOWN);

  const done = (result: ReviewResult, message: string): string | null => {
    if (!result.ok) return FAILURES[result.code] ?? 'That could not be saved.';
    showToast(message);
    return null;
  };
  const post = async (input: { rating: number; text: string }) => {
    const result = await provider.add({ entryKey, author: entry.author }, input);
    if (result.ok) setFocusId(result.review.id);
    return done(result, 'Review posted');
  };
  const save = async (input: { rating: number; text: string }) => {
    const result = await provider.edit(own!.id, input);
    if (result.ok) {
      setEditing(false);
      setFocusId(result.review.id);
    }
    return done(result, 'Review updated');
  };
  const reportButton = (r: Review) => {
    if (!user || r.authorId === user.id || r.state === 'removed') return null;
    if (r.reports.some((x) => x.by === user.id)) return <span class="review__reported">Reported</span>;
    return (
      <Button variant="ghost" onClick={() => void provider.report(r.id).then((res) => done(res, 'Reported. A moderator will take a look.'))}>
        Report
      </Button>
    );
  };
  const actionsFor = (r: Review) => {
    if (user && r.authorId === user.id && r.state === 'live') {
      return (
        <>
          <Button variant="ghost" onClick={() => setEditing(true)}>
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
        {reportButton(r)}
        {moderator && r.state === 'live' && r.authorId !== user?.id && (
          <Button variant="ghost" onClick={() => void provider.takedown(r.id)}>
            Hide
          </Button>
        )}
      </>
    );
  };

  let formArea;
  if (editing && own) {
    formArea = <ReviewForm initial={{ rating: own.rating, text: own.text }} onSubmit={save} onCancel={() => setEditing(false)} submitLabel="Save review" />;
  } else if (block === 'guest') {
    formArea = (
      <Button variant="secondary" onClick={(e) => openAuthDialog({ mode: 'signin', trigger: e.currentTarget as HTMLElement })}>
        Sign in to write a review
      </Button>
    );
  } else if (block === 'own-entry') {
    formArea = <p class="reviews__note">You can't review your own entry.</p>;
  } else if (block === null) {
    formArea = <ReviewForm onSubmit={post} />;
  } else if (block === 'already-reviewed' && own) {
    formArea = null;
  } else {
    formArea = null;
  }

  return (
    <div class="reviews">
      <RatingSummary summary={summary} only={only} onOnly={setOnly} />
      {own && !editing && (
        <div class="reviews__yours">
          <h3 class="reviews__subhead">Your review</h3>
          <ul class="reviews__list">
            <ReviewItem review={own} own actions={actionsFor(own)} />
          </ul>
        </div>
      )}
      <div class="reviews__form">{formArea}</div>
      {(mine.length > (own ? 1 : 0)) && (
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
            <Button variant="link" onClick={() => setAll(true)}>
              Show all {visible.length}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
