// Signing in moves a guest's records into the account (docs/site/user-library.md#partitioning-and-migration): when the
// session goes from signed out to a profile, `moveGuestEntries` runs and the toast says how many moved, and to whom.
import { AUTH_EVENT, getAuthProvider } from '#site/lib/auth/provider.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { getUserLibraryProvider } from './provider.ts';

/** The toast's message for `moved` records, which stands in for the sign-in's own. */
export const movedMessage = (moved: number, profile: string): string =>
  `Signed in as ${profile}. Moved ${moved} ${moved === 1 ? 'entry' : 'entries'} into this library`;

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
        const name = getAuthProvider().getSessionSync()?.user.displayName;
        // After the control that signed in has shown its own "Signed in as …", which would replace this one.
        if (moved > 0 && name !== undefined) setTimeout(() => showToast(movedMessage(moved, name), { long: true }), 0);
      });
  };
  window.addEventListener(AUTH_EVENT, onAuth);
  return () => {
    window.removeEventListener(AUTH_EVENT, onAuth);
    watching = false;
  };
}
