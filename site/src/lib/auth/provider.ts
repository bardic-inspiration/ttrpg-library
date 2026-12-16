// Swappable authentication provider contract and active provider registry.
import type {
  AuthResult,
  AuthSession,
  ProfileUpdateInput,
  SignInInput,
  SignUpInput,
  UserProfile,
} from './types.ts';
import { createLocalAuthProvider } from './local-provider.ts';

/** Window event dispatched whenever the active session or profile list changes. */
export const AUTH_EVENT = 'ttrpg-library:auth';

/** Contract every authentication adapter implements so a hosted provider can replace the local scaffold. */
export interface AuthProvider {
  /** Whether this adapter is the local unencrypted preview scaffold. */
  readonly isLocalScaffold: boolean;
  /** Reads the current session asynchronously. */
  getSession(): Promise<AuthSession>;
  /** Reads the current session synchronously for client stores that key storage on demand. */
  getSessionSync(): AuthSession;
  /** Lists known profiles (available on the local scaffold for testing access partitioning). */
  listProfiles(): Promise<UserProfile[]>;
  /** Lists known profiles synchronously when backed by local storage. */
  listProfilesSync?(): UserProfile[];
  /** Signs in with username and password. */
  signIn(input: SignInInput): Promise<AuthResult<UserProfile>>;
  /** Creates a new account and signs in to it. */
  signUp(input: SignUpInput): Promise<AuthResult<UserProfile>>;
  /** Switches directly to a profile by id (local scaffold helper). */
  switchProfile?(userId: string): Promise<AuthResult<UserProfile>>;
  /** Signs out to the guest partition. */
  signOut(): Promise<void>;
  /** Updates the signed-in user's profile fields. */
  updateProfile(patch: ProfileUpdateInput): Promise<AuthResult<UserProfile>>;
  /** Deletes the signed-in local account and its partitioned storage. */
  deleteAccount(): Promise<AuthResult<void>>;
  /** Restores the seeded demo profiles (local scaffold helper). */
  resetDemoProfiles?(): Promise<UserProfile[]>;
  /** Subscribes to session and profile changes in this tab or other tabs. */
  onAuthChange(listener: (session: AuthSession) => void): () => void;
}

let activeProvider: AuthProvider | null = null;

/** Returns the active authentication provider, creating the local adapter on first access. */
export function getAuthProvider(): AuthProvider {
  if (!activeProvider) activeProvider = createLocalAuthProvider();
  return activeProvider;
}

/** Replaces the active authentication provider (for tests or a future hosted adapter). */
export function setAuthProvider(provider: AuthProvider): void {
  activeProvider = provider;
}

/** Resets the active provider so the next call creates a fresh local adapter; for tests. */
export function resetAuthProvider(): void {
  activeProvider = null;
}
