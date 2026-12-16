// The moderation page (docs/site/reviews.md#moderation): the queue of reported reviews, and the removed ones.
// Moderators keep or remove a reported review; admins restore a removed one. The provider enforces the gates.
import { useEffect, useState } from 'preact/hooks';
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { can } from '#site/lib/auth/permissions.ts';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import { getReviewsProvider, type ReviewResult } from '#site/lib/reviews/provider.ts';
import { useReviews } from '#site/lib/reviews/use-reviews.ts';
import { isReported, type Review } from '#site/lib/reviews/types.ts';
import { collectionKey } from '#site/lib/collection/store.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import type { LibraryRecord } from '#lib/library-index.ts';
import Button from '../shared/Button.tsx';
import { Segmented } from '../shared/Controls.tsx';
import Count from '../shared/Count.tsx';
import Tag from '../shared/Tag.tsx';
import ReviewItem from './ReviewItem.tsx';
import './reviews.css';
import './moderation.css';

export interface ModerationPageProps {
  /** Site base URL ending in `/`. */
  base: string;
  /** The library's records; fetched from `library.json` when not given (tests). */
  records?: LibraryRecord[];
}

type Tab = 'reported' | 'removed';

const oldestReport = (r: Review): string => r.reports.map((x) => x.at).sort()[0] ?? '';

export default function ModerationPage({ base, records: given }: ModerationPageProps) {
  const { user, ready } = useAuth();
  const reviews = useReviews();
  const [tab, setTab] = useState<Tab>('reported');
  const [records, setRecords] = useState<LibraryRecord[]>(given ?? []);
  useEffect(() => {
    if (given) return;
    fetchFresh(`${base}library.json`)
      .then((res) => (res.ok ? (res.json() as Promise<LibraryRecord[]>) : []))
      .then(setRecords)
      .catch(() => {});
  }, [base, given]);

  if (!ready) return <p class="meta">Loading…</p>;
  if (!can(user, 'moderate')) {
    return (
      <div class="moderation">
        <div class="moderation__notice" role="status">
          <p>Moderators only.</p>
          {!user && (
            <Button variant="secondary" onClick={(e) => openAuthDialog({ mode: 'signin', trigger: e.currentTarget as HTMLElement })}>
              Sign in
            </Button>
          )}
        </div>
      </div>
    );
  }

  const provider = getReviewsProvider();
  const admin = can(user, 'admin');
  const byKey = new Map(records.map((r) => [collectionKey(r), r]));
  const reported = reviews.filter(isReported).sort((a, b) => oldestReport(a).localeCompare(oldestReport(b)));
  const removed = reviews.filter((r) => r.state === 'removed').sort((a, b) => (b.removedAt ?? '').localeCompare(a.removedAt ?? ''));
  const act = (run: () => Promise<ReviewResult>, message: string) =>
    void run().then((res) => showToast(res.ok ? message : 'That could not be done.'));

  const entryLine = (r: Review) => {
    const record = byKey.get(r.entryKey);
    return (
      <p class="moderation__entry">
        {record ? <a href={`${base}${record.url.replace(/^\//, '')}`}>{record.name}</a> : <span>{r.entryKey}</span>}
        <Tag variant="short" official={false} />
        {record && <span class="meta">{record.source ?? record.author}</span>}
      </p>
    );
  };
  // The moderator reads the stored text, so a removed review is shown as it was written.
  const asWritten = (r: Review): Review => ({ ...r, state: 'live' });

  const rows = tab === 'reported' ? reported : removed;
  return (
    <div class="moderation">
      <header class="moderation__head">
        <h1>Moderation</h1>
        <p class="meta">
          <a href={`${base}review-guidelines/`}>Review guidelines</a>
        </p>
      </header>
      <Segmented
        label="Review queue"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'reported', children: <>Reported <Count value={reported.length} variant="plain" hint="reviews" /></> },
          { value: 'removed', children: 'Removed' },
        ]}
      />
      {rows.length === 0 ? (
        <p class="moderation__empty">{tab === 'reported' ? 'Queue is clear.' : 'Nothing removed.'}</p>
      ) : (
        <ul class="moderation__list">
          {rows.map((r) => (
            <li key={r.id} class="moderation__row">
              {entryLine(r)}
              <ul class="reviews__list">
                <ReviewItem review={asWritten(r)} />
              </ul>
              {tab === 'reported' ? (
                <div class="moderation__actions">
                  <span class="meta">
                    {r.reports.length} {r.reports.length === 1 ? 'report' : 'reports'}
                  </span>
                  <Button variant="secondary" onClick={() => act(() => provider.keep(r.id), 'Review kept')}>
                    Keep
                  </Button>
                  <Button variant="secondary" onClick={() => act(() => provider.takedown(r.id), 'Review removed')}>
                    Remove
                  </Button>
                </div>
              ) : (
                <div class="moderation__actions">
                  <span class="meta">{r.removedBy ? `Removed by ${r.removedBy}${r.removedAt ? ` on ${r.removedAt.slice(0, 10)}` : ''}` : 'Removed'}</span>
                  {admin && (
                    <Button variant="secondary" onClick={() => act(() => provider.restore(r.id), 'Review restored')}>
                      Restore
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
