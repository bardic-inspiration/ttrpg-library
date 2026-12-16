// A detail page's hero actions (docs/site/detail.md#detail-page): the Collection button (primary) and
// Copy link (ghost with a link icon), which copies the page's URL and confirms or reports refusal
// in the toast, and, on a homebrew entry, the rating link to its reviews. All need JavaScript, so the island renders once hydrated; on phones they share
// the row's width.
import { useEffect, useState } from 'preact/hooks';
import CollectButton from '../collection/CollectButton.tsx';
import CopyLinkButton from '../shared/CopyLinkButton.tsx';
import RatingLink from '../reviews/RatingLink.tsx';
import './detail.css';

export interface EntryActionsProps {
  entry: { ruleset: string; type: string; id: string; name: string };
  /** Shows the rating link (the entry is homebrew and so reviewable). */
  reviewable?: boolean;
  /** Renders before hydration; for tests. */
  ready?: boolean;
}

export default function EntryActions({ entry, reviewable = false, ready: initial = false }: EntryActionsProps) {
  const [ready, setReady] = useState(initial);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return (
    <div class="entry-detail__actions">
      <CollectButton entry={entry} ready />
      <CopyLinkButton variant="labeled" />
      {reviewable && <RatingLink entryKey={`${entry.ruleset}/${entry.type}/${entry.id}`} />}
    </div>
  );
}
