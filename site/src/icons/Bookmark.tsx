// Lucide `bookmark` (ISC). With `filled`, its shape fills with the text color, as a bookmark does
// while its entry is in the Collection (docs/site/collection.md#the-collection).
import { Icon, type IconProps } from './Icon.tsx';

export default function BookmarkIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <Icon {...props} class={[props.class, filled ? 'icon--filled' : ''].filter(Boolean).join(' ') || undefined}>
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </Icon>
  );
}
