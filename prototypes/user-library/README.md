# User Library and Submissions: prototype handoff

A clickable prototype of two pages: **Your library**, where an author tracks
autosaved drafts and finished entries and submits them, and the moderators'
**Submissions** queue with Approve, Comment, and Reject. It is a reference for
porting into the site on `dev/` branches, not code to merge: this is a
`spike/` branch and fails CI by design. The port's plan is the spec issue
that links this branch, #877.

- Live prototype (Claude artifact): https://claude.ai/artifact/1mGktq7JA85XsVUM7g2qJN
- Plan the prototype follows: https://claude.ai/artifact/B6jT6HKZLm8VTfc4JKVBHc
- Open [`index.html`](index.html) in a browser. It is one self-contained file
  (it loads the Alegreya fonts from Google Fonts).

## Using it

The dark strip at the top is not part of the design:

- **Page** switches between Your library and Submissions.
- **View as** switches between an author (Reif) and an admin (Morgan), so
  the own-submission rule and the release bar show.
- **Frame** switches between Desktop and Phone (390px). The URL hash keeps
  it: `#library`, `#submissions`, `#library-phone`, `#submissions-phone`.

Actions that would leave the page (opening a create form, the Library, a
live entry) show a note in the toast instead.

## The design in one paragraph

Your library is one sheet with two lists: drafts are plain links, newest
first, with forks under their parent; finished entries are a ledger sorted by
last change, each row with a status tag, one primary action, and a ⋯ menu.
Submit opens a panel under the row with one line linking the content policy
and an "I've read the content policy" checkbox. Changes requested and
Rejected rows open their thread under themselves. The Submissions queue is the
same ledger read from the moderator's side, behind a Reviews | Submissions
switch: status, user, and type filters; Approve confirms in place; Comment
has "Needs changes before approval" ticked by default; Reject needs a reason;
a row's name opens the submitted version in a side drawer; the Approved
filter shows the release bar with Start release for admins.

## Decisions from review

The owner's decisions of Dec 18 are listed in the plan and in #877
("Decisions made"). In the prototype:

- Published entries are credited to the account's username.
- Approved entries wait for a release that an admin starts by hand.
- Rejected entries can be submitted again as a new version.
- Unpublish needs no moderator and leaves the entry as Saved.
- Only admins can approve their own submission.
- The phone layout was fixed after the owner's Android screenshot on Dec 18
  and has not been confirmed on a phone since.
- Every sample is invented homebrew.
