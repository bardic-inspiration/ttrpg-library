// The bookmark (docs/site/collection.md#the-collection): a card's toggle for whether its entry is in the
// Collection, a square icon button pressed while it is. Its accessible name says what pressing it
// does: "Add Aboleth to collection", or "Remove Aboleth from collection".
import { bookmarkLabel } from '#site/lib/collection/view.ts';
import BookmarkIcon from '#site/icons/Bookmark.tsx';
import Button from './Button.tsx';
import './Bookmark.css';

export interface BookmarkProps {
  /** The entry's name, for the accessible name. */
  name: string;
  collected: boolean;
  onChange?: (collected: boolean) => void;
}

export default function Bookmark({ name, collected, onChange }: BookmarkProps) {
  return (
    <Button variant="ghost" class="bookmark" label={bookmarkLabel(name, collected)} aria-pressed={collected} onClick={() => onChange?.(!collected)}>
      <BookmarkIcon filled={collected} />
    </Button>
  );
}
