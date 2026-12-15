// Preact hook exposing the active authentication session, known profiles, and auth actions.
import { useCallback, useEffect, useState } from 'preact/hooks';
import { getAuthProvider } from './provider.ts';
import type {
  AuthResult,
  AuthSession,
  ProfileUpdateInput,
  SignInInput,
  SignUpInput,
  UserProfile,
} from './types.ts';

export interface UseAuthState {
  session: AuthSession;
  user: UserProfile | null;
  profiles: UserProfile[];
  ready: boolean;
  isLocalScaffold: boolean;
  signIn: (input: SignInInput) => Promise<AuthResult<UserProfile>>;
  signUp: (input: SignUpInput) => Promise<AuthResult<UserProfile>>;
  switchProfile: (userId: string) => Promise<AuthResult<UserProfile>>;
  signOut: () => Promise<void>;
  updateProfile: (patch: ProfileUpdateInput) => Promise<AuthResult<UserProfile>>;
  deleteAccount: () => Promise<AuthResult<void>>;
  resetDemoProfiles: () => Promise<UserProfile[]>;
}

/** Reactive auth state kept in sync across islands and browser tabs. */
export function useAuth(): UseAuthState {
  const provider = getAuthProvider();
  const [session, setSession] = useState<AuthSession>(null);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const [nextSession, nextProfiles] = await Promise.all([
      provider.getSession(),
      provider.listProfiles(),
    ]);
    setSession(nextSession);
    setProfiles(nextProfiles);
    setReady(true);
  }, [provider]);

  useEffect(() => {
    setSession(provider.getSessionSync());
    if (provider.listProfilesSync) setProfiles(provider.listProfilesSync());
    setReady(true);
    void refresh();
    return provider.onAuthChange((nextSession) => {
      setSession(nextSession);
      if (provider.listProfilesSync) setProfiles(provider.listProfilesSync());
      void refresh();
    });
  }, [provider, refresh]);

  const signIn = useCallback((input: SignInInput) => provider.signIn(input), [provider]);
  const signUp = useCallback((input: SignUpInput) => provider.signUp(input), [provider]);
  const switchProfile = useCallback(
    (userId: string) =>
      provider.switchProfile
        ? provider.switchProfile(userId)
        : Promise.resolve<AuthResult<UserProfile>>({ ok: false, code: 'USER_NOT_FOUND' }),
    [provider],
  );
  const signOut = useCallback(() => provider.signOut(), [provider]);
  const updateProfile = useCallback((patch: ProfileUpdateInput) => provider.updateProfile(patch), [provider]);
  const deleteAccount = useCallback(() => provider.deleteAccount(), [provider]);
  const resetDemoProfiles = useCallback(
    () => (provider.resetDemoProfiles ? provider.resetDemoProfiles() : provider.listProfiles()),
    [provider],
  );

  return {
    session,
    user: session?.user ?? null,
    profiles,
    ready,
    isLocalScaffold: provider.isLocalScaffold,
    signIn,
    signUp,
    switchProfile,
    signOut,
    updateProfile,
    deleteAccount,
    resetDemoProfiles,
  };
}
