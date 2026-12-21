// Signing in moves a guest's records into the account (docs/site/user-library.md#partitioning-and-migration): when the
// session goes from signed out to a profile, `moveGuestEntries` runs and the toast says how many moved.
import { AUTH_EVENT, getAuthProvider } from '#site/lib/auth/provider.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { getUserLibraryProvider } from './provider.ts';

/** The toast's message for `moved` records. */
export const movedMessage = (moved: number): string => `Moved ${moved} ${moved === 1 ? 'draft' : 'drafts'} into your library`;

let watching = false;

/** Starts watching sign-ins on this page, once; later calls do nothing. Returns the stop function, for tests. */
export function watchGuestMove(): () => void {
  if (watching || typeof window === 'undefined') return () => {};
  watching = true;
  let signedIn = getAuthProvider().getSessionSync() !== null;
  const onAuth = () => {
    const now = getAuthProvider().getSessionSync() !== null;
    const started = now && !signedIn;
    signedIn = now;
    if (!started) return;
    void getUserLibraryProvider()
      .moveGuestEntries()
      .then((moved) => {
        if (moved > 0) showToast(movedMessage(moved));
      });
  };
  window.addEventListener(AUTH_EVENT, onAuth);
  return () => {
    window.removeEventListener(AUTH_EVENT, onAuth);
    watching = false;
  };
}
