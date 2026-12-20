# Accounts and Profiles

## Purpose

Client-side user profiles, role tiers, and partitioned browser storage, built behind a swappable authentication provider contract so a hosted provider can replace the local scaffold without changing the UI or client stores.

## Behavior

### Authentication provider

`site/src/lib/auth/provider.ts` defines the async `AuthProvider` interface (`getSession`, `getSessionSync`, `listProfiles`, `signIn`, `signUp`, `switchProfile`, `signOut`, `updateProfile`, `deleteAccount`, `resetDemoProfiles`, `onAuthChange`).

The default adapter (`site/src/lib/auth/local-provider.ts`) is an unencrypted local preview scaffold backed by `localStorage` under `ttrpg-library:auth:accounts` and `ttrpg-library:auth:session`:

- **Seeded test profiles.** On first load, three demo profiles are seeded covering all three tiers (`user`, `moderator`, `admin`) so multi-profile access partitioning can be tested immediately. Browsers start signed out as Guest.
- **Unencrypted local storage.** Passwords are stored in plain JSON in `localStorage` for testing only; the UI warns readers not to use real passwords.
- **Blocked storage fallback.** Every storage read and write is wrapped so blocked storage falls back to an in-memory session for the life of the page.
- **Cross-tab sync.** Session and profile updates dispatch `ttrpg-library:auth` on `window` and listen for browser `storage` events across tabs.

### Profile tiers and capabilities

Every profile holds an immutable `id`, unique case-insensitive `username`, `displayName`, `bio`, `createdAt`, and `role` (`user`, `moderator`, or `admin`). The usernames `homebrew` and `publisher`, in any casing, are reserved: sign-up refuses them with `INVALID_USERNAME`, because a published user entry's `author` is its username and those two values already have a meaning in the content model ([content-model.md](../content-model.md#source-and-author)).

`site/src/lib/auth/permissions.ts` maps each role to its capabilities (`author`, `review`, `moderate`, `admin`) through `can(user, capability)`, keeping role checks in one place. `review` gates reporting; `moderate` gates the moderation page, **Keep**, and **Remove**; `admin` gates **Restore** ([`reviews.md`](reviews.md)).

### Partitioned storage

`site/src/lib/auth/scoped-storage.ts` resolves feature storage namespaces against the active session:

- **Signed out (Guest):** keeps legacy keys when provided (such as `ttrpg-library:cart` for the [Collection](collection.md#the-collection)) and uses `ttrpg-library:guest:<namespace>` for new stores.
- **Signed in:** isolates data under `ttrpg-library:user:<userId>:<namespace>`.
- **Account cleanup:** deleting a local account removes every `ttrpg-library:user:<userId>:*` key without touching Guest or other users' data.
- **Optional guest copy:** creating a new account while the Guest Collection is non-empty offers a checkbox to copy the Guest Collection into the new account.
- **Guest drafts move on sign-in:** any session that starts (sign-in, sign-up, or a profile switch from Guest) moves the Guest's [user-library](user-library.md#partitioning-and-migration) records into the account, and the toast says how many.

### Shell controls and profile page

- **Desktop (`>= 56rem`):** `AccountMenu` sits in the top bar beside the Collection button (`--header-account-display`), showing **Sign in** while signed out or an initials trigger opening a `Popover` menu (profile link, **Your library**, **Moderation** with its count of reported reviews and pending submissions for `moderate`, quick-switch list, **Add account**, **Sign out**) while signed in.
- **Mobile (`< 56rem`):** the top bar stays uncrowded; `DrawerAccount` (with the same **Your library** and **Moderation** links) sits inside the contents hamburger drawer (`--drawer-account-display`) in the sidebar's binding palette. Opening the sign-in dialog from the drawer closes the drawer first so the main column is no longer inert.
- **Auth dialog:** `AuthDialog` is hosted once inside `HeaderActions` and opened by any island via `openAuthDialog()` (`ttrpg-library:auth-dialog`).
- **Profile page:** `/profile/` (`site/src/pages/profile.astro`) renders `ProfilePage` on a `Sheet`, letting readers edit their display name, bio, and (in the local scaffold) profile tier, inspect their active storage partition and capabilities, open **Your library** with its draft and entry counts, see and delete the reviews they wrote (**Your reviews**), switch or restore demo profiles, reset the sample reviews, and delete their local account, which also deletes that profile's reviews.

## Where the rules live

- `site/src/lib/auth/`: types, permissions, provider contract, local scaffold adapter, scoped storage, dialog event, and `useAuth`.
- `site/src/components/auth/`: `AccountMenu`, `AuthDialog`, `DrawerAccount`, and `ProfilePage`.
- `site/src/pages/profile.astro`: the `/profile/` route.

## Extending

To partition a new client-side store (such as drafts or user entries), resolve its storage key with `scopedKey('<namespace>')` from `site/src/lib/auth/scoped-storage.ts` and subscribe to `AUTH_EVENT` (`site/src/lib/auth/provider.ts`) alongside the store's own change event.

Reviews are the shared counterpart: one browser-wide store every profile reads, so it doesn't use `scopedKey` ([`reviews.md`](reviews.md)). The Collection and the [user library](user-library.md) are the partitioned examples; the user library is also a provider with a contract, for a store a hosted adapter will replace.
