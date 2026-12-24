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
Every change of a record's id (a first save, `fork`, a guest's move, a submission claiming a free id) moves the components' ids
and the entry's refs to them ([create.md](create.md#saving)).
A record also holds `forkOf` (the key it was forked from), `license` (`SITE_CONTENT_LICENSE`, `CC-BY-4.0`, the license
[`LICENSE-CONTENT`](../../LICENSE-CONTENT) grants, unless the author picks another), and `publishedKey` once it is published. An
entry's id is fixed at its first save: a record with no saved slot, submission, or `publishedKey`, and no `forkOf`, moves to the
free id of its name then, and the records forked from it follow.

### Status

`entryStatus(record, latest?)` (`site/src/lib/submissions/status.ts`) is the only place a status is read off records; no status is
stored on a user entry or written into an entry. It reads the record's slots and its latest submission (`latestSubmission`, the
highest version for the record):

| Status | When |
|---|---|
| Draft | No saved slot |
| Saved | A saved slot, and no submission in review: none, withdrawn, or unpublished |
| Pending review | The latest submission is `pending` |
| Changes requested | The latest is `changes_requested` |
| Approved | The latest is `approved`, a new entry or an update |
| Unpublishing | The latest is an `approved` unpublish |
| Published | The record has a `publishedKey`, and nothing newer is in review |
| Rejected | The latest is `rejected` |

A saved entry whose working copy is newer than its saved one also reads `unsaved: true` (**Unsaved changes**), a flag on the row
in any status rather than a state.

A record with a `publishedKey` has a live entry in the Library whatever its latest submission says: a rejected or withdrawn
update leaves that entry as it was.

### The provider

