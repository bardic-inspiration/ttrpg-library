# Landing and source pages

## Purpose

A ruleset's home page and the page for each source. The overview is [site.md](../site.md).

## Behavior

### Landing page

`/<ruleset>/` (`site/src/components/landing/Landing.astro`), static, on the
desk. Its data is read once per build (`site/src/lib/landing/load.ts`, rules
in `site/src/lib/landing/landing.ts`) from the sidebar's data and the same records.
Each section after the hero opens with a section head
([Components](components.md#component-reference) "SectionHeading"). Top to
bottom:

1. **The logo** as the `h1`, `--logo-landing-height` high.
2. **Search**, a wide [search field](search.md#search) (`--landing-search-height` high
   and up to `--landing-search-width` wide, with a search icon and the sheet
   shadow; `components/landing/LandingSearch.tsx`) that, empty and out of focus,
   reads "Look up anything:" followed by an official entry's name, one at a time
   in random order, fading in and out. Without JavaScript, it stays a search form
   (`role="search"`, labelled "Search") that opens the `defaultType` page with
   the query, `/<ruleset>/<defaultType>/?q=…`. The top bar leaves its own search
   out here ([Page header](shell.md#page-header)).
3. **Quick reference**, headed with the description "Hover or tap a rule to read
   it without leaving the page.": the registry's `quickReference` groups
   ([Type registry](../site.md#type-registry)), side by side as columns, as many as fit
   at `--quick-reference-min-width`, each under its label as a muted eyebrow,
   its rules as rule chips
   ([Components](components.md#component-reference) "Chip") that open rule
   previews in place ([Rule and entry previews](search.md#rule-and-entry-previews)) and
   link to their sections on the rules pages. A `type` group lists only the rules
   type's primitives, so the Conditions group lists the SRD's conditions and no
   homebrew condition. A key the rules don't have, and a group left with none,
   are left out; a ruleset with no `quickReference` has no section.
4. **Chapters**, its head reading "<n> entries and <m> rules": the sum of the
   tiles' counts, and the sum of the rules pages' counts of sections. Then the
   sidebar's chapter groups, each label a muted eyebrow over a grid of tiles at
   `--tile-min-width`. A tile (the `tile` layout of the shared Card, carrying the type's `data-type`) is a sheet with
   a thin-rule border, the card radius, and the sheet shadow: its `plural` in
   the display face at `--tile-title-size` in the type's accent, its count at
   the right in the muted ink, and under them three of its entries' names,
   spread evenly through them in name order, in the secondary ink, ending with
   "…" when the type has more. It links to the type's page. Hovered, its
   border takes the accent and it rises by a thin rule's width, at once under
   reduced motion.
5. **Rules**, anchored at `#rules`: the sidebar's rules pages as entry rows
   ([Components](components.md#component-reference) "Entry row"), each with
   its count of sections as its key line ("142 sections") in the rules accent.
6. **Sources**, anchored at `#sources`, its head reading "Official rules and
   homebrew, published as packages by their authors.": the sidebar's sources,
   in its order, as cards in a grid at `--source-card-min-width`. A card (the `source` layout of the
   shared Card) is a sheet in two columns. The **spine**, `--spine-width` wide, the binding for
   an official source and the homebrew spine for a homebrew one, holds the
   status word, "Official" or "Homebrew", set from bottom to top in gilt small
   caps, hidden from assistive technology. The **body** is the shared `SourceSummary`, which holds its status tag
   ([Components](components.md#component-reference) "Tag"), its name
   in the display face, "by <author> · <n> entries" in the muted ink, a bar of
   its entries by type in their accents (hidden from assistive technology), and
   the same counts in words, "329 creatures · 339 spells", in chapter order. A
   card links to the source's page ([Source pages](#source-pages)); hovered,
   its border darkens to the strong rule.
7. **Recently added**: the twelve entries of the ruleset created most
   recently (`meta.createdAt`), newest first, then by name; primitives, which
   have no creation date, are left out. Each is an entry row with its key line
   ([Key lines](gallery.md#key-lines)) and, under its name, the source it counts under,
   then its author when it's homebrew ("Uncollected homebrew ·
   bardic-inspiration"), the rows flowing in columns.

The page's head runs the script that sends an old Library link on
([Redirects](../site.md#redirects)); it isn't a redirect page, so it's indexed.

### Source pages

`/<ruleset>/sources/<source>/` (`site/src/components/landing/SourcePage.astro`,
data in `site/src/lib/landing/source-page.ts` and `loadSourcePages` in
`site/src/lib/landing/load.ts`), static, one per source in the contents
sidebar ([Contents sidebar](shell.md#contents-sidebar)). `<source>` is the source's
name as a slug (lower case, accents dropped, each run of other characters a
hyphen: `srd-5-2`); the Uncollected group's is `uncollected-<author>`. A slug a
source earlier in the sidebar's order took gains `-2`, `-3`, and so on, so
every source has its own page. Top to bottom, after the breadcrumb:

1. **The status tag**, "Official" in green or "Homebrew" in brown
   ([Components](components.md#component-reference) "Tag").
2. **The source's name** as the `h1`, in the display face at the page title
   size.
3. **"by <author> · <n> entries in <k> chapters"** in the muted ink, a chapter
   being a type it has entries of.
4. **The type bar**, up to `--source-type-bar-width` wide, and its counts in
   words, as the landing page's source card draws them
   (`components/shared/TypeBar.astro`). Items 1 to 4 are the shared
   `SourceSummary`, the body of the landing page's source card.
   **The gallery** closes the hero: a cycling `CardGallery`
   ([Components](components.md#component-reference) "CardGallery") of
   Library cards drawn from a pool of up to 24 of the source's entries, chosen
   at random each build (`sourcePool` in `lib/landing/load.ts`).
5. **A section per type** the source has entries of, in chapter order, on the
   desk rather than a sheet. A section head
   ([Components](components.md#component-reference) "SectionHeading") holds
   its `plural` in the type's accent, its count as the description, and
   **Browse in the Library →**, which opens the type's page with Sources set
   to this source: an official source is the Official box
   (`f.author=publisher`), a homebrew source its Source value
   (`f.source=<name>`), and the Uncollected group its author's Author value
   (`f.author=<author>`). The Library has no filter for entries with no
   `source`, so the Uncollected group's link also shows that author's
   collected entries ([Gallery](gallery.md#gallery) "Filters"). Under it, its first
   twelve entries and carded primitives by name, as entry rows with their key
   lines ([Key lines](gallery.md#key-lines)) and no second line, each linking to its
   page or section. Opening an entry from a source page hands all of that
   source's entries of the type, by name, to the detail page as its set
   ([Detail page](detail.md#detail-page)). A type with more than twelve ends with **See all <n>**, a
   link to the same place as Browse.


## Where the rules live

- `site/src/components/landing/`: the landing page, its search field, and the source page.
- `site/src/lib/landing/`: their logic.
