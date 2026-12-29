// Desktop top-bar account control: Sign in button when browsing as Guest, or a Popover menu
// with profile link, role badge, quick-switch test profiles, and Sign out when signed in.
// Hidden on mobile (< 56rem) where DrawerAccount lives inside the hamburger drawer.
import { authFocusTarget, openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { can, roleLabel } from '#site/lib/auth/permissions.ts';
import { useReviews } from '#site/lib/reviews/use-reviews.ts';
import { isReported } from '#site/lib/reviews/types.ts';
import { useSubmissions } from '#site/lib/submissions/use-submissions.ts';
import { pendingCount } from '#site/lib/submissions/view.ts';
import Count from '#site/components/shared/Count.tsx';
import { profileInitials } from '#site/lib/auth/types.ts';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { useFocusAfterRender } from '#site/lib/shared/use-focus.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import { watchGuestMove } from '#site/lib/user-library/guest-move.ts';
import { useEffect } from 'preact/hooks';
import UserIcon from '#site/icons/User.tsx';
import Button, { LinkButton } from '#site/components/shared/Button.tsx';
import Popover from '#site/components/shared/Popover.tsx';
import Tag from '#site/components/shared/Tag.tsx';
import './auth.css';

export interface AccountMenuProps {
  /** Site base URL ending in `/`. */
  base: string;
}

export default function AccountMenu({ base }: AccountMenuProps) {
  const { user, profiles, isLocalScaffold, switchProfile, signOut } = useAuth();
  const focusAfterRender = useFocusAfterRender();
  const reported = useReviews().filter(isReported).length;
  const pending = pendingCount(useSubmissions().submissions);
  const profileUrl = `${base}profile/`;
  // The header is on every page, so it watches for a sign-in that should move a guest's drafts into the account.
  useEffect(() => watchGuestMove(), []);

  if (!user) {
    return (
      <div class="header-actions__account">
        <Button
          variant="secondary"
          onClick={(event) =>
            openAuthDialog({ mode: 'signin', trigger: event.currentTarget as HTMLElement })
          }
        >
          <UserIcon /> Sign in
        </Button>
      </div>
    );
  }

  const others = profiles.filter((p) => p.id !== user.id);

  return (
    <div class="header-actions__account">
      <Popover
        id="account-menu"
        label="Account"
        class="account-popover"
        buttonClass="button button--secondary account-trigger"
        trigger={
          <>
            <span class="account-avatar" aria-hidden="true">
              {profileInitials(user)}
            </span>
            <span class="account-trigger__name">{user.displayName}</span>
          </>
        }
      >
        {(close) => (
          <div class="account-popover__panel">
            <div class="account-popover__identity">
              <span class="account-avatar" aria-hidden="true">
                {profileInitials(user)}
              </span>
              <div class="account-popover__who">
                <p class="account-popover__name">{user.displayName}</p>
                <div class="account-popover__handle">
                  <span class="meta">@{user.username}</span>
                  <Tag variant="badge" text={roleLabel(user.role)} />
                </div>
              </div>
            </div>

            <div class="account-popover__actions">
              <LinkButton variant="secondary" href={profileUrl} onClick={close}>
                Profile &amp; settings
              </LinkButton>
              <LinkButton variant="secondary" href={`${base}your-library/`} onClick={close}>
                Your library
              </LinkButton>
              {can(user, 'moderate') && (
                <LinkButton variant="secondary" href={`${base}moderation/`} onClick={close}>
                  Moderation <Count value={reported + pending} hint="reported reviews and pending submissions" />
                </LinkButton>
              )}
            </div>

            {isLocalScaffold && others.length > 0 && (
              <div class="account-popover__switch">
                <p class="label label--sm">Switch profile</p>
                <ul class="account-popover__switch-list">
                  {others.map((other) => (
                    <li key={other.id}>
                      <Button
                        variant="ghost"
                        class="account-popover__switch-btn"
                        onClick={async () => {
                          const res = await switchProfile(other.id);
                          if (res.ok) showToast(`Signed in as ${res.value.displayName}`);
                          close();
                        }}
                      >
                        <span>{other.displayName}</span>
                        <Tag variant="badge" text={roleLabel(other.role)} />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div class="account-popover__foot">
              <Button
                variant="link"
                onClick={() => {
                  close();
                  openAuthDialog({ mode: 'signup' });
                }}
              >
                Add account
              </Button>
              <Button
                variant="link"
                onClick={async () => {
                  await signOut();
                  showToast('Signed out');
                  close();
                  focusAfterRender(authFocusTarget);
                }}
              >
                Sign out
              </Button>
            </div>
          </div>
        )}
      </Popover>
    </div>
  );
}