`UserLibraryProvider` (`site/src/lib/user-library/provider.ts`) is the contract, as `ReviewsProvider` is
([reviews.md](reviews.md#the-store)): a synchronous `getSnapshot` of the active profile's records, `subscribe`, and async mutations
that return `{ ok: true, entry }` or `{ ok: false, code }`. A mutation is in the snapshot before its promise resolves, so a caller can
read it back at once. `getUserLibraryProvider`, `setUserLibraryProvider`, and `resetUserLibraryProvider` hold the active one.

- `autosave(key, slot)` writes the working copy, creating a draft when the key is new. A key that isn't `<ruleset>/<type>/<id>`, or
  whose ruleset or type disagrees with the slot's entry, is refused (`bad-key`).
- `save(key)` moves the working copy into the saved slot and clears it; with no working copy it changes nothing (`nothing-to-save`).
  A first save that changes the id ([The record](#the-record)) writes the record under its new key, returns it, and dispatches
  `USER_LIBRARY_RENAMED_EVENT`.
- `discard(key)` drops a saved entry's working copy; on a draft it removes the record.
- `fork(key)` copies the current slot (working, else saved) to a new draft `<id>-fork`, then `-fork-2`, and so on, with `forkOf`.
  A key that one of the owner's submissions still names, after its entry was deleted, counts as taken, here and in
  `moveGuestEntries`, so a new record never inherits another entry's history.
- `remove(key)` deletes the record.
- `restore(entry)` puts a record back exactly as it was, for Undo; a key already in use is refused (`taken`).
- `rename(key, id, { keepRefs })` moves a record to another id in one write, with its components, the records forked from it, and the other
  records' refs to it (a subclass's to its author's own class), unless `keepRefs` says another entry has the old id; and dispatches
  `USER_LIBRARY_RENAMED_EVENT`; an id in use is refused (`taken`). A submission claiming a free id uses it.
- `markPublished(key, publishedKey)` sets or clears a record's `publishedKey`, for a release.
- `moveGuestEntries()` moves every record of the Guest partition into the signed-in one, giving a clashing id the next free one
  (`-2`, `-3`), its forks and the refs to it following, and returns how many moved. When an id changes it dispatches `USER_LIBRARY_RENAMED_EVENT` with each old key and
  its new one, so an open create page keeps writing to the moved draft.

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
toast says whose library they moved into when any did, in place of the sign-in's own.

### The page

`/your-library/` (`site/src/pages/your-library.astro`) renders `UserLibraryPage` on a `Sheet`. It reads the stores, not
`library.json`, and never edits an entry itself: names and Edit open the create page at `?draft=<key>`.

- **Hero**: "Your library", a strip of counts across its foot (Drafts, Entries, Published), **New** (a `Menu` of every type with a
  registry `form`, each opening its create page), and **Your published entries in the Library →**, which opens
  `/<ruleset>/<type>/?f.author=<username>` on the type with the most published entries and is hidden while there are none.
- **Drafts** ("autosaved, only you can see them"): records with no saved slot, newest first, forks under their parent
  (`groupForks`). Each line is the type swatch, the name, the type and "autosaved 4 min ago", and a quiet × that deletes
  the draft with **Undo** on the toast for 5 seconds; Undo puts the record back unchanged (`restore`). With none: "No
  drafts. Anything you start in a create form appears here."
- **Entries** ("saved by you"): records with a saved slot, newest change first (a slot or any event of its submissions),
  each an `EntryRow` of the `ledger` variant with its type and a line under the name, a status `Tag`, a primary action, a ⋯
  `Menu`, and a panel under the row for the Submit step or the thread:

  | Status | Line | Primary | Menu |
  |---|---|---|---|
  | Saved | saved <time> | **Submit** | Edit, Make a copy, Delete (Undo) |
  | Saved, unsaved changes | Unsaved changes | **Edit** | Discard changes (Undo), Submit last saved |
  | Pending review | v<n> submitted <time> | **Withdraw** (Undo submits it again) | View submitted version |
  | Changes requested | <n> comments ▾ (opens the thread and Reply) | **Resubmit** | Edit, View submitted version |
  | Approved | In the next release; it appears in the Library once that release is merged | | View submitted version |
  | Published | published <time> | **View** (the live page) | Edit, Submit an update, Unpublish |
  | Unpublishing | Leaves the Library in the next release, and stays here as Saved | | |
  | Rejected | Reason ▾ (opens the thread) | **Submit again** | Delete (Undo), or Unpublish for a rejected update |

  Any other row whose thread holds a moderator's comment shows "<n> comments ▾" too, which opens the thread.

  "published <time>" is when the release that published the entry was merged. Any row with Unsaved changes shows the flag
  in its line and adds Discard changes to its menu.

  Submit is disabled while the validator finds problems in the saved slot, and the line links "<n> problems" to the form;
  Resubmit and Submit again are disabled likewise for the slot they would send. The counts are the create page's checks
  ([create.md](create.md#problems)) on the entry and its components, with the errors found between the two and against the
  library entries their link checks read (a subclass's class, a background's feat; one that can't load counts as a problem), run on the page with the same `check.json` bundle (`use-problems.ts`).
- **Filters**: All, In progress (saved, changes requested), In review (pending, approved, unpublishing), and Published,
  each with its count over the chosen type, and a type select of the types present. With nothing to show: "Nothing here
  with these filters."
- **Guest**: "Sign in to keep a library." with a **Sign in** button and, once the guest has made something, that it is in this browser
  only and moves into the first profile signed in to. The guest's drafts and saved entries are listed under it, each a plain line.
- **Phone (below 56rem)**: the filter becomes a select whose options carry counts, beside the type select; a draft's
  autosave time wraps under its name; a ledger row's status goes under its name with the actions on the right; and every
  target is at least `--size-target` (44px).

`view.ts` works out the lists, counts, filters, and the published link; the page only lays them out. The sidebar,
the account menu, the drawer, and `/profile/` link to the page ([auth.md](auth.md#shell-controls-and-profile-page),
[shell.md](shell.md#contents-sidebar)).

### Submissions

`Submission` (`site/src/lib/submissions/types.ts`) is one version of a user entry sent to the moderators: the user entry's key,
the owner and their username (the `author` a published entry carries), the ruleset, type, entry id, and name, the `version`,
the `kind` (`new`, `update` of a published entry, or `unpublish`), the snapshot `entry` (a slot, which never changes after it is
taken), its `status` (`pending`, `changes_requested`, `approved`, `published`, `unpublished`, `rejected`, `withdrawn`),
`submittedAt`, and once decided `decidedBy` and `decidedAt`. `SubmissionEvent` is one append-only line of the thread: who, what
(`submitted`, `resubmitted`, `comment`, `reply`, `changes_requested`, `approved`, `rejected`, `withdrawn`, `unpublish`, `dropped`,
`published`, `unpublished`), an optional body, and when.

`SubmissionsProvider` (`site/src/lib/submissions/provider.ts`) follows the user library's contract: `getSnapshot`, `getEvents`,
`subscribe`, and async mutations returning `{ ok: true, submission }` or `{ ok: false, code }`. The author's mutations:

- `submit(key, { problems, policyChecked, libraryIds })` snapshots the saved slot as `pending`, version 1 or the previous + 1,
  kind `new` or, for a published entry, `update`, and logs `submitted`. A new entry whose id the library or another entry's
  submission holds (`holdsId`: in review, or published and not unpublished since) takes the next free id (`-2`, `-3`) in the snapshot and the user entry alike, and the event's body says so;
  the entry's earlier submissions move to its new key with it. If the user library refuses the move, nothing is submitted
  (`rename-failed`). Every snapshot carries the owner's username as each entry's and component's `author`, with source `user`.
- `resubmit(id, { problems })` on the latest submission, while `pending`, `changes_requested`, or `rejected`, sends the working
  slot, else the saved one, as the next version and logs `resubmitted`. A pending or changes-requested version it replaces
  becomes `withdrawn` and keeps its snapshot; a rejected one keeps its decision. A rejected new entry no longer holds its id, so
  sending it back checks the id again against `libraryIds`, as `submit` does. A working copy that was sent is then saved, so the saved
  slot holds what the moderators have; a refused resubmit changes neither slot.
- `withdraw(id)` takes a `pending` submission back (`withdrawn`); the entry reads Saved again.
- `unpublish(key)` creates an `unpublish` submission already `approved`, with no moderator, and logs `unpublish`.
- `reply(id, body)` adds the owner's `reply`.

The local adapter (`local-provider.ts`) keeps every submission and event in one browser-wide key, `ttrpg-library:submissions`,
shared by every profile and not partitioned, as the reviews are ([reviews.md](reviews.md#the-store)), so a demo moderator sees a
demo author's submission. Its storage is wrapped, a record that fails the shape check is dropped, and changes in another tab
reach `useSubmissions()`.

### Submission rules

`site/src/lib/submissions/rules.ts` holds the gates, and the providers enforce them at their boundaries:

- `submitBlock`: `guest`, `not-owner`, `no-saved`, `problems` (the slot isn't clean), `already-pending` (a submission is in
  review), `policy` (the checkbox isn't ticked).
- `unpublishBlock`: `guest`, `not-owner`, `not-published` (no `publishedKey`), and `in-review` while a submission of it is in
  review.
- `textProblem`: a reply, comment, or reason is 1 to 2000 characters after trimming.
- `decideBlock(user, submission, decision)`: `guest`; `forbidden` without `moderate`; `own-submission` when the owner is the
  moderator and they lack `admin` (an admin may decide on their own); `wrong-status` unless pending or changes requested;
  `waiting-on-author` for Approve while changes are requested.

User-entry keys are per profile, so a submission names its entry by key and owner together (`isOf`, `refOf`).

`site/src/lib/user-library/rules.ts` holds `deleteBlock`, which the user library's `remove` enforces: a submitted entry
(pending, changes requested, approved, unpublishing) withdraws first (`submitted`); a record with a `publishedKey` is
unpublished, never deleted (`published`).

### The Submit step and the thread

**Submit** opens a panel under the row: "Submitting sends <name> to the moderators. Content on the site follows the content
policy.", the checkbox "I've read the content policy", Cancel, and Submit. Submit with the box unticked moves focus to it and
sends nothing.

`SubmissionThread` (`site/src/components/submissions/`) lists every event of the entry's submissions, oldest first, each
"@<who> <what> <when>" with its body; a moderator's event is marked. Under a Changes requested row it has a Reply box and
"Edit the entry, then Resubmit to send version <n>."; under a Rejected row it shows the reason in the thread.

### Reading a submission

`SubmissionView` is a `Dialog` from the right (from the bottom below 56rem) titled "Review mode · v<n> by @<username>". It
renders the snapshot's entry through the type's own `StatBlockView`, its refs printed as the names the library and the rules data have, with the ruleset module's derived values,
read-only. `EntryWithParts` draws it, as [Compare](create.md#fork-and-compare) does: a type with a page template of its own (class,
subclass, species) with that page's lines, texts, and tables. Authors open it from **View submitted version**; moderators from a queue row's name.

- **Changes since**, a toggle for version 2 and later and for an update, compares the snapshot with the previous version's
  (`previousVersion`, whatever became of it) or, for an update, with the live entry from `data/<ruleset>/<type>/<id>.json`.
  The other side renders hidden, and a line names the fields and components that differ: "Changes since v1: Armor class, Actions".
  Where the type's form names line paths, as the creature's does, `linesOf`, `differingPaths`, and `markDiffering` also mark the
  lines that differ, as the create page's compare does ([create.md](create.md#fork-and-compare)). A live entry that can't load says
  "The live entry couldn't be loaded" and leaves the toggle off.
- **An unpublish** shows the live entry with "Leaves the Library in the next release".
- **The foot**, for a moderator whom `decideBlock` allows, holds Approve, Comment, and Reject; each closes the drawer and
  opens the same box on the queue row, with focus in it.
- **A collision** the queue found, for a new entry still in review, is named above the snapshot and in Approve's confirmation: the library entry, linked, or
  the other submission and its author (`collision` in `site/src/lib/submissions/view.ts`).

### Moderation

`/moderation/` has a **Reviews | Submissions** switch in its hero's foot, each with its count (reported reviews; pending submissions), held in
the URL as `?queue=submissions` ([reviews.md](reviews.md#moderation)). `SubmissionsQueue`
(`site/src/components/moderation/`) is the Submissions side, for readers with `moderate`:

- **Filters**: status (Pending, Changes requested, Approved, Rejected, All; a withdrawn or replaced version is never listed),
  each with its count; a User select ("@name (n)" for everyone with a submission); a type select. Pending lists oldest
  submitted first, every other filter newest activity first. Empty Pending reads "Queue is clear."
- **Row**: the swatch and name, which opens the submission view, a status `Tag`, and a line: type · @author (sets the User
  filter) · "v<n>" with ", resubmitted" from v2 · "Update to a published entry" or "Unpublish, no review needed" · submitted
  when · "✓ No problems" or "Name collision" (a new entry's id or name matches a library entry of the type or another
  submission that holds its id; `collides` in `site/src/lib/submissions/view.ts`) · "History · <n> comments", which opens the thread.
- **Actions** on Pending and Changes requested rows: **Approve** (shown as a disabled "Waiting on the author" while changes are
  requested), **Comment**, **Reject**; on a moderator's own submission, "Your own: only an admin can approve it".
- **Approve** confirms in place, naming any collision, and the toast says it joins the next release. **Comment** opens the
  thread with a box and "Needs changes before approval" ticked: ticked, the submission goes back as Changes requested;
  unticked, it's a note. **Reject** needs a reason, which its chips fill in; an empty reason moves focus to the box.
- **Phone (below 56rem)**: the status filter is a select with counts over the User and type selects, and a row's actions are a
  full-width row under the entry.

The moderators' mutations, `approve(id)`, `comment(id, body, needsChanges)`, and `reject(id, reason)`, each check
`decideBlock` and the text, change the status, set `decidedBy` and `decidedAt` on Approve and Reject, and log the event. The
account menu's and drawer's **Moderation** count is reported reviews plus pending submissions.

### Releases

Approved submissions collect as the next **release**, which an admin starts by hand. `Release` (`site/src/lib/submissions/types.ts`)
holds its id, status (`collecting`, `validating`, `open`, `merged`, `published`), who started it and when, its submission ids,
and later its pull request and merge time. `releaseBlock` allows only an `admin`, only with something approved, and not while
another release is unfinished (`guest`, `forbidden`, `empty`, `running`).

Under the queue's Approved filter, the **release bar** (`ReleaseBar`) says how many approved entries wait, with **Start release**
for an admin (disabled with its reason) and "Admins only" for a moderator; with none, "Nothing waiting for a release." An admin
also gets **Download release** for the latest published release, read from the stored releases and submissions.

In the local scaffold `startRelease` publishes the batch at once: each new entry or update becomes `published` and each unpublish
`unpublished`, each logged by the Library; each owner's user entry takes its `publishedKey` (`<ruleset>/<type>/<entryId>`), or
loses it on an unpublish (`markPublished`); and the release is marked `published`. **Download release** gives
`release-<id>.zip` (`release-files.ts`, with the store-only `zip` exporter): `content/<ruleset>/<type>/<id>.json` for each published
entry and component, written as the create page's Download writes them, and `REMOVE.txt` listing the files of unpublished
entries and of components an update dropped or renamed, from which an admin can open a `manual/` pull request until the release job exists.

In Your library a published entry's **View** opens `/<ruleset>/<type>/<entryId>/` when `library.json` has it, and otherwise reads
"Not in this build yet"; the counts include it, and the hero's link to the published entries appears.

### Content policy

`/content-policy/` (`site/src/pages/content-policy.astro`) is the one home of the policy: entries published on the site keep to
the SRD's terms and Wizards of the Coast's guidance for creators, with links to the
[SRD](https://www.dndbeyond.com/srd) and the [Creator FAQ](https://www.dndbeyond.com/creator-faq). The Submit step links it.

## Extending

A hosted adapter implements `UserLibraryProvider` and is set with `setUserLibraryProvider`; `tests/site/user-library/provider.test.ts`
runs its contract cases against any adapter.
