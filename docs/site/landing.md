# Landing and source pages

## Purpose

A ruleset's home page and the page for each source. The overview is [site.md](../site.md).

## Behavior

### Landing page

`/<ruleset>/` (`site/src/components/landing/Landing.astro`), static apart from
its Top rated island, on the desk. Its data is read once per build (`site/src/lib/landing/load.ts`, rules
in `site/src/lib/landing/landing.ts`) from the sidebar's data and the same records.
Each section after the hero opens with a section head
([Components](components.md#component-reference) "SectionHeading"). Top to
bottom:

1. **The hero**, a `cover` [PageHero](components.md#component-reference) in gilt: **the logo** as the
   `h1`, `--logo-landing-height` high, over the search.
2. **Search**, in the hero, a wide [search field](search.md#search) (`--landing-search-height` high
   and up to `--landing-search-width` wide, with a search icon and the sheet
   shadow; `components/landing/LandingSearch.tsx`) that, empty and out of focus,
   reads "Look up anything:" followed by an official entry's name, one at a time
   in shuffled rounds, fading in and out. Reduced motion keeps the first suggestion
   still, even if the preference changes mid-fade. The logo and field shrink to
   the cover. Without JavaScript, it stays a search form
   (`role="search"`, labelled "Search") that opens the `defaultType` page with
   the query, `/<ruleset>/<defaultType>/?q=…`. The top bar leaves its own search
   out here ([Page header](shell.md#page-header)).
3. **Chapters**, its head reading "<n> entries and <m> rules": the sum of the
   chapters' counts, and the sum of the rules pages' counts of sections. Then
   [the shelf](#the-shelf): the sidebar's chapter groups, then its rules pages,
   as books.
4. **Bookmarks**, then [the bookmarks](#bookmarks). A ruleset with no
   `quickReference` has no section.
5. **Sources**, anchored at `#sources`: the sidebar's sources, in its order, as cards in a grid at `--source-card-min-width`. A card (the `source` layout of the
   shared Card) is a sheet in two columns. The **spine**, `--spine-width` wide, the binding for
   an official source and the homebrew spine for a homebrew one, holds the
   status word, "Official" or "Homebrew", set from bottom to top in gilt small
   caps, hidden from assistive technology. The **body** is the shared
   `SourceSummary`, which holds its status tag
   ([Components](components.md#component-reference) "Tag"), its name in the
   display face, "by <author> · <n> entries" in the muted ink, and its counts
   by type in words, "329 creatures · 339 spells", in chapter order. Each count
   wraps with its noun and trailing separator. A card links to the source's page ([Source pages](#source-pages)); hovered,
   its border darkens to the strong rule.
6. **Recently added**: the eight entries of the ruleset created most
   recently (`meta.createdAt`), newest first, then by name; primitives, which
   have no creation date, are left out. Each is an entry row with its key line
   ([Key lines](gallery.md#key-lines)) and, under its name, the source it counts under,
   then its author when it's homebrew ("Uncollected homebrew · by
   bardic-inspiration"). Both lists use the same byline and let it wrap. The rows flow in columns
   on a card (the shared Card's `--card-*` ground, border, radius, and shadow),
   each led by a small spine in its type's accent, `--recent-spine-width` wide
   and capped in the binding (`--recent-spine-cap`), as the shelf's books are.
   The rule under each row overlaps the card's foot, so the last row's is
   clipped.

7. **Top rated**, beside Recently added in the page's last row (`.landing__pair`,
   stacked below `--landing-pair-min-width`): the ruleset's homebrew entries
   with at least `MIN_REVIEWS_RANKED` live reviews, best first by the weighted
   rating ([Reviews](reviews.md#the-formula)), at most `TOP_RATED` (eight). It is
   an island, because ratings are browser data: without JavaScript only its
   heading and a note show. Each row starts with its rank
   in the displayed list, followed by the entry, its key line, its rating,
   and "<source> · by <author>". A **type menu** at the heading's end
   (a Popover of radios, "All types" then each type with a ranked entry and its
   count) narrows the list. Counts include every eligible candidate before the
   eight-row limit. The choice is kept for the session, and a type with
   none ranked falls back to All types. The section is left out when the
   ruleset has no homebrew entries.

The page's head runs the script that sends an old Library link on
([Redirects](../site.md#redirects)); it isn't a redirect page, so it's indexed.

### Bookmarks

The landing page's quick reference (`site/src/components/landing/Bookmarks.astro`):
the registry's `quickReference` groups ([Type registry](../site.md#type-registry)),
side by side as many as fit at `--bookmarks-min-width`, one under another on a
phone. The last group spans both columns if unpaired. Each group is a card (the shared Card's `--card-*` ground, border,
radius, and shadow). Its head is a ribbon hanging from the card's top edge
(`--bookmark-ribbon-width` by `--bookmark-ribbon-height`, its tail notched),
its label as a muted eyebrow, and its count of rules. The groups dye their
ribbons in turn with `--bookmark-dye-1` to `-3`. Its rules follow in two
columns, indented past the ribbon, as underlined links that fill their cells
and turn to the accent on hover. They're rule links (`a.ref-link`), so they
open rule previews in place
([Rule and entry previews](search.md#rule-and-entry-previews)) and link to
their sections on the rules pages. A `type` group lists only the rules type's
primitives, so the Conditions group lists the SRD's conditions and no homebrew
condition. A key the rules don't have, and a group left with none, are left
out.

### The shelf

The landing page's chapters and rules pages as books on a shelf
(`site/src/components/landing/Shelf.astro`, data in
`site/src/lib/landing/shelf.ts`), each a
[Volume](components.md#component-reference) that links to its page. A group
of books per sidebar chapter group, its types in the group's order, then the
rules pages as one group anchored at `#rules`, in `rules/pages.json` order.
A visible Rules heading distinguishes these books from chapters with the same
titles. Groups start at the left and wrap whole when the row fills. A group
wider than the page wraps onto the rows below.
On a narrow shelf (its container under 32rem), each group is instead a stack
of books lying on their sides, head to the left, so a spine reads title,
series, number from left to right. A spine stretches lengthwise to the
column, up to `--volume-stack-unit-max` a unit, its type sized in those units
so its lines fit their panels; it keeps its thickness. The stacks sit one
under another, `--shelf-stack-gap` apart, with no shelf drawn.

- **A type's book** sets its `plural` as its title, its group's label as its
  series, and "VOL. <n>" as its number, counting from 1 through its group.
  Its registry `spine` ([Type registry](../site.md#type-registry)) sets its
  width, and may set a series and a number in their place. Its grounds take
  its type's accent; the Variant Rules group's take the binding. Its
  accessible name is its `plural` and count, "Creatures, 329 entries".
- **A rules page's book** sets its title as its title, the ruleset's
  official source ("SRD 5.2") as its series, and "Chapter <n>" as its
  number. It is `xs` wide when its title takes one line, `s` when two, its
  grounds brown. Its accessible name is its title and its count of sections,
  "Glossary, 142 sections".

A click on a book makes room for it on its row
(`site/src/lib/landing/shelf-motion.ts`): the gap on its left inside its group
widens by `--tip-spread`, the gap on its right opens to the room it needs to
tip (its height times the sine of `--tip-angle`), and the gaps between the
row's groups share the difference, closing no further than `--tip-min-gap`,
so the row's first and last edges stay put. A book at the row's end gets its
room from those gaps. The books slide over `--shelf-slide-duration`. Then the
book tips about its foot's right corner onto its neighbour, which gives under
the blow, and rebounds a little. In a stack, a click opens a gap of `--tip-spread` either side of the book
instead: the books under it stay put, it rises one spread, and those over it
two. After `--tip-pause`, it's pulled out: it
turns to `--pull-angle` and grows to `--pull-scale` (`--pull-stack-scale`
lying down) on its way to the middle
of the landing page's visible part, while the other books shrink and fade and
the rest of the page fades to the desk. The book fades last, and its page
opens. A click while that runs does nothing. A modified click, and any click
under reduced motion, opens the link at once. Back on the landing page from
the page it opened, the shelf is as it was. The script is
`site/src/lib/landing/shelf-client.ts`; its timings and distances are the
shelf's tokens. The full motion takes 750ms upright and 560ms stacked.

### Source pages

`/<ruleset>/sources/<source>/` (`site/src/components/landing/SourcePage.astro`,
data in `site/src/lib/landing/source-page.ts` and `loadSourcePages` in
`site/src/lib/landing/load.ts`), static, one per source in the contents
sidebar ([Contents sidebar](shell.md#contents-sidebar)). `<source>` is the source's
name as a slug (lower case, accents dropped, each run of other characters a
hyphen: `srd-5-2`); the Uncollected group's is `uncollected-<author>`. A slug a
source earlier in the sidebar's order took gains `-2`, `-3`, and so on, so
every source has its own page. Top to bottom, after the breadcrumb:

1. **The hero**, a `cover` PageHero
   ([Components](components.md#component-reference) "PageHero"): "Official
   source" or "Homebrew source" as its eyebrow, in that status's color, which
   also tints its ground; the source's name as the `h1`; "by <author>"; and
   its description, from the registry's `sources`
   ([Type registry](../site.md#type-registry)). A source with none there shows
   no description. Its foot links to each section below, with its type's swatch,
   count and singular or plural count hint. The return link after the last
   section goes back to this index (`#source-sections`).
2. **A section per type** the source has entries of, in chapter order, each a
   full-width row on the desk. Its section head
   ([Components](components.md#component-reference) "SectionHeading",
   `ribbon`) holds its `plural` in the type's accent, a sample count such as
   "12 of 329" and a "Browse all" link. The title and action both open the
   type's page with Sources set to this source.
   An official source is the Official box (`f.author=publisher`), a homebrew
   source its Source value (`f.source=<name>`), and the Uncollected group its
   author's Author value (`f.author=<author>`). The Library has no filter for
   entries with no `source`, so the Uncollected group's link also shows that
   author's collected entries ([Gallery](gallery.md#gallery) "Filters"). The
   action here reads "Browse by <author>".
   Under it is a carousel of up to twelve of its entries' Library cards, drawn
   at random each build (`sectionCards` in `lib/landing/load.ts`), four to a
   row where they fit, each edged in the type's accent. Overflowing rows add
   Previous and Next controls. Swipe and Tab work across the same cards.
   The cards leave out
   their source; a variant rule that other entries require says how many
   ("Used by 7 entries"). Opening an entry from a source page hands all of that
   source's entries of the type, by name, to the detail page as its set
   ([Detail page](detail.md#detail-page)).
3. **Rules from other sources**, omitted when empty: the variant rules outside
   the source that its entries require, derived at build time from entry-level
   `requires` links (`sourceDependencies`), each with its source tag and the
   entries in this source that use it under "Required here by". The count on
   the rule covers the whole Library.

## Where the rules live

- `site/src/components/landing/`: the landing page, its search field, and the source page.
- `site/src/lib/landing/`: their logic.
