// The count beside the sidebar's Your library link (docs/site/shell.md#contents-sidebar): how many records the active
// profile keeps, read once the island mounts, so the sidebar itself stays static.
import { useUserLibrary } from '#site/lib/user-library/use-user-library.ts';
import Count from '../shared/Count.tsx';

export default function LibraryCount() {
  const n = useUserLibrary().length;
  return n === 0 ? null : <Count variant="plain" value={n} hint={n === 1 ? 'draft or entry' : 'drafts and entries'} />;
}
