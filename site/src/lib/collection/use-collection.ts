// The Collection as Preact state (docs/site/gallery.md#gallery "Collection and set actions"): read from the browser
// once the island mounts, and kept in step with every change, in this page or another tab.
import { useEffect, useState } from 'preact/hooks';
import { onCollectionChange, readCollection } from '#site/lib/collection/store.ts';

/** The Collection's keys, in the order they were added; empty until the island mounts. */
export function useCollection(): string[] {
  const [keys, setKeys] = useState<string[]>([]);
  useEffect(() => {
    setKeys(readCollection());
    return onCollectionChange(() => setKeys(readCollection()));
  }, []);
  return keys;
}
