// A detail page's hero actions (docs/site.md#detail-page): the Collection button (primary) and
// Copy link (ghost with a link icon), which copies the page's URL and confirms or reports refusal
// in the toast. Both need JavaScript, so the island renders once hydrated; on phones they share
// the row's width.
import { useEffect, useState } from 'preact/hooks';
import { copyLink } from '../../lib/detail.ts';
import LinkIcon from '../../icons/Link.tsx';
import EntryCart from '../cart/EntryCart.tsx';
import Button from '../shared/Button.tsx';
import './detail.css';

export interface EntryActionsProps {
  entry: { ruleset: string; type: string; id: string; name: string };
  /** Renders before hydration; for tests. */
  ready?: boolean;
}

export default function EntryActions({ entry, ready: initial = false }: EntryActionsProps) {
  const [ready, setReady] = useState(initial);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return (
    <div class="entry-detail__actions">
      <EntryCart entry={entry} ready />
      <Button variant="ghost" onClick={() => void copyLink()}>
        <LinkIcon />
        Copy link
      </Button>
    </div>
  );
}
