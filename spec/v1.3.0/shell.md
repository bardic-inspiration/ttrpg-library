---
issue: 532
depends: []
---

# Site shell and landing page

## Goal

Make the site read as a polished sourcebook rather than a wiki. Every page
sits in the same frame: a contents sidebar that names every chapter, rules
page, and source, and a thin top bar with search and the Collection. Each
ruleset gets a landing page that opens on search and quick reference, then
lists its chapters and sources. The redesign as a whole is shown by the
prototype on the `spike/sourcebook-prototype` branch (`prototype/README.md`).
This area serves P9 (stable URLs, an original look) and P10.

## Current

- [Pages and navigation](../../docs/site.md#pages-and-navigation) and
  [The frame](../../docs/site.md#the-frame): the routes, the contents sidebar,
  and the top bar.
- [Page header](../../docs/site.md#page-header): the top bar's search form, the
  cart, and Export.
- [Landing page](../../docs/site.md#landing-page): each ruleset's landing
  page.
- [Redirects](../../docs/site.md#redirects): the home URL and old Library
  links.
- [Palette](../../docs/styling.md#palette): the binding, desk, sheet, official,
  and homebrew colors, and an accent per type.
- Code: `site/src/layouts/Base.astro`, `components/shell/Contents.astro`,
  `components/header/HeaderActions.tsx`, `pages/index.astro`,
  `pages/[ruleset]/index.astro`, `pages/[ruleset]/[type]/index.astro`,
  `components/landing/Landing.astro`, `lib/gallery/library-url.ts`,
  `lib/contents.ts`, `lib/landing.ts`.

## Design

### The top bar

The frame and its contents sidebar are built
([The frame](../../docs/site.md#the-frame)). What's left of the top bar:

- **Search:** a button styled as a field, "Search creatures, spells, items,
  rules…", with a `/` key hint, that opens the search palette
  ([lookup.md](lookup.md)). Without JavaScript, it stays the search form
  ([Page header](../../docs/site.md#page-header)).

### The landing page

The landing page is built ([Landing page](../../docs/site.md#landing-page)).
What's left of it:

- **Search** becomes a wide field-styled button that opens the palette, with
  example queries as its placeholder.
- **Quick reference** chips open the rule's text in place
  ([lookup.md](lookup.md) "Rule and entry previews").
- **Sources**: a card links to its source page ("Source pages" below).
- **Recently added**: each entry shows its key line ([library.md](library.md)
  "Key line") in place of its type's label.

### Source pages

`/<ruleset>/sources/<source>/`, static, one per source in the sidebar: the
status badge, the source's name as the `h1`, "by <author> · <n> entries in <k>
chapters", the type bar, then a section per type: its `plural`, its count, up
to twelve entries by name with their key lines, and "Browse in the Library",
which opens the type's list with Sources set to this source alone
([library.md](library.md)). `<source>` is the source's name as a slug; the
Uncollected group's is `uncollected-<author>`. Each source in the contents
sidebar ([Contents sidebar](../../docs/site.md#contents-sidebar)) becomes a link
to its page.

### Breadcrumbs

Every page below the landing page opens with a breadcrumb `nav` labelled
"Breadcrumb", every item but the current page a link:

- A type's list: Library › <Plural>.
- A detail page: Library › <Plural> › <name>; [entry-page.md](entry-page.md)
  "Breadcrumb" puts the set it was opened from in the middle.
- A rules page: Library › Rules › <page>, Rules linking to the landing page's
  `#rules`.
- A source page: Library › Sources › <source>, Sources linking to the landing
  page's `#sources`.

### The source band

A shared component (`components/shared/SourceBand`, Astro and Preact) that
says whose an entry is: a tinted band linking to the entry's source page.

- **Official:** a green band with a solid "Official" badge, the source's name
  in bold ("SRD 5.2"), and "by <publisher>".
- **Homebrew:** the same in brown, "Homebrew", the source's name (or
  "Uncollected homebrew"), and "by <author>".

It wraps inside its band, never widening the page. Detail pages and the
preview pane show it ([entry-page.md](entry-page.md),
[library.md](library.md)).

### Sheets

The tokens are built ([Palette](../../docs/styling.md#palette)). Lists,
detail pages, and rules pages sit on sheets (`--color-sheet`) with a thin
border and a soft shadow, on the desk. The chapter tiles, type bars, eyebrows,
and stat-block headings read the type's accent.

## Cases

- `creature/adult-black-dragon`'s page: the sidebar marks Creatures current;
  the breadcrumb is Library › Creatures › Adult Black Dragon, each a link but
  the last.
- `condition/fading`, a homebrew condition: the sidebar counts it under
  Bardic's Compendium of Test Fixtures.
- `module/library-anomalies`, with no `source`: it counts under "Uncollected
  homebrew" by bardic-inspiration, whose source page lists it.

## Done when

- `/<ruleset>/sources/<source>/` builds for every source.
- Every page has one breadcrumb whose items but the last are links.

## Out of scope

- A ruleset switcher in the sidebar: the Rulesets track (#403).
- A dark theme: the site keeps one palette.
- Art on chapter tiles and source covers: the Images track (#316).
