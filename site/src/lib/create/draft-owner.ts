// Which profile an open create page may write its draft into (docs/site/create.md#saving): the one it was opened under,
// so signing out or switching profile never copies the draft into another's library. A guest who signs in is followed,
// as their drafts move into the account.
import { getAuthProvider } from '#site/lib/auth/provider.ts';

export interface DraftOwner {
  /** Whether the signed-in profile is the draft's owner. */
  active(): boolean;
  stop(): void;
}

export function watchDraftOwner(): DraftOwner {
  const signedIn = (): string | null => getAuthProvider().getSessionSync()?.user.id ?? null;
  let owner = signedIn();
  const follow = () => {
    owner ??= signedIn();
  };
  const stop = getAuthProvider().onAuthChange(follow);
  return {
    active() {
      follow();
      return signedIn() === owner;
    },
    stop,
  };
}
