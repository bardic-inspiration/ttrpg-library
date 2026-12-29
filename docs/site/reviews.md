# Reviews

## Purpose

Readers rate and comment on homebrew entries. This doc covers the store, the rules that gate it, and the one formula that turns reviews into a rating and a ranking. Official (SRD) entries are never reviewed. Ratings are never written into entries, `library.json`, or `config/types.json`; they are derived at view time from the store.

## Behavior

### The record

`Review` (`site/src/lib/reviews/types.ts`) holds an entry's key (`<ruleset>/<type>/<id>`, the Collection's key), the author's profile id and the display name copied when it was written, a whole-star rating of 1 to 5, a required comment, its state (`live` or `removed`), and the profiles that reported it. A removed review also holds who removed it and when. "Reported" is derived from the reports and the state, never stored. A removed review keeps its text so an admin can restore it, and stops counting.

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

- **The rating link** in the hero's corner (`RatingLink`) links to `#reviews`. Until the first browser read it makes no claim about the rating. It then shows the live mean and count, or that there are no reviews.
- **The Reviews section**, after the body and before the provenance line. `EntrySheet` renders the static `Reviews` heading (`#reviews`) so the anchor works before hydration, and without JavaScript says reviews need it; the `ReviewsSection` island sits under it. Its summary (`RatingSummary`) shows the mean, count and histogram when live reviews exist. Only ratings with reviews can narrow the list. If the last match disappears or is shown separately, the empty list offers **Clear**. Losing all live reviews clears the filter and leaves any tombstones. The list shows the first 10 reviews (`ReviewItem`) with **Show all** and a Highest, Newest, Lowest sort. The reader's own review sits under "Your review" with Edit and Delete, and the list leaves it out.
- **The margin's On this page** lists Reviews last.

What the form area shows follows `reviewBlock`: a guest gets a sign-in button after the list, a reader with none yet gets `ReviewForm`, an entry's author is told they can't review it, and a reader who has reviewed sees their own review. Every signed-in reader can Report another's review once; a moderator can also Hide it. A hidden review is a tombstone, "Removed by a moderator.", with no author, text, or rating. The section and the link don't print.

### Moderation

`/moderation/` (`ModerationPage`, on a `Sheet`) is for readers with `moderate`; anyone else sees "Moderators only." and no review or submission, and a guest a **Sign in** button. A top **Reviews | Submissions** switch, held in the URL as `?queue=submissions`, picks the queue; Submissions is the queue of entries authors sent ([user-library.md](user-library.md#moderation)). Under Reviews, a **Reported** tab lists live reviews with reports, the oldest report first, each with its entry, its report count, and **Keep** (clears the reports) and **Remove** (takes it down). A **Removed** tab lists removed reviews with their text, who removed them and when, and **Restore** for an `admin`. The account menu and the mobile drawer link to it, with the count of reported reviews and pending submissions, for a moderator or admin.

`/review-guidelines/` is the draft pre-release policy and the only place its text lives. The review form and the moderation page link to it.

### On the profile

`/profile/` lists **Your reviews** for a signed-in profile: one row per review the profile wrote, live or removed, with the entry as a link, **Edit** (opens the entry on `#reviews-edit`, which shows the review in its form) and **Delete**. A removed review shows "Removed by a moderator." and no Edit. Below the partition list, "Reviews written: n (shared in this browser)" notes that reviews aren't in the profile's partition. In the local scaffold, **Reset sample reviews** calls `resetSeed` and keeps the reviews readers wrote. Deleting the account deletes that profile's reviews first, and no one else's.

### Lists

Ratings are browser data, so a type list joins them onto its `library.json` records at view time (`withRatings` in `site/src/lib/gallery/ratings.ts`); nothing is written to `library.json`, an entry, or `config/types.json`. A record gains `rating` (the raw mean), `reviews` (the live count), and `ratingScore` (the weighted rating from `summary.ts`) as pseudo-paths, so the filter, the sorts, and the cells read them as they read a facet, and a new review changes the list with no reload. The detail pager joins them too, so a saved `f.rating` filter keeps its set.

A type with at least one homebrew entry (`FacetData.reviewable`, from the build) gets, and any other type has none of:

- **A Rating column** after the type's own columns and before Source: the compact `Rating` for an entry with reviews, a dash otherwise ("No reviews yet", or "Official entries aren't reviewed"). Its priority is 2. In the narrow table it can be selected beside Name and is shown when sorting by Rating.
- **A rating in the card foot**, after the tag and source, for an entry with reviews.
- **A Rating filter**, a segmented control of Any, 3★+, and 4★+ on the raw mean, written `f.rating=3` or `f.rating=4`. While it's active, official and unreviewed entries are out of the results. Its chip reads "Rating 4★+".
- **Rating and Reviews sorts.** Rating orders by the weighted score, so many reviews at a slightly lower mean beat a few at a perfect one; Reviews orders by count. An entry with no reviews goes last in either direction, and a header click opens either sort descending.

### The formula

`summary.ts` is the only place a mean, histogram, or score is computed. `summarize` counts live reviews. Entries are ranked by a weighted rating, `(v / (v + m)) * R + (m / (v + m)) * C`: `v` is the entry's review count, `R` its mean, `C` the mean of all live reviews, and `m` is `RATING_PRIOR_WEIGHT`. An entry needs `MIN_REVIEWS_RANKED` live reviews to rank; below that it shows its mean but is left out. `rankedEntries` orders by score, then count, then name. The landing page's Top rated ([Landing](landing.md#landing-page)) lists its first `TOP_RATED`, over the ruleset's homebrew entries only, so `C` is their mean.

## Extending

To change what a review may contain or who may act on it, edit `rules.ts` and the provider's checks together, and its tests. To add sample reviews, add rows to the seed; a test fails when an entry is renamed or removed.
