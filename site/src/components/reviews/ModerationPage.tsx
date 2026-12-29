// The moderation page (docs/site/reviews.md#moderation): a Reviews | Submissions switch, held in the URL as
// `?queue=submissions`. Reviews is the queue of reported reviews and the removed ones: moderators keep or remove a
// reported review; admins restore a removed one. Submissions is the queue of entries authors sent
// (docs/site/user-library.md#moderation). The providers enforce the gates.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import registryJson from '@library/config/types.json' with { type: 'json' };
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { can } from '#site/lib/auth/permissions.ts';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import type { Registry } from '#site/lib/gallery/config.ts';
import { sourceNames } from '#site/lib/gallery/list.ts';
import { getReviewsProvider, type ReviewResult } from '#site/lib/reviews/provider.ts';
import { useReviews } from '#site/lib/reviews/use-reviews.ts';
import { isReported, type Review } from '#site/lib/reviews/types.ts';
import { collectionKey } from '#site/lib/collection/store.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { useFocusAfterRender } from '#site/lib/shared/use-focus.ts';
import type { LibraryRecord } from '#lib/library-index.ts';
import Button from '../shared/Button.tsx';
import { Segmented } from '../shared/Controls.tsx';
import Count from '../shared/Count.tsx';
import PageHero from '../shared/PageHero.tsx';
import Tag from '../shared/Tag.tsx';
import SubmissionsQueue from '../moderation/SubmissionsQueue.tsx';
import ReleaseBar from '../moderation/ReleaseBar.tsx';
import { useSubmissions } from '#site/lib/submissions/use-submissions.ts';
import { pendingCount } from '#site/lib/submissions/view.ts';
import ReviewItem, { ReviewDate } from './ReviewItem.tsx';
import './reviews.css';
import './moderation.css';

export interface ModerationPageProps {
  /** Site base URL ending in `/`. */
  base: string;
  /** The library's records; fetched from `library.json` when not given (tests). */
  records?: LibraryRecord[];
}

type Tab = 'reported' | 'removed';
type Queue = 'reviews' | 'submissions';

/** The queue the URL asks for: `?queue=submissions`, else Reviews. */
const queueFromUrl = (): Queue => {
  try {
    return new URLSearchParams(window.location.search).get('queue') === 'submissions' ? 'submissions' : 'reviews';
  } catch {
    return 'reviews';
  }
};

const oldestReport = (r: Review): string => r.reports.map((x) => x.at).sort()[0] ?? '';

export default function ModerationPage({ base, records: given }: ModerationPageProps) {
  const { user, ready, isLocalScaffold } = useAuth();
  const reviews = useReviews();
  const [tab, setTab] = useState<Tab>('reported');
  const [queue, setQueue] = useState<Queue>(queueFromUrl);
  const { submissions, events, releases } = useSubmissions();
  const [records, setRecords] = useState<LibraryRecord[]>(given ?? []);
  const sources = useMemo(() => sourceNames(records, registryJson as unknown as Registry), [records]);
  const page = useRef<HTMLDivElement>(null);
  const focusAfterRender = useFocusAfterRender();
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
        <PageHero size="tool" gilt inset eyebrow="Account" name="Moderation" />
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
  const act = (index: number, operation: Promise<ReviewResult>, message: string) =>
    void operation.then((result) => {
      if (!result.ok) return showToast('That could not be done.');
      showToast(message);
      focusAfterRender(() => {
        const items = page.current?.querySelectorAll<HTMLElement>('.moderation__row');
        if (items?.length) return items[Math.min(index, items.length - 1)];
        return page.current?.querySelector<HTMLElement>('.moderation__empty');
      });
    });

  const entryLine = (r: Review) => {
    const record = byKey.get(r.entryKey);
    return (
      <p class="moderation__entry">
        {record ? <a href={record.url}>{record.name}</a> : <span>{r.entryKey}</span>}
        <Tag variant="short" official={false} />
        {record && <span class="meta">{sources.get(record.url)}</span>}
      </p>
    );
  };
  // The moderator reads the stored text, so a removed review is shown as it was written.
  const asWritten = (r: Review): Review => ({ ...r, state: 'live' });

  const rows = tab === 'reported' ? reported : removed;
  const switchQueue = (next: Queue) => {
    setQueue(next);
    try {
      const url = new URL(window.location.href);
      if (next === 'submissions') url.searchParams.set('queue', 'submissions');
      else url.searchParams.delete('queue');
      window.history.replaceState(window.history.state, '', url);
    } catch {
      // No history to write to: the switch still changes the page.
    }
  };
  return (
    <div ref={page} class="moderation">
      <PageHero
        size="tool"
        gilt
        inset
        eyebrow="Account"
        name="Moderation"
        summary={<><a href={`${base}review-guidelines/`}>Review guidelines</a> · <a href={`${base}content-policy/`}>Content policy</a></>}
        footer={
          <div class="page-hero__links">
            <Segmented
              label="Moderation queue"
              class="moderation__switch"
              value={queue}
              onChange={switchQueue}
              options={[
                { value: 'reviews', children: <>Reviews <Count value={reported.length} hint="reported reviews" /></> },
                { value: 'submissions', children: <>Submissions <Count value={pendingCount(submissions)} hint="pending submissions" /></> },
              ]}
            />
          </div>
        }
      />
      <h2 class="visually-hidden">{queue === 'submissions' ? 'Submissions' : tab === 'reported' ? 'Reported reviews' : 'Removed reviews'}</h2>
      {queue === 'submissions' ? (
        <SubmissionsQueue
          base={base}
          user={user!}
          submissions={submissions}
          events={events}
          records={records}
          footer={(filter) => filter === 'approved' && <ReleaseBar user={user!} submissions={submissions} releases={releases} local={isLocalScaffold} />}
        />
      ) : (
        <>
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
            <p class="moderation__empty" role="status">{tab === 'reported' ? 'Queue is clear.' : 'Nothing removed.'}</p>
          ) : (
            <ul class="moderation__list">
              {rows.map((r, index) => (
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
                      <Button variant="secondary" onClick={() => act(index, provider.keep(r.id), 'Review kept')}>
                        Keep
                      </Button>
                      <Button variant="secondary" onClick={() => act(index, provider.takedown(r.id), 'Review removed')}>
                        Remove
                      </Button>
                    </div>
                  ) : (
                    <div class="moderation__actions">
                      <span class="meta">
                        {r.removedBy ? `Removed by ${r.removedBy}` : 'Removed'}
                        {r.removedAt && <> · <ReviewDate iso={r.removedAt} /></>}
                      </span>
                      {admin && (
                        <Button variant="secondary" onClick={() => act(index, provider.restore(r.id), 'Review restored')}>
                          Restore
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
