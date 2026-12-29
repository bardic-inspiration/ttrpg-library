// Dedicated user profile page: edit display name, bio, and local scaffold tier; inspect the
// active storage partition (Collection count and upcoming user-owned namespaces); switch or
// manage local test accounts.
import { useEffect, useRef, useState } from 'preact/hooks';
import { openAuthDialog } from '#site/lib/auth/dialog-event.ts';
import { can, roleLabel, type Capability } from '#site/lib/auth/permissions.ts';
import { userPartitionPrefix } from '#site/lib/auth/scoped-storage.ts';
import { profileInitials, USER_ROLES, type UserRole } from '#site/lib/auth/types.ts';
import { useAuth } from '#site/lib/auth/use-auth.ts';
import { collectionKey, COLLECTION_STORAGE_KEY } from '#site/lib/collection/store.ts';
import { entriesSuffix } from '#site/lib/collection/view.ts';
import { useCollection } from '#site/lib/collection/use-collection.ts';
import { useUserLibrary } from '#site/lib/user-library/use-user-library.ts';
import { libraryCounts } from '#site/lib/user-library/view.ts';
import { fetchFresh } from '#site/lib/data/fetch-fresh.ts';
import { getReviewsProvider } from '#site/lib/reviews/provider.ts';
import { useReviews } from '#site/lib/reviews/use-reviews.ts';
import { useFocusAfterRender } from '#site/lib/shared/use-focus.ts';
import { showToast } from '#site/lib/shared/toast.ts';
import type { LibraryRecord } from '#lib/library-index.ts';
import UserIcon from '#site/icons/User.tsx';
import Button, { LinkButton } from '#site/components/shared/Button.tsx';
import { Chip, Segmented } from '#site/components/shared/Controls.tsx';
import Count from '#site/components/shared/Count.tsx';
import PageHero from '#site/components/shared/PageHero.tsx';
import Tag from '#site/components/shared/Tag.tsx';
import ReviewItem from '#site/components/reviews/ReviewItem.tsx';
import './auth.css';
import './profile.css';

export interface ProfilePageProps {
  /** Site base URL ending in `/`. */
  base: string;
  /** The library's records; fetched from `library.json` when not given (tests). */
  records?: LibraryRecord[];
}

const CAPABILITY_LABELS: readonly [Capability, string][] = [
  ['author', 'Author entries'],
  ['review', 'Review homebrew'],
  ['moderate', 'Moderate reviews'],
  ['admin', 'Site administration'],
];

