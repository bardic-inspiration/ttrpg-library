// A detail page's Collection button (docs/site/detail.md#detail-page, docs/site/collection.md#the-collection), which a
// type list's preview pane shows too, as a secondary button: the
// primary button "Add to collection" with a plus, which reads "In collection" with a check, pressed,
// while the entry is collected. Pressing it adds the entry to the end of the Collection or removes
// it, and the toast says so. It needs JavaScript, so it renders only once the island hydrates;
// without it the page shows none.
import { useEffect, useState } from 'preact/hooks';
import { collectionKey } from '#site/lib/collection/store.ts';
import { collect } from '#site/lib/collection/view.ts';
import CheckIcon from '#site/icons/Check.tsx';
import PlusIcon from '#site/icons/Plus.tsx';
import Button from '../shared/Button.tsx';
import { useCollection } from '#site/lib/collection/use-collection.ts';
import './collection.css';

export interface CollectButtonProps {
  entry: { ruleset: string; type: string; id: string; name: string };
  /** Primary on a detail page; secondary in the preview pane, beside Open page. */
  variant?: 'primary' | 'secondary';
  class?: string;
  /** Renders before hydration; for tests. */
  ready?: boolean;
}

export default function CollectButton({ entry, variant = 'primary', class: extra, ready: initial = false }: CollectButtonProps) {
  const [ready, setReady] = useState(initial);
  const collection = useCollection();
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  const key = collectionKey(entry);
  const collected = collection.includes(key);
  return (
    <Button variant={variant} class={extra ? `collect-button ${extra}` : 'collect-button'} aria-pressed={collected} onClick={() => collect(key, entry.name, !collected)}>
      {collected ? <CheckIcon /> : <PlusIcon />}
      {collected ? 'In collection' : 'Add to collection'}
    </Button>
  );
}
