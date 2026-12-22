// The create page's Author field (docs/site/create.md#saving): signed in, the account's username, read-only; signed out,
// free text the guest types.
import type { UserProfile } from '#site/lib/auth/types.ts';

export interface AuthorFieldProps {
  user: Pick<UserProfile, 'username'> | null;
  /** What a guest typed. */
  guestAuthor: string;
  onInput: (value: string) => void;
  /** Control path for a page form's problem link. */
  path?: string;
}

/** The author an entry is written with: the username when signed in, else what the guest typed. */
export const authorFor = (user: Pick<UserProfile, 'username'> | null, guestAuthor: string): string => (user ? user.username : guestAuthor);

export default function AuthorField({ user, guestAuthor, onInput, path }: AuthorFieldProps) {
  return (
    <label class="page-margin__field">
      <span class="page-field__label">Author</span>
      {user ? (
        <input type="text" class="page-edit-text" value={user.username} readOnly aria-describedby="create-author-note" data-control-path={path} />
      ) : (
        <input type="text" class="page-edit-text" value={guestAuthor} placeholder="Your name" data-control-path={path} onInput={(event) => onInput(event.currentTarget.value)} />
      )}
      {user && (
        <span id="create-author-note" class="create-field__note">
          Your username
        </span>
      )}
    </label>
  );
}
