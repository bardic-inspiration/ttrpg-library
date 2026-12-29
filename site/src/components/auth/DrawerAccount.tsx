// Mobile hamburger drawer account section (shown below the shell breakpoint, hidden on desktop
// where AccountMenu sits in the top bar). Uses the binding palette of the contents sidebar.
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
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
import UserIcon from '#site/icons/User.tsx';
import Button, { LinkButton } from '#site/components/shared/Button.tsx';
import './auth.css';

export interface DrawerAccountProps {
  /** Site base URL ending in `/`. */
  base: string;
}

export default function DrawerAccount({ base }: DrawerAccountProps) {
  const { user, signOut } = useAuth();
  const focusAfterRender = useFocusAfterRender();
  const reported = useReviews().filter(isReported).length;
  const pending = pendingCount(useSubmissions().submissions);
  // The build draws the guest's section, and the signed-in profile fills in once mounted.
  const profileUrl = `${base}profile/`;

  if (!user) {
    return (
      <div class="drawer-account">
        <div class="drawer-account__identity">
          <span class="drawer-account__avatar" aria-hidden="true">
            <UserIcon />
          </span>
          <div class="drawer-account__who">
            <span class="drawer-account__name">Guest</span>
            <span class="drawer-account__meta">Browsing without an account</span>
          </div>
        </div>
        <div class="drawer-account__actions">
          <Button
            variant="secondary"
            class="drawer-account__btn"
            onClick={(event) =>
              openAuthDialog({ mode: 'signin', trigger: event.currentTarget as HTMLElement })
            }
          >
            Sign in
          </Button>
          <LinkButton variant="secondary" class="drawer-account__btn" href={profileUrl}>
            Profile
          </LinkButton>
        </div>
      </div>
    );
  }

  return (
    <div class="drawer-account">
      <div class="drawer-account__identity">
        <span class="drawer-account__avatar" aria-hidden="true">
          {profileInitials(user)}
        </span>
        <div class="drawer-account__who">
          <span class="drawer-account__name">{user.displayName}</span>
          <span class="drawer-account__meta">
            @{user.username} · {roleLabel(user.role)}
          </span>
        </div>
      </div>
      <div class="drawer-account__actions">
        <LinkButton variant="secondary" class="drawer-account__btn" href={profileUrl}>
          Profile
        </LinkButton>
        {can(user, 'moderate') && (
          <LinkButton variant="secondary" class="drawer-account__btn" href={`${base}moderation/`}>
            Moderation <Count value={reported + pending} hint="reported reviews and pending submissions" />
          </LinkButton>
        )}
        <Button
          variant="secondary"
          class="drawer-account__btn"
          onClick={(event) =>
            openAuthDialog({ mode: 'signin', trigger: event.currentTarget as HTMLElement })
          }
        >
          Switch
        </Button>
        <Button
          variant="secondary"
          class="drawer-account__btn"
          onClick={async (event) => {
            const account = event.currentTarget.closest('.drawer-account');
            await signOut();
            focusAfterRender(() => account?.querySelector('button'));
            showToast('Signed out');
          }}
        >
          Sign out
        </Button>
      </div>
    </div>
  );
}
