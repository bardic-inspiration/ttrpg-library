---
issue: 532
depends: []
---

# Entry pages

## Goal

Make a detail page a beautiful, full representation of its entry, and keep a
DM inside the set they were browsing. The stat block becomes a full sheet,
with its name once; the margin beside it holds what the entry links to and
what's like it; a band at the top says whether it's official or homebrew and
where it's from, so a phone reader never mistakes one for the other; and
previous and next step through the list or source the reader came from, never
into content their filters left out. It serves P5 (official and custom
content kept distinct), P6, and P9.

## Current

- [Detail page](../../docs/site.md#detail-page): the two-column sheet and margin
  layout, hero, screen stat block, On this page, one-list-per-label links with
  rule chips and entry rows, similar entries, and provenance.
- [Breadcrumbs](../../docs/site.md#breadcrumbs): the detail page's trail.
- Code: `site/src/components/detail/EntryDetail.astro`,
  `site/src/components/detail/EntryFrame.astro`,
  `site/src/components/detail/EntrySheet.astro`,
  `site/src/components/detail/EntryMargin.astro`,
  `site/src/components/detail/EntryActions.tsx`, `site/src/lib/refs.ts`,
  `site/src/lib/margin.ts`, `site/src/lib/similar.ts`,
  `site/src/pages/[ruleset]/[type]/[id].astro`.

## Design

### The set

A detail page steps through a **set**: the list it was opened from.

- **From a type's list:** its results in their order, under its filters
  ([Gallery](../../docs/site.md#gallery) "Opening an entry").
- **From a source page:** that source's entries of the type, by name.
- **From a detail page in the set**, by previous or next: the same set. The
  set lasts while the reader moves between detail pages; any other page ends
  it.
- **From anywhere else** (search, a margin link, a recent list, a direct
  visit): the type's list under its current filters (the session's saved
  query for the type, else the defaults).

The set is kept in session storage (`ttrpg-library:set`): its keys, the href
of its list or source page, and its label. Every page that isn't a detail page
clears it on load. It needs JavaScript; without it the page has no pager.

**The pager**, beside the breadcrumb: **previous** and **next** buttons, each
with a chevron and the neighbor's name, ellipsized, titled "Previous: <name>"
or "Next: <name>"; a button is left out at either end. Each is a small
bordered button on the sheet, up to `14rem` wide. From `40rem` they sit at the breadcrumb's right; below `40rem`
they take a row of two equal columns filling the width, a lone button keeping
its own column (next on the right).

**The set line**, on its own line under the breadcrumb, wrapping, in Alegreya
Sans at `0.92rem` in the muted ink: a link back to the set, underlined in the
secondary ink, "27 of 45 creatures · SRD 5.2, Dragon" for a list (its active
filters, the first two then "+n") or "2 of 73 creatures in Bardic's
Compendium of Test Fixtures" for a source.

**Outside the set.** When the entry isn't in the type's current filters, the
page has no pager, and the set line reads "Not in your current filters (<the
filters>)" with a **Reset filters** button. Reset clears the type's saved
filters to the defaults; if the entry is still outside (a homebrew entry under
the official-only default), Sources also take the entry's source, so the set
holds it. The page then shows its pager in the new set, the toast says
"Creatures filters reset", and focus moves to the set line's link. The
"Not in your current filters" text is italic, and Reset filters is a small
secondary button.

**Swipe and keys.** On a detail page, a quick horizontal swipe (over 70px,
twice as far as it moves vertically, within 0.7s, not starting in a table
that scrolls sideways) goes to the next entry leftward and the previous
rightward. ← and → do the same, unless focus is in a field or an overlay is
open.

### Breadcrumb

As in [Breadcrumbs](../../docs/site.md#breadcrumbs), with the set as its middle item:
Library › Creatures › Adult Black Dragon from a list, Library › Bardic's
Compendium of Test Fixtures › Creatures › Blindclaw Crayfish from a source.
Every item but the entry is a link.

## Cases

- `creature/blindclaw-crayfish` opened from its source page: "2 of 73 creatures
  in Bardic's Compendium of Test Fixtures"; next is the third creature by name.
- `creature/scree-pika` opened from search with the creature list on official
  only: "Not in your current filters (Official)"; Reset filters gives it a set
  with Official and its source.
- `item/arrow-catching-shield` on a phone: previous and next fill the width in
  two equal columns.

## Done when

- Tests cover the set: its choice by where the page was opened, its kept and
  cleared states, the outside case, and Reset filters adding the entry's
  source.
- `npm run a11y` passes on the first detail page of each type.

## Out of scope

- Art in the hero: the Images track (#316).
- Export from a detail page: an open question in v2.0.0's Spec
  Considerations issue (#370).
