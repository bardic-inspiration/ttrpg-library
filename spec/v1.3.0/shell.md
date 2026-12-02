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
  [The frame](../../docs/site.md#the-frame): the routes, and the contents
  sidebar and top bar every page sits in.
- [Page header](../../docs/site.md#page-header): the top bar's search form,
  the cart, and Export.
- [Gallery](../../docs/site.md#gallery) "Layout": the Library's menu, its Type
  dropdown and Rules list.
- [Redirects](../../docs/site.md#redirects): the home URL and old type
  galleries.
- [Palette](../../docs/styling.md#palette): the binding, desk, sheet,
  official, and homebrew colors, and an accent per type.
- Code: `site/src/layouts/Base.astro`, `components/shell/Contents.astro`,
  `lib/shell/`, `components/header/HeaderActions.tsx`, `pages/index.astro`,
  `pages/[ruleset]/index.astro`, `pages/[ruleset]/[type]/index.astro`,
  `lib/gallery/library-url.ts`.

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

The frame is built ([The frame](../../docs/site.md#the-frame)). What changes
in it comes with the parts below and the later areas:

- **Links:** the site name and Library home open the landing page, and a
  chapter its type's list, once those pages are built ("Routes"). Each source
  in the sidebar links to its source page ("Source pages"). On a type's list
  the type is current, and on a source's filtered list, the type.
- **Search:** a button styled as a field, "Search creatures, spells, items,
  rules…", with a `/` key hint, that opens the search palette
  ([lookup.md](lookup.md)). Until the palette is built, and without
  JavaScript, it is the current search form, which opens the `defaultType`
  list with `?q=`. The landing page leaves it out, since its own search leads
  the page.
- **The Collection**, right-justified ([collection.md](collection.md)). The
  top bar's Export button goes; Export moves into the Collection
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
4. **Chapters**: one tile per type, under the `chapters` groups
   ([Type registry](../../docs/site.md#type-registry)): its `plural`,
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

The colors are built ([Palette](../../docs/styling.md#palette)). Chapter
tiles, type bars, eyebrows, and stat-block headings read the type accents, and
the source badges and cross-source tags the official and homebrew colors.
Uppercase labels (eyebrows, group headings) are Alegreya Sans at the small
step, letter-spaced, as the sidebar's group headings are.

## Cases

- `creature/adult-black-dragon`'s page: the breadcrumb is Library ›
  Creatures › Adult Black Dragon, each a link but the last.
- `condition/fading`, a homebrew condition: the Conditions quick-reference
  group lists only the SRD's primitives.
- `module/library-anomalies`, with no `source`: the source page of
  "Uncollected homebrew" by bardic-inspiration lists it.
- The old link `/dnd-5e-2024/?f.type=dnd-5e-2024/spell&f.stats.level=3` opens
  the spell list on level 3.

## Done when

- `/<ruleset>/` builds the landing page with the sections above, and
  `/<ruleset>/<type>/` and `/<ruleset>/sources/<source>/` build for every type
  with entries and every source.
- A test checks the `quickReference` registry key: every type and ref it
  names exists.
- Tests check the old-link rules: `f.type` and `q` queries on `/<ruleset>/`
  resolve to the type's list with the rest of the query, and `/` keeps its
  `f.ruleset` rule.
- Every page has one breadcrumb whose items but the last are links.

## Out of scope

- A ruleset switcher in the sidebar: the Rulesets track (#403).
- A dark theme: the site keeps one palette.
- Art on chapter tiles and source covers: the Images track (#316).
