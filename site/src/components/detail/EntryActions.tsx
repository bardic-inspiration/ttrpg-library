// A detail page's hero actions (docs/site/detail.md#detail-page): the Collection button (primary) and
// Copy link (ghost with a link icon), which copies the page's URL and confirms or reports refusal
// in the toast. Both need JavaScript, so the island renders once hydrated; on phones they share
// the row's width.
import { useEffect, useState } from 'preact/hooks';
import CollectButton from '../collection/CollectButton.tsx';
import { LinkButton } from '../shared/Button.tsx';
import CopyLinkButton from '../shared/CopyLinkButton.tsx';
import './detail.css';

export interface EntryActionsProps {
  entry: { ruleset: string; type: string; id: string; name: string };
  /** The create page opening this entry as a copy, for a type with a form. */
  copyHref?: string;
  /** Renders before hydration; for tests. */
  ready?: boolean;
}

export default function EntryActions({ entry, copyHref, ready: initial = false }: EntryActionsProps) {
  const [ready, setReady] = useState(initial);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return (
    <div class="entry-detail__actions">
      <CollectButton entry={entry} ready />
      <CopyLinkButton variant="labeled" />
      {copyHref !== undefined && <LinkButton variant="ghost" href={copyHref}>Make a copy</LinkButton>}
    </div>
  );
}