export default function ProfilePage({ base, records: given }: ProfilePageProps) {
  const {
    user,
    profiles,
    ready,
    isLocalScaffold,
    switchProfile,
    signOut,
    updateProfile,
    deleteAccount,
    resetDemoProfiles,
  } = useAuth();
  const page = useRef<HTMLDivElement>(null);
  const focusAfterRender = useFocusAfterRender();
  const focus = (selector: string) => focusAfterRender(() => page.current?.querySelector<HTMLElement>(selector));
  const collection = useCollection();
  const collectionCount = (
    <span class="meta">
      <Count value={collection.length} />{entriesSuffix(collection.length)}
    </span>
  );
  const library = libraryCounts(useUserLibrary());
  const reviews = useReviews();
  const [records, setRecords] = useState<LibraryRecord[]>(given ?? []);
  useEffect(() => {
    if (given) return;
    fetchFresh(`${base}library.json`)
      .then((res) => (res.ok ? (res.json() as Promise<LibraryRecord[]>) : []))
      .then(setRecords)
      .catch(() => {});
  }, [base, given]);

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) {
      setConfirmDelete(false);
      return;
    }
    setDisplayName(user.displayName);
    setBio(user.bio);
    setRole(user.role);
    setConfirmDelete(false);
  }, [user?.id, user?.displayName, user?.bio, user?.role]);

  if (!ready) {
    return (
      <div ref={page} class="profile-page">
        <p class="meta">Loading profile…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div ref={page} class="profile-page">
        <PageHero
          size="tool"
          gilt
          inset
          eyebrow="Account"
          name="Guest profile"
          summary={
            <>
              You are browsing without an account. Saved entries stay in your browser&rsquo;s guest partition (<code>{COLLECTION_STORAGE_KEY}</code>).
            </>
          }
          corner={<span class="profile-avatar" aria-hidden="true"><UserIcon /></span>}
        />

        {isLocalScaffold && (
          <p class="auth-dialog__notice">
            Local preview scaffold: accounts and passwords are stored unencrypted in this browser to test access
            partitioning across profiles.
          </p>
        )}

        <section class="profile-section" aria-label="Sign in or create an account">
          <h2 class="profile-section__heading">Sign in</h2>
          <div class="profile-actions">
            <Button
              variant="primary"
              onClick={(event) =>
                openAuthDialog({ mode: 'signin', trigger: event.currentTarget as HTMLElement })
              }
            >
              Sign in
            </Button>
            <Button
              variant="secondary"
              onClick={(event) =>
                openAuthDialog({ mode: 'signup', trigger: event.currentTarget as HTMLElement })
              }
            >
              Create account
            </Button>
          </div>
        </section>

        <section class="profile-section" aria-label="Guest partition">
          <h2 class="profile-section__heading">Active partition</h2>
          <ul class="profile-summary-list">
            <li class="profile-summary-item">
              <div class="profile-summary-item__info">
                <p class="profile-summary-item__title">Guest Collection</p>
                <p class="meta">
                  Stored under <code>{COLLECTION_STORAGE_KEY}</code>.
                </p>
              </div>
              {collectionCount}
            </li>
          </ul>
        </section>

        {isLocalScaffold && profiles.length > 0 && (
          <section class="profile-section" aria-label="Quick-switch test profiles">
            <h2 class="profile-section__heading">Test profiles</h2>
            <ul class="auth-quick__list">
              {profiles.map((profile) => (
                <li key={profile.id}>
                  <Button
                    variant="secondary"
                    class="auth-quick__btn"
                    onClick={async () => {
                      const res = await switchProfile(profile.id);
                      if (res.ok) {
                        showToast(`Signed in as ${res.value.displayName}`);
                        focus('h1');
                      }
                    }}
                  >
                    <span class="auth-quick__who">
                      <span class="account-avatar" aria-hidden="true">
                        {profileInitials(profile)}
                      </span>
                      <span class="auth-quick__name">
                        {profile.displayName} (@{profile.username})
                      </span>
                    </span>
                    <Tag variant="badge" text={roleLabel(profile.role)} />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    );
  }

  const handleSave = async (event?: Event) => {
    event?.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const result = await updateProfile({
        displayName,
        bio,
        role: isLocalScaffold ? role : undefined,
      });
      if (result.ok) {
        setDisplayName(result.value.displayName);
        setBio(result.value.bio);
        showToast('Profile updated');
        focus('#profile-save');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    await getReviewsProvider().deleteBy(user.id);
    const result = await deleteAccount();
    if (result.ok) {
      showToast('Local account deleted');
      focus('h1');
    }
  };

  const mine = reviews
    .filter((r) => r.authorId === user.id)
    .sort((a, b) => (b.updatedAt ?? b.createdAt).localeCompare(a.updatedAt ?? a.createdAt));
  const byKey = new Map(records.map((r) => [collectionKey(r), r]));

  return (
    <div ref={page} class="profile-page">
      <PageHero
        size="tool"
        gilt
        inset
        eyebrow="Account"
        name={user.displayName}
        summary={<>@{user.username} <Tag variant="badge" text={roleLabel(user.role)} /></>}
        corner={<span class="profile-avatar" aria-hidden="true">{profileInitials(user)}</span>}
      />

      {isLocalScaffold && (
        <p class="auth-dialog__notice">
          Local preview scaffold: profile details and partitioned data are stored unencrypted in this browser.
        </p>
      )}

      <section class="profile-section" aria-label="Profile details">
        <h2 class="profile-section__heading">Profile details</h2>
        <form class="auth-form" onSubmit={(event) => void handleSave(event)} noValidate>
          <div class="auth-field">
            <label class="auth-field__label" for="profile-display-name">
              Display name
            </label>
            <input
              id="profile-display-name"
              class="auth-field__input"
              type="text"
              value={displayName}
              placeholder={user.username}
              onInput={(event) => setDisplayName((event.currentTarget as HTMLInputElement).value)}
            />
          </div>

          <div class="auth-field">
            <label class="auth-field__label" for="profile-bio">
              Bio
            </label>
            <textarea
              id="profile-bio"
              class="profile-field__textarea"
              rows={3}
              value={bio}
              onInput={(event) => setBio((event.currentTarget as HTMLTextAreaElement).value)}
              placeholder="A short note about your table or homebrew focus"
            />
          </div>

          {isLocalScaffold && (
            <div class="auth-field">
              <span class="auth-field__label">Profile tier</span>
              <Segmented<UserRole>
                label="Profile tier"
                value={role}
                onChange={setRole}
                options={USER_ROLES.map((r) => ({ value: r, children: roleLabel(r) }))}
              />
            </div>
          )}

          <div class="auth-field">
            <span class="auth-field__label">Capabilities for this tier</span>
            <div class="profile-capabilities">
              {CAPABILITY_LABELS.filter(([cap]) => can({ role }, cap)).map(([cap, text]) => (
                <Chip key={cap} as="static" tone="neutral" text={text} />
              ))}
            </div>
          </div>

          <input type="submit" hidden />
          <div class="profile-actions">
            <Button variant="primary" id="profile-save" disabled={saving} onClick={() => void handleSave()}>
              Save changes
            </Button>
          </div>
        </form>
      </section>

      <section class="profile-section" aria-label="Partitioned storage">
        <h2 class="profile-section__heading">Your library partition</h2>
        <p class="meta">
          Data saved while signed in as @{user.username} is isolated under{' '}
          <code>{userPartitionPrefix(user.id)}*</code>.
        </p>
        <ul class="profile-summary-list">
          <li class="profile-summary-item">
            <div class="profile-summary-item__info">
              <p class="profile-summary-item__title">Collection</p>
              <p class="meta">Saved entries for printing and export in this profile.</p>
            </div>
            <div class="profile-actions">
              {collectionCount}
              <LinkButton variant="secondary" href={base}>
                Browse library
              </LinkButton>
            </div>
          </li>
          <li class="profile-summary-item">
            <div class="profile-summary-item__info">
              <p class="profile-summary-item__title">Your library</p>
              <p class="meta">
                {library.drafts} {library.drafts === 1 ? 'draft' : 'drafts'} · {library.entries} {library.entries === 1 ? 'entry' : 'entries'}
              </p>
            </div>
            <div class="profile-actions">
              <LinkButton variant="secondary" href={`${base}your-library/`}>
                Your library
              </LinkButton>
            </div>
          </li>
        </ul>
        <p class="meta">Reviews written: {mine.length} (shared in this browser)</p>
      </section>

      <section class="profile-section" aria-label="Your reviews">
        <h2 class="profile-section__heading" id="profile-reviews">Your reviews</h2>
        {mine.length === 0 ? (
          <p class="meta">You haven&rsquo;t reviewed anything yet.</p>
        ) : (
          <ul class="profile-reviews">
            {mine.map((r) => {
              const record = byKey.get(r.entryKey);
              const href = record?.url;
              return (
                <li key={r.id} class="profile-review">
                  <p class="profile-review__entry">
                    {href ? <a href={href}>{record!.name}</a> : <span>{r.entryKey}</span>}
                  </p>
                  <ul class="reviews__list">
                    <ReviewItem
                      review={r}
                      own
                      actions={
                        <>
                          {r.state === 'live' && href && (
                            <LinkButton variant="ghost" href={`${href}#reviews-edit`}>
                              Edit
                            </LinkButton>
                          )}
                          <Button
                            variant="ghost"
                            onClick={async () => {
                              const result = await getReviewsProvider().remove(r.id);
                              showToast(result.ok ? 'Review deleted' : 'That could not be done.');
                              if (result.ok) focus('#profile-reviews');
                            }}
                          >
                            Delete
                          </Button>
                        </>
                      }
                    />
                  </ul>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section class="profile-section" aria-label="Account actions">
        <h2 class="profile-section__heading">Account actions</h2>
        <div class="profile-actions">
          <Button
            variant="secondary"
            onClick={(event) =>
              openAuthDialog({ mode: 'signin', trigger: event.currentTarget as HTMLElement })
            }
          >
            Switch profile
          </Button>
          <Button
            variant="secondary"
            onClick={async () => {
              await signOut();
              showToast('Signed out');
              focus('h1');
            }}
          >
            Sign out
          </Button>
          {isLocalScaffold && (
            <Button
              variant="secondary"
              onClick={async () => {
                await resetDemoProfiles();
                showToast('Demo profiles restored');
              }}
            >
              Restore demo profiles
            </Button>
          )}
          {isLocalScaffold && (
            <Button
              variant="secondary"
              onClick={async () => {
                await getReviewsProvider().resetSeed();
                showToast('Sample reviews restored');
              }}
            >
              Reset sample reviews
            </Button>
          )}
        </div>

        {!confirmDelete ? (
          <div class="profile-actions">
            <Button
              variant="link"
              id="profile-delete"
              onClick={() => {
                setConfirmDelete(true);
                focus('#profile-delete-cancel');
              }}
            >
              Delete local account
            </Button>
          </div>
        ) : (
          <div class="profile-danger" role="region" aria-label="Confirm account deletion">
            <span class="meta" id="profile-delete-effect">
              Remove @{user.username}, clear its partitioned browser data, and delete its reviews?
            </span>
            <Button
              variant="secondary"
              id="profile-delete-cancel"
              aria-describedby="profile-delete-effect"
              onClick={() => {
                setConfirmDelete(false);
                focus('#profile-delete');
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" aria-describedby="profile-delete-effect" onClick={() => void handleDelete()}>
              Confirm delete
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
