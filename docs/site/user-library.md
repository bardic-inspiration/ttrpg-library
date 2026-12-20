# User library

## Purpose

Every author keeps the entries they make in their own user library: drafts they have only autosaved, and entries they have
saved. This doc covers the record, its status, the provider that stores it, and how records are partitioned per profile.
The [create page](create.md#drafts) reads and writes it. A user entry's content is an ordinary entry; nothing about its status,
versions, or license is ever written into the entry.

## Behavior

### The record

`UserEntry` (`site/src/lib/user-library/types.ts`) is keyed `<ruleset>/<type>/<entryId>`. It holds the owner's profile id (`guest`
for a signed-out reader), the ruleset, type, entry id, and the name of its newest copy, and two **slots**:

- `working`, the autosaved copy, with `workingAt`;
- `saved`, the copy the author last saved, with `savedAt`.

A slot is `{ entry, components }`: the entry and the component entries it owns, in order (empty for a type without components).
A record also holds `forkOf` (the key it was forked from), `license` (`SITE_CONTENT_LICENSE`, `CC-BY-4.0`, the license
[`LICENSE-CONTENT`](../../LICENSE-CONTENT) grants, unless the author picks another), and `publishedKey` once it is published. An
entry's id is fixed when its record is created.

### Status

`entryStatus` (`site/src/lib/submissions/status.ts`) is the only place a status is read off records; no status is stored. A record
with no saved slot is a **draft**; one with a saved slot is **saved**. A saved entry whose working copy is newer than its saved one
also reads `unsaved: true` (**Unsaved changes**), a flag on the row rather than a state.

### The provider

`UserLibraryProvider` (`site/src/lib/user-library/provider.ts`) is the contract, as `ReviewsProvider` is
([reviews.md](reviews.md#the-store)): a synchronous `getSnapshot` of the active profile's records, `subscribe`, and async mutations
that return `{ ok: true, entry }` or `{ ok: false, code }`. A mutation is in the snapshot before its promise resolves, so a caller can
read it back at once. `getUserLibraryProvider`, `setUserLibraryProvider`, and `resetUserLibraryProvider` hold the active one.

- `autosave(key, slot)` writes the working copy, creating a draft when the key is new. A key that isn't `<ruleset>/<type>/<id>`, or
  whose ruleset or type disagrees with the slot's entry, is refused (`bad-key`).
- `save(key)` moves the working copy into the saved slot and clears it; with no working copy it changes nothing (`nothing-to-save`).
- `discard(key)` drops a saved entry's working copy; on a draft it removes the record.
- `fork(key)` copies the current slot (working, else saved) to a new draft `<id>-fork`, then `-fork-2`, and so on, with `forkOf`.
- `remove(key)` deletes the record.
- `restore(entry)` puts a record back exactly as it was, for Undo; a key already in use is refused (`taken`).
- `moveGuestEntries()` moves every record of the Guest partition into the signed-in one, giving a clashing id the next free one
  (`-2`, `-3`), and returns how many moved.

`useUserLibrary()` (`use-user-library.ts`) is the snapshot as Preact state, kept in step with every change, in this page or another
tab, and with the signed-in profile.

### Partitioning and migration

The local adapter (`local-provider.ts`) keeps the active profile's records under `scopedKey('user-library')`
([auth.md](auth.md#partitioned-storage)): `ttrpg-library:user:<id>:user-library`, or `ttrpg-library:guest:user-library` for a guest. Two
profiles never see each other's records, and deleting an account removes its records with the rest of its partition. As the
[Collection's store](collection.md#the-collection) does, every read and write is wrapped: with storage blocked, records last for the
page; a store that can't be read is reset to none; and a record that fails the shape check is dropped on read.

The create page used to keep drafts under `ttrpg-library:drafts`. On the first read, whichever profile reads first takes every draft
from that key as a saved entry (`savedAt` its old `updatedAt`, `forkOf` kept), and the key is removed, so it migrates once.

When a session starts, `watchGuestMove` (`guest-move.ts`, started by the header's account control) calls `moveGuestEntries`, and the
toast says "Moved <n> drafts into your library" when any moved.

### The page

`/your-library/` (`site/src/pages/your-library.astro`) renders `UserLibraryPage` on a `Sheet`. It reads the stores, not
`library.json`, and never edits an entry itself: names and Edit open the create page at `?draft=<key>`.

- **Header**: "Your library", the count line ("3 drafts · 7 entries · 2 published"), **New** (a `Menu` of every type with a
  registry `form`, each opening its create page), and **Your published entries in the Library →**, which opens
  `/<ruleset>/<type>/?f.author=<username>` on the type with the most published entries and is hidden while there are none.
- **Drafts** ("autosaved, only you can see them"): records with no saved slot, newest first, forks under their parent
  (`groupForks`). Each line is the type swatch, the name, the type and "autosaved 4 min ago", and a quiet × that deletes
  the draft with **Undo** on the toast for 5 seconds; Undo puts the record back unchanged (`restore`). With none: "No
  drafts. Anything you start in a create form appears here."
- **Entries** ("saved by you"): records with a saved slot, newest change first, each an `EntryRow` of the `ledger` variant
  with its type and "saved <time>", or "Unsaved changes", under the name, a status `Tag`, a primary action, and a ⋯ `Menu`.
  A saved entry's primary is **Submit** (not yet offered), its menu Edit, Make a copy (`fork`), and Delete with Undo; with
  unsaved changes the primary is **Edit** and the menu Discard changes with Undo.
- **Filters**: All, In progress (saved, changes requested), In review (pending, approved, unpublishing), and Published,
  each with its count over the chosen type, and a type select of the types present. With nothing to show: "Nothing here
  with these filters."
- **Guest**: "Sign in to keep a library." with a **Sign in** button, and the guest's drafts listed under it with "Signing
  in moves these into your account."
- **Phone (below 56rem)**: the filter becomes a select whose options carry counts, beside the type select; a draft's
  autosave time wraps under its name; a ledger row's status goes under its name with the actions on the right; and every
  target is at least `--size-target` (44px).

`view.ts` works out the lists, counts, filters, and the published link; the page only lays them out. The sidebar,
the account menu, the drawer, and `/profile/` link to the page ([auth.md](auth.md#shell-controls-and-profile-page),
[shell.md](shell.md#contents-sidebar)).

## Extending

A hosted adapter implements `UserLibraryProvider` and is set with `setUserLibraryProvider`; `tests/site/user-library/provider.test.ts`
runs its contract cases against any adapter.
