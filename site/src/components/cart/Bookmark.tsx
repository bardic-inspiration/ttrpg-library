// The bookmark (docs/site.md#the-collection): a card's toggle for whether its entry is in the
// Collection, a square icon button pressed while it is. Its accessible name says what pressing it
// does: "Add Aboleth to collection", or "Remove Aboleth from collection".
import { bookmarkLabel } from '#site/lib/collection/view.ts';
import BookmarkIcon from '#site/icons/Bookmark.tsx';
import Button from '../shared/Button.tsx';
import './collection.css';

export interface BookmarkProps {
  /** The entry's name, for the accessible name. */
  name: string;
  inCart: boolean;
  onChange?: (inCart: boolean) => void;
}

export default function Bookmark({ name, inCart, onChange }: BookmarkProps) {
  return (
    <Button variant="ghost" class="bookmark" label={bookmarkLabel(name, inCart)} aria-pressed={inCart} onClick={() => onChange?.(!inCart)}>
      <BookmarkIcon filled={inCart} />
    </Button>
  );
}
