# Reviews

## Purpose

Readers rate and comment on homebrew entries. This doc covers the store, the rules that gate it, and the one formula that turns reviews into a rating and a ranking. Official (SRD) entries are never reviewed. Ratings are never written into entries, `library.json`, or `config/types.json`; they are derived at view time from the store.

## Behavior

### The record

`Review` (`site/src/lib/reviews/types.ts`) holds an entry's key (`<ruleset>/<type>/<id>`, the Collection's key), the author's profile id and the display name copied when it was written, a whole-star rating of 1 to 5, a required comment, its state (`live` or `removed`), and the profiles that reported it. "Reported" is derived from the reports and the state, never stored. A removed review keeps its text so an admin can restore it, and stops counting.

### The store

`ReviewsProvider` (`site/src/lib/reviews/provider.ts`) is the contract: a synchronous `getSnapshot`, `subscribe`, and async mutations that return `{ ok: true, review }` or `{ ok: false, code }`. A hosted adapter can replace the local one, as it can for `AuthProvider` ([`auth.md`](auth.md)).

The local adapter (`local-provider.ts`) keeps every review in local storage under one key. It is shared, not partitioned: every profile and the signed-out guest read the same reviews, because the point is seeing another reader's review. Deleting an account doesn't clear it; `deleteBy` does. With storage blocked, reviews last only for the page. A stored record that fails the shape check is dropped on read. Changes in this page, in another tab, or of the signed-in profile reach `useReviews()`.

The first read with nothing stored writes the sample reviews from [`config/review-seed.json`](../../config/review-seed.json). `resetSeed` replaces only the sample reviews and keeps the ones readers wrote. A test checks that every seed entry exists in `content/` and is not official.

### Where the rules live

`rules.ts` holds every gate, and the provider enforces them at its boundary, so the UI only decides what to show:

- `isReviewable`: official entries are not.
- `reviewBlock`: why a profile can't review an entry (`guest`, `forbidden`, `official`, `own-entry`, `already-reviewed`). One review per profile per entry, removed ones included, and none on your own entry.
- `commentProblem`: a comment is 20 to 2000 characters after trimming.
- Reporting needs a signed-in profile with `review`, works once per profile, and not on your own review. `keep` (dismiss reports) and `takedown` need `moderate`; `restore` needs `admin`. An author edits or deletes their own review.

The capabilities come from `site/src/lib/auth/permissions.ts`.

### On the detail page

Every homebrew entry's page (`/<ruleset>/<type>/<id>/`) has three review parts; official entries have none. `isReviewable` decides in the route, which passes it down as `reviewable`.

- **The rating link** in the hero's actions (`RatingLink`): "★ 3.4 · 5 reviews ↓" or "No reviews yet ↓", linking to `#reviews`.
- **The Reviews section**, after the body and before the provenance line. `EntrySheet` renders the static `Reviews` heading (`#reviews`) so the anchor works before hydration, and without JavaScript says reviews need it; the `ReviewsSection` island sits under it. It shows the summary (`RatingSummary`: the rating, the count, and a histogram whose rows narrow the list to one rating), a Highest, Newest, Lowest sort, the first 10 reviews (`ReviewItem`) with **Show all**, and the form area. The reader's own review sits under "Your review" with Edit and Delete, and the list leaves it out.
- **The margin's On this page** lists Reviews last.

What the form area shows follows `reviewBlock`: a guest gets a sign-in button, a reader with none yet gets `ReviewForm`, an entry's author is told they can't review it, and a reader who has reviewed sees their own review. Every signed-in reader can Report another's review once; a moderator can also Hide it. A hidden review is a tombstone, "Removed by a moderator.", with no author, text, or rating. The section and the link don't print.

### The formula

`summary.ts` is the only place a mean, histogram, or score is computed. `summarize` counts live reviews. Entries are ranked by a weighted rating, `(v / (v + m)) * R + (m / (v + m)) * C`: `v` is the entry's review count, `R` its mean, `C` the mean of all live reviews, and `m` is `RATING_PRIOR_WEIGHT`. An entry needs `MIN_REVIEWS_RANKED` live reviews to rank; below that it shows its mean but is left out. `rankedEntries` orders by score, then count, then name.

## Extending

To change what a review may contain or who may act on it, edit `rules.ts` and the provider's checks together, and its tests. To add sample reviews, add rows to the seed; a test fails when an entry is renamed or removed.
