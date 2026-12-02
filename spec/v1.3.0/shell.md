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

- [Pages and navigation](../../docs/site.md#pages-and-navigation): the routes,
  the one-row header, and the footer.
- [Page header](../../docs/site.md#page-header): the header's search form, the
  cart, and Export.
- [Gallery](../../docs/site.md#gallery) "Layout": the Library's sidebar menu,
  its Type dropdown and Rules list, and the viewport-locked page.
- [Redirects](../../docs/site.md#redirects): the home URL and old type
  galleries.
- [Palette](../../docs/styling.md#palette),
  [Visual direction](../../docs/styling.md#visual-direction), and
  [Tokens](../../docs/styling.md#tokens): one paper-and-ink palette, accents for
  three types only.
- Code: `site/src/layouts/Base.astro`, `components/header/HeaderActions.tsx`,
  `components/Footer.astro`, `pages/index.astro`,
  `pages/[ruleset]/index.astro`, `pages/[ruleset]/[type]/index.astro`,
  `lib/gallery/library-url.ts`, `styles/tokens/`.

## Design

### Routes

| Route | Content |
|---|---|
| `/` | Redirects to the home ruleset's landing page, as it redirects to its Library now |
| `/<ruleset>/` | The ruleset's landing page ("The landing page" below) |
| `/<ruleset>/<type>/` | The type's list ([library.md](library.md)); no longer a redirect |
| `/<ruleset>/<type>/<id>/` | Detail page ([entry-page.md](entry-page.md)) |
| `/<ruleset>/rules/<page>/` | A rules page ([lookup.md](lookup.md)) |
| `/<ruleset>/sources/<source>/` | A source page ("Source pages" below) |

Other routes keep their content. Old links keep working (P9):

- **An old Library link**, `/<ruleset>/?…` with `f.type`, goes to that type's
  list with the rest of the query, so
  `/dnd-5e-2024/?f.type=dnd-5e-2024/spell&f.stats.level=3` opens
  `/dnd-5e-2024/spell/?f.stats.level=3`. One with `q` and no `f.type` goes to
  the ruleset's `defaultType` list with it. The landing page's script reads
  them (`homeScript` and `typeLibrary` in `library-url.ts` move with it); a
  bare landing URL stays.
- **The home URL's** `f.ruleset` rule is kept: it picks the ruleset, then the
  rule above applies.
- **Renamed types' pages** (`formerly`) redirect to the current type's list.

### The frame

Every page but print and capture has two columns from `56rem`: the contents
sidebar on the left, and the main column, which holds the top bar and the
page. Below `56rem` the sidebar is a drawer.

**The contents sidebar** (`components/shell/Contents.astro`, static) is dark,
like a book's binding, and scrolls on its own while the page scrolls. It
holds, in order:

1. **The site name**, "TTRPG Library", linking to the ruleset's landing page,
   with the ruleset's `label` and edition under it ("D&D 5e · 2024 rules").
2. **Library home**, linking to the landing page.
3. **The chapters**: the ruleset's types with entries, grouped under labelled
   headings, each type by its `plural` with its count of entries (every
   source) and a swatch of its accent color. The groups and their order are
   registry data: the ruleset gains `chapters`, a list of
   `{ "label": …, "types": […] }` (`dnd-5e-2024`'s: Bestiary & magic:
   creature, spell, item, equipment; Character options: class, subclass,
   species, background, feat; Adventures: encounter, map, module, character).
   A type with entries that no group names goes under a last "More" group, so
   a new type always shows.
4. **Rules**: the ruleset's rules pages, in `rules/pages.json` order, each with
   its count of sections, then its Extensions page when it has one. This
   replaces the Library menu's Rules list.
5. **Sources**: each source with entries, official first, then by count, each
   by name with "Official" or "Homebrew" and its author under it, and its count.
   An entry with no `source` counts under "Uncollected homebrew" by its
   author, or the ruleset's own name for an official primitive.
6. **The footer's links**, Attribution and GitHub, as now, at its foot. The
   site footer is removed.

The current page's link carries `aria-current="page"` and a gilt bar at its
left edge. On a detail page the entry's type is current; on a source's
filtered list, the type.

**The top bar** is one sticky row at the top of the main column:

- **Below `56rem`, first:** a menu button (`aria-controls` the sidebar,
  `aria-expanded`) that opens the sidebar as a drawer over the page, with a
  scrim. Escape, the scrim, and following a link close it.
- **Search:** a button styled as a field, "Search creatures, spells, items,
  rules…", with a `/` key hint, that opens the search palette
  ([lookup.md](lookup.md)). Until the palette is built, and without
  JavaScript, it is the current search form, which opens the `defaultType`
  list with `?q=`. The landing page leaves it out, since its own search leads
  the page.
- **The Collection**, right-justified ([collection.md](collection.md)).

The header's Export button goes; Export moves into the Collection
([collection.md](collection.md)).

### The landing page

`/<ruleset>/` (`pages/[ruleset]/index.astro`), static, top to bottom:

1. **"TTRPG Library"** as the `h1`, and under it the ruleset's label as a
   subheading ("D&D 5e 2024 Rules"). No slogan or paragraph.
2. **Search**, a wide field-styled button that opens the palette, with
   example queries as its placeholder.
3. **Quick reference**: groups of rule chips, each linking to the rule's
   section; [lookup.md](lookup.md) "Rule and entry previews" makes them open
   the rule's text in place. The groups are registry data: the ruleset gains `quickReference`, a
   list of `{ "label": …, "type": … }` (every primitive of a rules type, by
   name) or `{ "label": …, "refs": [ "glossary/dash", … ] }`. `dnd-5e-2024`'s
   are Conditions (`type: condition`), Actions in combat, and Often looked up.
4. **Chapters**: one tile per type, under the `chapters` groups: its `plural`,
   its count, and three of its entries' names. A tile links to the type's
   list.
5. **Rules**, anchored at `#rules`: the rules pages, as in the sidebar.
6. **Sources**, anchored at `#sources`: one card per source, drawn as a book
   with a spine: "Official" or "Homebrew", its name, "by <author> · <n>
   entries", a bar of its entries by type in their accent colors, and the counts
   by type in words. A card links to its source page.
7. **Recently added**: the twelve most recently created entries (no
   primitives), each with its key line ([library.md](library.md) "Key
   line") and its source.

### Source pages

`/<ruleset>/sources/<source>/`, static, one per source in the sidebar: the
status badge, the source's name as the `h1`, "by <author> · <n> entries in <k>
chapters", the type bar, then a section per type: its `plural`, its count, up
to twelve entries by name with their key lines, and "Browse in the Library",
which opens the type's list with Sources set to this source alone
([library.md](library.md)). `<source>` is the source's name as a slug; the
Uncollected group's is `uncollected-<author>`.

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

### Visual direction

The palette stays one set of light tokens, with no theme switch
([Palette](../../docs/styling.md#palette)). It adds:

- **Binding:** the sidebar's dark ground, its ink, its muted ink, and a gilt
  accent for the current link.
- **Desk and sheet:** the main column's ground is a slightly darker paper (the
  desk); lists, detail pages, and rules pages sit on lighter sheets with a
  thin border and a soft shadow.
- **An accent per type:** `tokens/content.css` gains an accent for every
  registered type, not only creature, item, and spell, each reaching 4.5:1 on
  the sheet and the desk. The sidebar swatches, chapter tiles, type bars,
  eyebrows, and stat-block headings read it.
- **Official and homebrew colors:** a green for official and a brown for
  homebrew, used by the source badges ([entry-page.md](entry-page.md)) and
  cross-source tags, each reaching 4.5:1 on its tinted ground.

The typefaces stay the Alegreya superfamily
([Visual direction](../../docs/styling.md#visual-direction)): Alegreya for
names, titles, and rules text, Alegreya SC for stat-block labels and section
headings, Alegreya Sans for controls, counts, and labels. Uppercase labels
(eyebrows, group headings) are Alegreya Sans at the small step, letter-spaced.

### Layout

Pages scroll as pages again. The Library's viewport lock
([Gallery](../../docs/site.md#gallery) "Layout") is removed: a list's toolbar
and its table's header row stay in view by sticking under the top bar
([library.md](library.md)). The `56rem` breakpoint is a token in
`tokens/components.css`, as `64rem` is now.

## Cases

- `creature/adult-black-dragon`'s page: the sidebar marks Creatures current;
  the breadcrumb is Library › Creatures › Adult Black Dragon, each a link but
  the last.
- `condition/fading`, a homebrew condition: the sidebar counts it under
  Bardic's Compendium of Test Fixtures; the Conditions quick-reference group
  lists only the SRD's primitives.
- `module/library-anomalies`, with no `source`: it counts under "Uncollected
  homebrew" by bardic-inspiration, whose source page lists it.
- The old link `/dnd-5e-2024/?f.type=dnd-5e-2024/spell&f.stats.level=3` opens
  the spell list on level 3.

## Done when

- `/<ruleset>/` builds the landing page with the sections above, and
  `/<ruleset>/<type>/` and `/<ruleset>/sources/<source>/` build for every type
  with entries and every source.
- A test checks the `chapters` and `quickReference` registry keys: every type
  and ref they name exists, and a type with entries in no group still shows.
- Tests check the old-link rules: `f.type` and `q` queries on `/<ruleset>/`
  resolve to the type's list with the rest of the query, and `/` keeps its
  `f.ruleset` rule.
- Every page has one breadcrumb whose items but the last are links.
- `npm run check` passes with the new tokens, and every type's accent is a
  token in `content.css`.

## Out of scope

- A ruleset switcher in the sidebar: the Rulesets track (#403).
- A dark theme: the site keeps one palette.
- Art on chapter tiles and source covers: the Images track (#316).
