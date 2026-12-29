// User profile, role, and session types for the client-side authentication scaffold.

/** Access tiers a profile can hold. */
export type UserRole = 'user' | 'moderator' | 'admin';

/** All valid roles in ascending privilege order. */
export const USER_ROLES: readonly UserRole[] = ['user', 'moderator', 'admin'];

/** Usernames no account may take, in any casing: they are `author` values the content model already gives a meaning (docs/content-model.md#source-and-author). */
export const RESERVED_USERNAMES: readonly string[] = ['homebrew', 'publisher'];
export const isReservedUsername = (username: string): boolean => RESERVED_USERNAMES.includes(username.trim().toLowerCase());

/** Public profile data for a signed-in or listed account. */
export interface UserProfile {
  /** Stable identifier used to partition client storage. Never changes on rename. */
  id: string;
  /** Unique handle (case-insensitive). */
  username: string;
  /** Reader-facing name shown in the header, profile, and authored entries. */
  displayName: string;
  /** Access tier for capability checks. */
  role: UserRole;
  /** Short optional bio. */
  bio: string;
  /** ISO-8601 creation timestamp. */
  createdAt: string;
}

/** Active authentication session, or `null` when browsing as a guest. */
export type AuthSession = { user: UserProfile } | null;

/** Credentials for signing in to an existing account. */
export interface SignInInput {
  username: string;
  password: string;
}

/** Details for creating a new local account. */
export interface SignUpInput {
  username: string;
  password: string;
  displayName?: string;
  role?: UserRole;
  bio?: string;
}

/** Editable profile fields. */
export interface ProfileUpdateInput {
  displayName?: string;
  bio?: string;
  role?: UserRole;
}

/** Machine-readable failure codes returned by auth actions. */
export type AuthErrorCode =
  | 'INVALID_CREDENTIALS'
  | 'USERNAME_TAKEN'
  | 'INVALID_USERNAME'
  | 'INVALID_PASSWORD'
  | 'NOT_SIGNED_IN'
  | 'USER_NOT_FOUND';

/** Result wrapper returned by fallible auth operations. */
export type AuthResult<T = UserProfile> =
  | { ok: true; value: T }
  | { ok: false; code: AuthErrorCode };

/** Minimal web storage contract (`window.localStorage` in the browser). */
export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

/** One- or two-letter initials derived from a profile's display name or username. */
export function profileInitials(profile: Pick<UserProfile, 'displayName' | 'username'>): string {
  const source = (profile.displayName || profile.username).trim();
  if (!source) return '?';
  const parts = source.split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (parts.length >= 2 && first && last) return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
