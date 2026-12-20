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

## Extending

A hosted adapter implements `UserLibraryProvider` and is set with `setUserLibraryProvider`; `tests/site/user-library/provider.test.ts`
runs its contract cases against any adapter.
