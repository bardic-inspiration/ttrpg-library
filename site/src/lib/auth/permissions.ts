// Role-based capability checks: one source of truth for what each profile tier may do.
import type { UserProfile, UserRole } from './types.ts';

/** Actions gated by profile tier. */
export type Capability = 'author' | 'review' | 'moderate' | 'admin';

/** Capabilities granted to each role. */
export const ROLE_CAPABILITIES: Readonly<Record<UserRole, readonly Capability[]>> = {
  user: ['author', 'review'],
  moderator: ['author', 'review', 'moderate'],
  admin: ['author', 'review', 'moderate', 'admin'],
};

/** Human-readable label for a profile tier. */
export const ROLE_LABELS: Readonly<Record<UserRole, string>> = {
  user: 'User',
  moderator: 'Moderator',
  admin: 'Admin',
};

/** Returns true when the given profile holds the requested capability. */
export function can(user: Pick<UserProfile, 'role'> | null | undefined, capability: Capability): boolean {
  if (!user) return false;
  return ROLE_CAPABILITIES[user.role]?.includes(capability) ?? false;
}

/** Display label for a role. */
export function roleLabel(role: UserRole): string {
  return ROLE_LABELS[role];
}
