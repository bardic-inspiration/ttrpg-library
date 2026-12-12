# Site

## Purpose

The static gallery on GitHub Pages: the type registry that configures it, the
index the build writes, the gallery, the detail pages, and the templates that
render every entry. The standard UI components are in
[site/components.md](site/components.md); styling and accessibility in
[styling.md](styling.md); exports in [export.md](export.md).

## Behavior

### Type registry

`config/types.json` holds display and generation defaults per ruleset and type.
Validation reads it only to confirm a ruleset and type are registered, and it
never decides whether a field displays; the schema does
([content-model.md](content-model.md#situational-fields)).

Per ruleset: a `label`, its display name in its landing page's title and in
the redirects from its old pages; an optional `edition`, the ruleset's
edition (`dnd-5e-2024`'s is "2024 rules"); an optional `defaultType`, the type whose
page search opens and an old Library link with no type goes to
(`dnd-5e-2024`'s is `creature`), else the ruleset's first type; an optional
`chapters`, the contents sidebar's and the landing page's groups of types, in
order, each `{ "label": …, "types": […] }`
([Contents sidebar](#contents-sidebar)); and an optional `quickReference`,
the landing page's groups of rule chips, in order, each
`{ "label": …, "type": … }`, every primitive of a rules type by name, or
`{ "label": …, "refs": [ "glossary/dash", … ] }`, the named primitives and
groups in order ([Landing page](#landing-page)). `dnd-5e-2024`'s are
Conditions (`type: condition`), Actions in combat, and Often looked up;
`tests/site/landing.test.ts` checks that every rules type and ref a
`quickReference` names exists. Per type:

| Key | Purpose |
|---|---|
| `label`, `plural` | Display names |
| `template` | Card and print component; a missing template falls back to the generic layout |
| `guideline` | The type's guideline file ([generation.md](generation.md#guidelines)) |
| `facets` | The `stats.*` and `derived.*` paths lifted into `library.json` and offered as filters and sorts; a facet with `"cardOnly": true` is lifted for display alone (a column, a key line), offered as neither |
| `defaultSort` | `<path>:<asc|desc>`: the sort the type's page opens on, and the style guide's gallery returns to when the reader changes to the type ([Gallery](#gallery) "Changing type") |
| `groupBy` | Optional facet path: groups the table's rows by this facet when sorted by it |
| `filters` | The filters the type's toolbar shows, in order ([Gallery](#gallery) "Filters"): each a `path` naming one of its `facets`, an optional `label` (else the facet's), a `control`, and for a range, optional `presets` (below). A facet left out is still lifted, sorted by, and shown in columns |
| `columns` | The table's columns after the name, in order ([Gallery](#gallery) "The table"): each `{ "path": …, "label"?: …, "priority"?: 1 \| 2, "abbr"?: … }`, a path naming one of its `facets`, or `"flags"`, the type's toggle filters as lettered badges, labeled by their letters ("C · R"). Priority 2 columns hide first as the table narrows, then priority 1; a column without one never hides. A label left out is the facet's, and optional `abbr` names a phrase book vocabulary of abbreviations (`classAbbr` for Spell's Classes column) |
| `view` | `"table"` or `"cards"`: the layout the type's list opens in ([Gallery](#gallery) "The page"). Default `"table"` |
| `summaryField` | The key stat shown in PR bodies and job summaries (CR, rarity, spell level, feat category); omitted for a rules extension type and a request-only content type (background, character, encounter, map, module, species, class, subclass), which have none |
| `gapBuckets` | How gap fill partitions the type ([generation.md](generation.md#gap-buckets)) |
| `similar` | `{ "match"?: [paths], "prefer"?: [paths], "near"?: path }`: how a detail page ranks similar entries of the type ([Detail page](#detail-page)); each path names one of the type's `facets` (`near` a `range` facet). A type without it falls back to entries from the same source, by name |
| `textDirectives` | Optional `{ "allow": [names], "lists": [part types] }`: the directives the type's `stats` text may use, and the part types whose lists show as a timeline ([content-model.md](content-model.md#directives)). Names are checked against `config/directives.json` |
| `card` | Optional card layout: `abilityStrip` (`primary` and `saves` facet paths for a 6-cell ability strip) and `footer` (facet paths shown in the card's metadata footer) |
| `formerly` | The type's earlier keys, whose URLs redirect ([Redirects](#redirects)) |

A facet's `kind` is `range` (numbers) or `enum` (strings, string arrays,
booleans); an omitted optional flag reads as `false`. A range facet's value
may be a **span**, stored as `{ "min": …, "max": … }`, for an entry whose
value runs between two bounds: it matches a range filter it overlaps, sorts
by its minimum, widens the filter's bounds to its own, and reads as its
bounds, "75–675", or one number when they're equal. Any type may use one; an
encounter's `derived.xp` ([Encounter difficulty](rulesets.md#encounter-difficulty)) and a
module's `stats.levels` ([Modules](rulesets.md#modules)) are spans. A path through an
array of objects reads the rest of the path in each item: a character's
`stats.classes.class` is every class it has, nested arrays flatten, each
value is kept once in first-seen order, and the facet is left out when no
item has a value. Ordered enums (rarity,
size) declare `"order": [...]`, so sorting is semantic. A facet's
`vocabulary` names a phrase book vocabulary ([Wording](#wording)), and each
value reads by its display name there, the same name its page shows:
`"vocabulary": "skill"` reads `sleight-of-hand` as "Sleight of Hand", and a
`rarity` facet also shows as a badge on cards. Otherwise `format` is an
optional display formatter:

- `cr` reads fractions ("1/8");
- `spell-level` reads 0 as "Cantrip" and any other level as its number;
- `title` reads a slug with no vocabulary, such as an equipment group's id,
  in title case ("Hand Tools").

Without either, a value reads as stored, which keeps free text as written. A
format reads the value alone, never the field's label: where a value needs
naming, the display adds the label once ("Level: 3", "CR: 1/8").

A filter's `control` is one of:

| Control | For | Shows |
|---|---|---|
| `chips` | A short enum or a short ordered scale | In its popover, a wrapping row of chips (`aria-pressed`), each with its count |
| `checkboxes` | An enum whose values need their full names | In its popover, a vertical list of checkboxes, each with its count at its right, with a Find field above more than eight; a `groups` facet's groups sit indented under their parents, always open |
| `range` | A long numeric scale | In its popover, Min and Max inputs, then its `presets` as chips |
| `toggle` | A boolean | A pressed button in the toolbar itself, named for the filter, that filters to `true` |
| `combobox` | A long enum | In its popover, checkboxes as for `checkboxes`, always with the Find field |
| `segmented` | A short exclusive enum | An inline segmented control in the toolbar with "Any" and each value |

A range filter's optional `presets` is a list of `[min, max]` pairs, `null`
for an open end; each is a chip in its popover that sets the range, pressed
while the filter holds it, and reads "5–10", or "17+" open at the top.
`dnd-5e-2024`'s creature CR has 0–1, 2–4, 5–10, 11–16, and 17+.
`tests/scripts/build-index.test.ts` checks every column's path and every preset pair.

A range facet under `chips`, such as a spell's level, filters by its numbers
as values (`f.stats.level=3`) rather than by a range.

Two flags change what a facet's values are:

- **`ref`:** the values are refs ([References](content-model.md#references)).
  The index lifts each as its key (`condition/poisoned`), and the gallery
  reads it by its target's name and sorts by that name, in values and in
  sorted records. A creature's `stats.immunities.conditions`, a spell's
  `stats.classes`, a background's `stats.feat`, a subclass's
  `stats.class`, a character's `stats.classes.class`, `stats.species`, and
  `stats.background`, and equipment's `stats.weapon.properties` and
  `stats.weapon.mastery` are ref facets.
- **`groups`:** the values are the type's leaf groups
  ([Rules groups](rulesets.md#rules-groups)), offered nested as the groups
  file nests them. Choosing a group matches every leaf group in it, and a
  union group its parts' leaves, so `f.stats.group=martial-weapons` matches a
  `martial-melee-weapons` entry. Equipment's `stats.group` is one, so its
  category is the filter's top level rather than a facet of its own.

### Index build

1. `scripts/build-index/` reads every file under `content/`, runs the validator
   (the build fails if validation fails), computes each entry's derived values
   with its ruleset module, resolves refs, and computes back-references. It
   never computes a rules value itself.
2. It writes `site/public/library.json`, the index, copies each entry's raw
   JSON to `site/public/data/<ruleset>/<type>/<id>.json` for export (another
   library's own folder for another library; [Library root](#library-root)),
   writes each entry's export bundle `<id>.export.json` beside it (`{ "entry": …, "derived": …, "names": … }`, as an exporter receives it,
   [export.md](export.md#exporter-interface); `names` holds the name of each
   entry and rule the entry links to, by `<type>/<id>`).
3. Astro builds static pages, reading the full entries and derived values at
   build time. Its endpoint `site/src/pages/data/[ruleset]/rules.json.ts`
   writes each ruleset's rules index to `data/<ruleset>/rules.json`: for every
   primitive, group, and titled top-level prose section on a rules page, its
   anchor `id`, `page`, `pageTitle`, `title`, and its rules text as HTML
   markup (`html`) without its link lists (`site/src/lib/search/rules-index.ts`).

Each `library.json` record holds the entry's `id`, `ruleset`, `source` (or
`null`), `author`, `type`, `name`, `summary`, `url` (the detail page under the site base), `image` (the stored
path, or `null`), `diagram`, `facets`, `createdAt`, `refs`, and `refBy`. `diagram`
is a map's diagram as its card's thumbnail, or `null` for any other type
(`thumbnailDiagram` in `lib/diagram/markup.ts`): the build reads it from its derived
path, checks it ([Map diagrams](content-model.md#map-diagrams)), and leaves out
its `<title>`, ids, comments, and declaration, so the card can place it
inline, where the site's CSS colors it. `facets` holds
the registry's facet paths in registry order, read from `stats` and the
derived values, the ones a derivation that reads other entries adds
(`deriveLinked`, [The ruleset module](rulesets.md#the-ruleset-module))
included: the build makes each ruleset's linked library once, as the site
does. The export bundle's `derived` is the entry's own. A facet whose optional value is omitted is left out, except
an optional flag, which reads as `false`.

A component ([content-model.md](content-model.md#components)) has no record,
raw file, or export bundle.

A primitive of a rules type that takes extensions and is in the registry, such
as an SRD condition or piece of equipment, has a record too, so it gets a
gallery card beside its type's custom entries (`cardedPrimitives` in
`lib/rules.ts`). Its record reads as the ruleset's own: `source` `null`,
`author` `"publisher"`, `summary` empty, `url` its section on its rules page,
`image` `null`, and `createdAt` `null`, since a primitive has no `meta`. Its
facets read its `stats` and its derived values as an extension's do, and its
`refs` and `refBy` are its links. Its raw copy is its rules file, and its
export bundle's `entry` is the primitive with its ruleset: `ruleset`, `type`,
`id`, `name`, and `stats`.

Records are sorted by ruleset, type, then `id`, and the file is written without
timestamps, so two builds of the same content are byte-identical. The index
stays lean: full entries and derived values are fetched only for export, from
the export bundles. `library.json` and `data/` are built in CI and git-ignored,
so PRs contain only entry files.

### Library root

The site and `build:index` read one library: a folder holding `content/`,
`rulesets/`, and `config/types.json`. It's the repo itself unless
`LIBRARY_ROOT` names another folder, relative to the repo root.
`lib/library-root.ts` resolves it, and `site/astro.config.mjs` maps the
`@library` import alias to it, which every glob of entries, ruleset modules,
rules files, and phrase books, and every registry import, goes through. Site
code that's specific to `dnd-5e-2024` imports that ruleset directly.

Each library has its own folders, so another build never overwrites the
library's:

| Library | Index and data | Built site |
|---|---|---|
| The repo | `site/public/` | `site/dist/` |
| Any other, by its folder's name | `site/public-<name>/` | `site/dist-<name>/` |

The fixture rulesets ([Fixture rulesets](rulesets.md#fixture-rulesets)) are
the other library. `npm run build:originals` builds their site into
`site/dist-originals/`, and `npm run dev:originals` indexes them and serves
it. Both set `LIBRARY_ROOT` through `scripts/with-library/`, so they work in
any shell. That site has the same pages as the library's, without the style guide,
which renders the repo's example fixtures
([styling.md](styling.md#refinement-workflow)). It's never deployed: the
`originals` CI job uploads it as an artifact for 7 days
([CI checks](workflow.md#ci-checks)).

### Fresh data

`library.json`, `data/<ruleset>/rules.json`, the raw files, the export bundles,
and print/preview fragments live at fixed URLs, and GitHub Pages lets browsers
cache them for several minutes. Every data fetch goes through `fetchFresh`
(`site/src/lib/data/fetch-fresh.ts`), which requests with `cache: "no-cache"`: the
browser revalidates its copy before using it, so a deploy shows on the next
load, and an unchanged file costs only a `304`. A test fails if site code calls
`fetch` directly.

### Pages and navigation

| Route | Content |
|---|---|
| `/` | Redirects to the home ruleset's landing page ([Redirects](#redirects)) |
| `/<ruleset>/` | The ruleset's landing page ([Landing page](#landing-page)) |
| `/<ruleset>/<type>/` | The type's page: the ruleset's gallery fixed to the type ([Gallery](#gallery)) |
| `/<ruleset>/<type>/<id>/` | Detail page |
| `/rulesets/` | Redirects to the Rules section of the home ruleset's landing page ([Redirects](#redirects)) |
| `/<ruleset>/rules/<page>/` | A rules page ([Rules pages](#rules-pages)) |
| `/<ruleset>/sources/<source>/` | A source's page ([Source pages](#source-pages)) |
| `/print/` | Print view for one or many entries ([export.md](export.md#print)) |
| `/about/` | Redirects to the README's Attribution section on GitHub ([Redirects](#redirects)) |
| `/styleguide/` | The style guide, not linked in navigation ([styling.md](styling.md#refinement-workflow)); only the repo's library has it ([Library root](#library-root)) |

Every page but the print and capture fragments sits in the frame
([The frame](#the-frame)): the contents sidebar, which names every chapter,
rules page, and source, beside a main column with a sticky top bar and the
page. Every page below a ruleset's landing page opens with a breadcrumb
([Breadcrumbs](#breadcrumbs)). The logo, at the head of the sidebar, opens the ruleset's landing page;
off a ruleset's pages, the sidebar shows the home ruleset, the registry's first
(`homeRuleset` in `site/src/lib/gallery/library-url.ts`): `dnd-5e-2024`, the
library's only one. There is no site footer: the sidebar's foot holds its two
small links, **Attribution**, to the Attribution section of the repository's
`README.md` on GitHub, which holds the SRD 5.2 statement and the licenses
([SRD attribution](licensing.md#srd-attribution)), and **GitHub**, to the
repository. The site is
served under the base `/ttrpg-library/`
([architecture.md](architecture.md#technology)); a preview build's pages
also carry a next notice above the frame ([Deploy](workflow.md#deploy)).

### The frame

`layouts/Base.astro` wraps every page in the frame (`.shell` in
`styles/layout.css`). From `56rem` it has two columns: the contents sidebar on
the left, sticky at the viewport's height and scrolling on its own while the
page scrolls, and the main column, on the desk color, which holds the top bar
and the page. The page scrolls as a page, the Library included
([Gallery](#gallery) "Layout").

- **Below `56rem`** the sidebar is a drawer (`site/src/lib/shell/drawer.ts`). The top
  bar's menu button, a Ghost icon button named "Contents" (`aria-controls` the
  sidebar, `aria-expanded`), opens it over the page with a scrim, moves focus
  to its first link, and makes the main column inert. Escape and the scrim
  close it and return focus to the button; following a link closes it. A drawer
  left open as the window widens past the breakpoint closes. Closed, it's
  hidden (`--drawer-closed-visibility`) once it has slid out (the closing
  transition runs only with `data-closing`, so initial setup on page load never
  flashes open), so its links aren't in the tab order, and opening shows it at
  once so focus can move in.
- **Without JavaScript** the menu button stays hidden, and below `56rem` the
  sidebar follows the page instead.
- **The top bar** (`.site-header`) is sticky at the top of the main column,
  at least one row of controls high (`--top-bar-block-size`): the sheet at 94%
  over the page (`--header-bg`), blurred behind (`--header-blur`), with a thin
  rule under it, and padded to the safe areas. From `56rem` it's
  one row: search, then the Collection button, right-justified
  ([Page header](#page-header)). Below it, the menu button and the Collection
  button share the first row, and search, when the page has it, takes a row of
  its own. `html` sets `scroll-padding-block-start` (`--header-scroll-padding`)
  so anchor links and `scrollIntoView` land below the top bar at both widths.
- **Sheets**, the paper lists, detail pages, and rules pages sit on, read
  `--sheet-bg`, `--sheet-border` (a thin rule), `--sheet-radius` (`4px`), and
  `--sheet-shadow`.
- **The toast** region closes the page, after the frame: the one polite
  status region `showToast` fills
  ([Components](site/components.md#component-reference) "Toast"), above every
  other layer (`--toast-z`).
- **In print** the sidebar and top bar are hidden on every page.

The breakpoint and the frame's knobs (`--shell-columns`, the drawer's position
and transform, the menu button's display, the top bar's grid) are tokens in
`tokens/components.css` ([styling.md](styling.md#tokens)).

#### Contents sidebar

`site/src/components/shell/Sidebar.astro`, static, a `nav` labelled
"Contents" on the binding colors. Its data is read once per build
(`site/src/lib/shell/sidebar-load.ts`, rules in `site/src/lib/shell/sidebar.ts`) from the
records `library.json` lists: every entry of a registered type and every
carded primitive. It holds, in order:

1. **The logo** (`site/src/assets/logo.webp`), `--logo-contents-height` high,
   linking to the ruleset's landing page.
2. **Library home**, linking to the ruleset's landing page.
3. **The chapters**: the ruleset's types with entries, under the registry's
   `chapters` groups, each heading in letter-spaced capitals, each type by its
   `plural` with a swatch of its accent and its count of entries (every
   source), linking to `/<ruleset>/<type>/`. A type with entries that no group
   names goes under a last "Variant Rules" group in registry order, so a new type
   always shows (`dnd-5e-2024`'s conditions do). A group with no type that has
   entries is left out.
4. **Rules**: the ruleset's rules pages, in `rules/pages.json` order, each
   with its count of sections (the top-level items of its table of contents)
   ([Rules pages](#rules-pages)).
5. **Sources**: each source with entries, official first, then by count, then
   by name, each by name with its count and, under it, "Official" or
   "Homebrew" and its author: the ruleset's publisher for official content. An
   entry with no `source` counts under "Uncollected homebrew" by its author.
   An official one, as a primitive is, counts under the official source most
   of the ruleset's official entries name (ties to the first by name), so the
   SRD's conditions and equipment count under SRD 5.2, or under the ruleset's
   `label` by its publisher when none names one. Each links to its page
   ([Source pages](#source-pages)).
6. **Attribution and GitHub**, at its foot.

The link to the current page carries `aria-current="page"` and a gilt bar at
the sidebar's left edge: Library home on the landing page, a type on any of its
detail pages and on `/<ruleset>/<type>/`, a rules page or a source on its own
page. Counts read
"<n> entries" or "<n> sections" to assistive technology.

### Landing page

`/<ruleset>/` (`site/src/components/landing/Landing.astro`), static, on the
desk. Its data is read once per build (`site/src/lib/landing/load.ts`, rules
in `site/src/lib/landing/landing.ts`) from the sidebar's data and the same records.
Each section after the hero opens with a section head
([Components](site/components.md#component-reference) "SectionHeading"). Top to
bottom:

1. **The logo** as the `h1`, `--logo-landing-height` high.
2. **Search**, a wide [search field](#search) (`--landing-search-height` high
   and up to `--landing-search-width` wide, with a search icon and the sheet
   shadow; `components/landing/LandingSearch.tsx`) that, empty and out of focus,
   reads "Look up anything:" followed by an official entry's name, one at a time
   in random order, fading in and out. Without JavaScript, it stays a search form
   (`role="search"`, labelled "Search") that opens the `defaultType` page with
   the query, `/<ruleset>/<defaultType>/?q=…`. The top bar leaves its own search
   out here ([Page header](#page-header)).
3. **Quick reference**, headed with the description "Hover or tap a rule to read
   it without leaving the page.": the registry's `quickReference` groups
   ([Type registry](#type-registry)), side by side as columns, as many as fit
   at `--quick-reference-min-width`, each under its label as a muted eyebrow,
   its rules as rule chips
   ([Components](site/components.md#component-reference) "Chip") that open rule
   previews in place ([Rule and entry previews](#rule-and-entry-previews)) and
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
   ([Components](site/components.md#component-reference) "Entry row"), each with
   its count of sections as its key line ("142 sections") in the rules accent.
6. **Sources**, anchored at `#sources`, its head reading "Official rules and
   homebrew, published as packages by their authors.": the sidebar's sources,
   in its order, as cards in a grid at `--source-card-min-width`. A card (the `source` layout of the
   shared Card) is a sheet in two columns. The **spine**, `--spine-width` wide, the binding for
   an official source and the homebrew spine for a homebrew one, holds the
   status word, "Official" or "Homebrew", set from bottom to top in gilt small
   caps, hidden from assistive technology. The **body** is the shared `SourceSummary`, which holds its status tag
   ([Components](site/components.md#component-reference) "Tag"), its name
   in the display face, "by <author> · <n> entries" in the muted ink, a bar of
   its entries by type in their accents (hidden from assistive technology), and
   the same counts in words, "329 creatures · 339 spells", in chapter order. A
   card links to the source's page ([Source pages](#source-pages)); hovered,
   its border darkens to the strong rule.
7. **Recently added**: the twelve entries of the ruleset created most
   recently (`meta.createdAt`), newest first, then by name; primitives, which
   have no creation date, are left out. Each is an entry row with its key line
   ([Key lines](#key-lines)) and, under its name, the source it counts under,
   then its author when it's homebrew ("Uncollected homebrew ·
   bardic-inspiration"), the rows flowing in columns.

The page's head runs the script that sends an old Library link on
([Redirects](#redirects)); it isn't a redirect page, so it's indexed.

### Source pages

`/<ruleset>/sources/<source>/` (`site/src/components/landing/SourcePage.astro`,
data in `site/src/lib/landing/source-page.ts` and `loadSourcePages` in
`site/src/lib/landing/load.ts`), static, one per source in the contents
sidebar ([Contents sidebar](#contents-sidebar)). `<source>` is the source's
name as a slug (lower case, accents dropped, each run of other characters a
hyphen: `srd-5-2`); the Uncollected group's is `uncollected-<author>`. A slug a
source earlier in the sidebar's order took gains `-2`, `-3`, and so on, so
every source has its own page. Top to bottom, after the breadcrumb:

1. **The status tag**, "Official" in green or "Homebrew" in brown
   ([Components](site/components.md#component-reference) "Tag").
2. **The source's name** as the `h1`, in the display face at the page title
   size.
3. **"by <author> · <n> entries in <k> chapters"** in the muted ink, a chapter
   being a type it has entries of.
4. **The type bar**, up to `--source-type-bar-width` wide, and its counts in
   words, as the landing page's source card draws them
   (`components/shared/TypeBar.astro`). Items 1 to 4 are the shared
   `SourceSummary`, the body of the landing page's source card.
   **The gallery** closes the hero: a cycling `CardGallery`
   ([Components](site/components.md#component-reference) "CardGallery") of
   Library cards drawn from a pool of up to 24 of the source's entries, chosen
   at random each build (`sourcePool` in `lib/landing/load.ts`).
5. **A section per type** the source has entries of, in chapter order, on the
   desk rather than a sheet. A section head
   ([Components](site/components.md#component-reference) "SectionHeading") holds
   its `plural` in the type's accent, its count as the description, and
   **Browse in the Library →**, which opens the type's page with Sources set
   to this source: an official source is the Official box
   (`f.author=publisher`), a homebrew source its Source value
   (`f.source=<name>`), and the Uncollected group its author's Author value
   (`f.author=<author>`). The Library has no filter for entries with no
   `source`, so the Uncollected group's link also shows that author's
   collected entries ([Gallery](#gallery) "Filters"). Under it, its first
   twelve entries and carded primitives by name, as entry rows with their key
   lines ([Key lines](#key-lines)) and no second line, each linking to its
   page or section. Opening an entry from a source page hands all of that
   source's entries of the type, by name, to the detail page as its set
   ([Detail page](#detail-page)). A type with more than twelve ends with **See all <n>**, a
   link to the same place as Browse.

### Breadcrumbs

Every page below a ruleset's landing page opens with a breadcrumb
(`site/src/components/shell/Breadcrumb.astro`, the trail from
`site/src/lib/shell/breadcrumb.ts`): a `nav` labelled "Breadcrumb" holding an
ordered list, every item but the current page a link, the current page marked
`aria-current="page"`, with a drawn `/` in the strong rule's color between
items that assistive technology skips. It reads in Alegreya Sans at
`--breadcrumb-size` in the muted ink, its links too.

| Page | Breadcrumb |
|---|---|
| A type's page | Library / <Plural> |
| A detail page | Library / <Plural> / <name>, or Library / <source> / <Plural> / <name> from a source |
| A rules page | Library / Rules / <page> |
| A source page | Library / Sources / <source> |

Library links to the landing page, a type's `plural` to its page (or, on a
detail page, to the active list set's URL), Rules to the
landing page's `#rules`, and Sources to its `#sources`; a detail page opened
from a source inserts the source's name, linked to its page, before the type
([Detail page](#detail-page)). `layouts/Base.astro`
draws the trail from the page's path and the name the page gives it (its
`crumb`), and fails the build of a page below a landing page that gives none,
so a new route can't leave one out. The landing page, pages outside a ruleset
(`/print/`, the style guide), and redirect pages have none. The breadcrumb is
hidden in print.

### Rules pages

Each page in a ruleset's `rules/pages.json` builds at
`/<ruleset>/rules/<page>/` ([Rules pages](rulesets.md#rules-pages)), from
`site/src/components/rules/`:

- **Its blocks, in order.** Prose renders as sections with headings a level
  below the page's; a primitives block and a group tree render each
  primitive and group as a section of its own.
- **An anchored section per primitive and group**, with the id
  `<type>-<id>`, so a link lands on it and two types on one page can't
  collide. A primitive's section shows its name and its rules: with its
  type's body part when its registry template has one (a condition's
  effects; equipment's description and lines, as on its card, in a card
  frame, a leaf group's pieces in a grid of them), otherwise its rules text as
  paragraphs when that is all it has (a weapon property), its `tag` in
  brackets after its name when it has one (a glossary term, "Attack
  [Action]"), or its `stats` as
  labeled lines (the group it sits in isn't repeated). A group's shows its name, its `note`,
  and its `text`. Each lists its forward refs and back-refs under
  the ruleset's labels, like a detail page's Links, with its links to
  homebrew (an extension or a custom entry) after them under a "Homebrew"
  label, as an SRD page's [Homebrew links](#detail-page). A union group
  lists its members as links.
- **Cross-listed primitives**, from a primitives block's `crossList`: each
  sits among the block's primitives by name as a heading with its type in
  brackets, "Blinded [Condition]", linked to its section on its own page,
  with no anchor here.
- **Its extensions**, at the bottom: the extensions whose primitives would
  sit on this page, by type or by group, in a list with a search box that
  narrows it as you type, each linked to its card.
- **No export of its own**: a rules page is for reference on the web, and the
  Collection's export acts on the Collection alone ([Controls](export.md#controls)).

The contents sidebar and the landing page list a ruleset's rules pages in
`pages.json` order ([Contents sidebar](#contents-sidebar),
[Landing page](#landing-page)).

A link to a primitive or group, from any entry or rules page, renders as its
name linked to its anchor; refs carry the anchors' paths alongside the names
(`refPaths` in `site/src/lib/data/library.ts`).

Each rules page is laid out as a reference chapter (`RulesPage.astro`, client
logic in `site/src/lib/rules/page.ts`):

- **Two columns** from `56rem`: a sticky contents list (`15rem`) on the left,
  and the page's sheet ([The frame](#the-frame) "Sheets") on the right. Below
  `56rem`, the contents list sits above the sheet in a bordered box up to
  `16rem` high that scrolls on its own.
- **The hero** opens the sheet, as a detail page's does
  ([Detail page](#detail-page)): "Rules" as an eyebrow in the rules accent, the
  page's title as the `h1`, "<n> sections" as its summary, and the accent bar
  on its strong bottom rule. The contents list in the left column replaces the
  sheet's own "Contents" block.
- **Look:** each section's heading reads in small caps at `1.4rem` in the rules
  accent, with thin rules between sections. The contents list reads in Alegreya
  Sans at `0.93rem` with a `2px` strong rule on its start edge; a hovered item
  takes the rules accent, and the current item (`aria-current="location"`)
  reads bold in ink with the rules-accent start border.
- **Find:** a page with more than twelve top-level sections (`RULES_FIND_THRESHOLD`)
  shows a "Find in <page>…" field over its contents; typing hides the sections
  and contents items whose titles don't contain the text, ignoring case and
  accents.
- **Collapsed links:** each section's forward refs, back-refs, and homebrew
  links collapse into one closed disclosure (`RefLinks.astro`), "Links · <n>",
  whose homebrew group labels read "Homebrew: <label>".
- **Copy link:** each section's heading (a SectionHeading) carries a CopyLinkButton, a Ghost icon button, at its end
  that shows while the section is hovered or the button is focused, copies the
  section's URL, and confirms in the toast ("Link to Grappled copied").
- **Arriving at a section**, by anchor on load, hash change, or clicking a
  contents item, scrolls it under the top bar, marks it briefly with a gilt
  flash (instant / none under reduced motion), and marks its contents item
  current.

Each titled prose section, each primitive, and the Extensions list renders as a
plain section under its own heading, a level below the page's or its group's
(`RuleSection`, `kind` `text`), with its body under it; a prose section's own subsections show
inside it, a level down. A group's heading, note, text, and links sit over its
members' sections and the groups nested in it. A cross-listed primitive is a
heading among the sections, not an anchored section. Titled top-level prose
Sections are anchored as described above. The contents list each titled prose section, each primitive (not a cross-listed
one), each group with its subgroups nested under it, and Extensions
(`pageContents` in `site/src/lib/rules/data.ts`).

A block with `"view": "table"` (adventuring gear, mounts and vehicles, and the
weapon and tool groups) shows its members as one table (`RulesTable.astro`, a static DataTable; columns from
`site/src/lib/rules/table.ts`) in place of a section each: a name column, then
each statistic any member has (capacity, speed, crew, weight, cost) and its
description or rule. Each row is anchored at its key, so a link to a member
lands on its row (and Find hides rows by name), and a group's tables sit under its heading and its nested
groups' headings; a group's heading is its `heading` when it has one. A dice
notation in a cell ("1d8", "2d6") draws as die icons, one per die. With
`"view": "combined"` (armor), one table holds every leaf group under a group,
a delineator row on its own background naming each, anchored at the group's key.
A union group has no section on the page or in its contents. Pipe tables
follow the site's one table style, scrolling in their own box when wider than
the column.

A prose section's `display` sets how it reads: `collapsible` closes it under
its title (the Glossary's conventions and abbreviations), and `timeline` and
`steps` set its nested sections on a compact `Timeline` of dots or of numbered
steps (Magic Items; Crafting Nonmagical Items). A rules page's markdown bullet
lists are throughline lists ([Components](site/components.md#component-reference)).
Headings nested under a section's title read smaller than it. A primitives
block's `title` and `text` head its list inside the list's sheet.

A list page with `"collapsible": true` (Weapons, Tools, Adventuring Gear) opens with a Contents box of its
titled sections, and each closes under its title, open at first.

A rules page with `"layout": "list"` (Weapons, Tools, Adventuring Gear, Conditions,
Glossary) renders its primitives block, or a group block with `"view": "list"`
(the weapons), as a single-column selectable list
(`RulesList.tsx`, `rules-list.css`) paired with the shared `PreviewShell`
([Components](site/components.md#component-reference)). The page's prose blocks
stand above the list. The list is configured, not coded per type
(`rulesListConfig`, `rulesListItems` in `site/src/lib/rules/list.ts`, with the
Conditions builder in `site/src/rulesets/dnd-5e-2024/lib/condition.ts`):

- **The hero** sits above the list sheet, with no left-column contents list.
  A block's `title` and `text` head the list sheet above its search field.
- **The list sheet** holds a search field ("Find a condition…", matching names
  and summaries ignoring case and accents) and a row per primitive: its name
  (a term's tag in brackets), a one-line summary (a weapon's: its damage with a die icon for
  each die, its category, Melee or Ranged, and the SRD's hand property), and `Includes` chips for other entries its text grants. A cross-listed primitive is a link row to its
  own page, with no preview.
- **The preview** (`PreviewShell`) sits beside the list from `69rem` with the
  first row selected on load, or opens as a bottom modal `Dialog` below it. It
  shows the name, `Includes` chips (selecting and scrolling to the included
  row), **Copy link** (`#<type>-<id>`), and the rule's text. The type's
  related group is optional and labeled by the config: Conditions has
  **Caused by**, non-rule back-references (excluding immunity lists and
  rule-to-rule links) grouped by display category with proportional count bars
  and official-first entry links, plus a link to the creatures immune to it;
  the Weapons page's Mastery Properties list has **Used by**, the weapons with it as one plain list of
  entry links, with no categories; a weapon has **Magic <Weapons>:**, up to five
  SRD magic items that name it, or a group it belongs to, as their base item
  (its own first, then the rarest), each link in its rarity's color; a type
  with none shows no group.
- **The A–Z rail** (a block's `"rail": "alpha"`, the Glossary) is a timeline
  along the list's left: a throughline with a medal for each letter that has a
  term, aligned with that letter's first row. The list has no scroll box of its
  own; the page scrolls. Dragging along the rail glides the page like a scroll
  bar, keeps gliding when the pointer leaves the rail, and cancels, leaving the
  page where it is, when the pointer leaves the window. Clicking a medal jumps
  to its letter; the rail is also reachable by keyboard.
- **Hash and keyboard:** selecting a row updates `#<type>-<id>` via
  `replaceState`; arriving with or changing to it selects and scrolls to that
  row (clearing any non-matching search) and opens the preview. Rows support
  `↑`/`↓`/`Home`/`End`, `Enter`/`Space`, and `Escape`.
- **Without JavaScript**, `RulesList` renders nothing until mounted and
  `<noscript>` renders the standard anchored reference sections; any Extensions
  section renders below on its own sheet.

### Accordion pages

Page types (classes, species, and any page type whose components render after
its template) are long pages laid out as accordion sections
(`site/src/components/templates/parts/`, and `site/src/rulesets/<ruleset>/templates/parts/` for a ruleset's own). They and rules pages open with a
structured summary of their sections:

- **A section** (`Accordion`) is the shared disclosure
  ([Components](site/components.md#component-reference)), a `<details>` that
  starts collapsed, its heading inside the `<summary>`, which toggles it. Its id is its anchor:
  `<type>-<id>` for a primitive, group, or component, and `section-<slug>` for
  any other titled section (`sectionId` in `site/src/lib/entries/accordion.ts`), such
  as "Core Barbarian Traits" at `#section-core-barbarian-traits`.
- **The structured summary** (`Contents`, layout `box`) is a compact `nav` labeled
  "Contents" after the page's opening, with its count of sections. Its
  columns follow its own width, not the viewport's. `tocBlocks`
  (`site/src/lib/entries/accordion.ts`) sorts the page's items by shape:
  - **Plain sections** in a row are one bulleted list of links, a long label
    wrapping under its own text.
  - **A group whose lines hold links of their own** is a numbered list under
    the group's heading: a class's features by level, one numbered line per
    level (`featuresByLevel` in `site/src/rulesets/dnd-5e-2024/lib/class.ts`) holding a link to
    each feature by name. The level's number is a mark, linked nowhere, and
    reads to a screen reader as "Level 1:".
  - **A group of plain links** is a run of chips under its heading: a class's
    option list, or a module's contained arrangements.

  A group's heading links to its section when it has an id. An item with no
  id (`TocItem` in `site/src/lib/entries/accordion.ts`) is a label that links
  nowhere, and one with an `href` links to another page, as a module's
  contained arrangements do ([Parts](#parts)).
- **A link to a section**, or to anything inside one, opens it and every
  section around it, then scrolls to it: on load, on a new hash, and on a
  click on a link to the hash already showing. This includes every link to a
  component, from any page. Without JavaScript, a
  section still opens from its heading.
- **Printing the page** from the browser opens every section first and closes
  the ones that were closed afterwards.
- **What stays open.** A class's Features table, a
  species' lines and opening sentence, and a heading that holds sections (a
  class's Class Features, an option list) with its intro.
- **Page types.** A class page's sections are its Core Traits, "Becoming a
  <Class> as a Level 1 or Multiclass Character", each feature, each option,
  its spell list, and its subclasses; Class Features and each option list are
  open headings over theirs, and group their features by level or list their
  options in the summary. A species page's sections are its traits, open
  cards on a compact `FeatureTimeline` whose medals are small dots. Components
  that render after a template are one section each. Subclass pages use open
  level-medal timeline feature cards on screen ([Detail page](#detail-page)).
- **Class page width.** On screen a class page is as wide as its Features
  table needs, so the table's links don't wrap: never narrower than the
  detail page's column, and past the column's measure up to the main column
  (the main column is a size container, `.site-main__inner` in
  `layout.css`). Only the table sizes it; its other parts fill that width. On
  a narrower screen the table scrolls sideways in its own box, as every
  table does ([Templates](#templates)).
- **Print and PNG capture** use the same components with `mode` `print` or
  `capture`: each section renders as a plain section with its heading, and
  there is no summary.

### Redirects

Old URLs keep working (P9). A redirect page has a `noindex` tag, a canonical
link to the new page, a meta refresh for readers without JavaScript, and a
script that sends the reader on with their own query added after the target's,
so a parameter they brought wins, and the fragment kept
(`redirectScript` in `site/src/lib/data/redirects.ts`).

**The home URL.** `/` is a redirect page to the home ruleset's landing page
([Pages and navigation](#pages-and-navigation)). Its script (`homeScript` in
`site/src/lib/gallery/library-url.ts`) reads an old Library link's
`f.ruleset`: when its first value is a registered ruleset, the reader goes to
that ruleset's landing page instead. The query and fragment come along, and
the landing page sends the link on to a type's page ("Old Library links"
below), so `/?f.ruleset=dnd-5e-2024&f.type=dnd-5e-2024/spell` opens
`/dnd-5e-2024/spell/?f.ruleset=dnd-5e-2024`, showing every spell, homebrew
included, as it did.

**Old Library links.** The ruleset's Library was one gallery at
`/<ruleset>/`, which is now the landing page. The landing page's head script
(`landingScript` in `site/src/lib/gallery/library-url.ts`) sends a link whose
query names `q`, `sort`, or any filter (`f.…`) to a type's page, with the rest
of the query and the fragment:

- **With `f.type`**, to the first type it names that the ruleset has: bare,
  with the ruleset, in any case, encoded, or by a former key. So
  `/dnd-5e-2024/?f.type=dnd-5e-2024/spell&f.stats.level=3` opens
  `/dnd-5e-2024/spell/?f.stats.level=3`, the spells on level 3.
- **Without one it knows**, such as `?q=frost`, to the ruleset's
  `defaultType` page.

A landing URL with none of those parameters, bare or with a fragment, stays.

**The old Rulesets page.** `/rulesets/` is a redirect page to the Rules
section of the home ruleset's landing page, `/<ruleset>/#rules`. Its script
goes there without the reader's query or fragment.

**The old About page.** `/about/` is a redirect page to the README's
Attribution section on GitHub (`ATTRIBUTION_URL` in `lib/site.ts`), which
holds what the page did: what the library is, the SRD statement, and the
licenses. Its script goes there without the reader's query or fragment, which
mean nothing on GitHub.

**Renamed types.** The registry lists a type's earlier keys under `formerly`,
such as `item`'s `["magic-item"]`, and from them:

- **The old pages** are built as redirect pages:
  `/<ruleset>/<old>/<id>/` sends the reader to the same page under the
  current key, and `/<ruleset>/<old>/` to the current type's page.
- **Print and gallery queries** read an old key as the current one: an
  `ids` key such as `magic-item/wand-of-wonder`, and an old value of the
  `type` filter, bare or with its ruleset (`f.type=magic-item`,
  `f.type=dnd-5e-2024/magic-item`).

Entries, refs, and `library.json` use only current keys; the validator
rejects an old type like any unknown one. `site/src/lib/data/redirects.ts` reads
the registry's former keys for the pages, print, and the gallery.

### Page header

The top bar's controls ([The frame](#the-frame)): search, and the Collection
button, right-justified (`site/src/components/header/HeaderActions.tsx`, one
Preact island in `layouts/Base.astro`), after the menu button below `56rem`.

- **Search** becomes the [search field](#search) once hydrated, "Search
  creatures, spells, items, rules…", with a `/` keyboard hint (hidden below
  `35rem`) while out of focus, up to `40rem` wide and `2.5rem` high, shown on
  every page except the landing page. Without JavaScript, it stays a form,
  labeled "Search", whose field opens a ruleset's `defaultType` page with the
  query, `/<ruleset>/<defaultType>/?q=<query>`: on one of a ruleset's entries'
  or rules pages, that ruleset's; on every other page, the home ruleset's
  (`pageRuleset` and `defaultType` in `site/src/lib/gallery/library-url.ts`).
- **The Collection button** opens the Collection's drawer
  ([The Collection](#the-collection)), whose foot holds export, the one
  export control on every page ([Controls](export.md#controls)). Off a type's
  page, the drawer loads `library.json` when it first needs the Collection's
  entries, so entries the library no longer has drop out of it. It needs
  JavaScript, so it renders once the island hydrates.
- The gallery and the header talk through a window event
  (`site/src/lib/data/library-view.ts`): the gallery publishes the records it
  loaded, and the header reads the Collection's entries from them.
  `layouts/Base.astro` gives the header the library's facet data
  (`headerFacetData` in `site/src/lib/gallery/facet-data.ts`, read once per
  build), which the drawer and the Recent Searches modal read key lines with.

### Search

The top bar's and landing page's search field
(`components/search/SearchBox.tsx`, logic in `site/src/lib/search/search.ts`) is a
combobox. Focusing it, by clicking or with `/` (outside an editable field) or
Ctrl/⌘ K anywhere, opens a dropdown under it; the shortcuts leave the field
again when it has focus. It opens no modal.

- **Scope:** the current filter set. On a type's page, the entries passing the
  list's filters, its own search aside (the gallery publishes them through
  `library-view.ts`), and no rules. On every other page, the page's ruleset
  (the home ruleset off every ruleset's pages): its entries in `library.json`
  (shared via `loadLibrary`) and its rules index, `data/<ruleset>/rules.json`,
  which Astro's endpoint writes (`loadRulesIndex`, fetched once per page load through `fetchFresh`). Carded
  primitives (such as SRD conditions and equipment) are deduplicated by URL so
  they appear once, as entries.
- **Suggestions:** up to six (`MAX_SUGGESTIONS`) matching the field's text,
  each its name, with the matched substring underlined in gilt, and its type's
  label in its accent (or a rule's page title in the rules accent). Matching
  ignores case and accents and strips bracketed rule tags like `[Action]`. It
  ranks exact matches, then starts-with, then all query words starting name
  words, then contains; within each rank, conditions and rules come ahead of
  other entries, then shorter names first. With no text, there are none; with
  text and no match, "Nothing here matches “<query>”." shows above the list.
- **Recent Searches** ends the list, under a rule, and opens the
  [Recent Searches modal](#recent-searches).
- **Keys and pointer:** ↓ and ↑ move through the suggestions and Recent
  Searches, wrapping at either end; Enter opens the active one, or the first
  suggestion when none is active; Escape closes the dropdown, then leaves the
  field. Hovering activates a row and clicking opens it. Leaving the field
  closes the dropdown.

### Recent Searches

The search field's Recent Searches opens a modal dialog
(`components/search/RecentSearches.tsx`, hosted by `HeaderActions.tsx` and opened
through a window event, `OPEN_RECENT_EVENT`), labeled "Recent Searches", over
the scrim (the shared `Dialog`, centered), with a field that narrows the list, a listbox, and from
`56rem` a live preview beside it. Below `35rem`, it fills the screen.

- **Items:** the recently viewed entries alone: the last eight detail pages in
  local storage under `ttrpg-library:recent` (recorded by `Base.astro`) that the
  page's ruleset still has, newest first, each with its key line.
- **Empty:** "No recent searches yet. Entries you open show up here."; with a
  query and no match, "Nothing recent matches “<query>”."
- **Preview:** the selected entry's key line, name, subtitle, summary, and
  preview fragment fetched on demand.
- **Keys and pointer:** ↑ and ↓ move, wrapping at either end; Enter opens;
  Escape closes and returns focus to the search field. Hovering selects an
  entry and clicking opens it.

### Rule and entry previews

A link to a rule (`a.ref-link` pointing to `/rules/<page>/#<anchor>`, or a
a rule `Chip` in Quick reference or a detail page's margin) opens an in-place
preview (`components/shell/HoverPreview.tsx`, logic in
`site/src/lib/shell/hover-preview.ts`):

- **Hover** (fine pointers) shows a rule preview after 220ms and an entry-link
  preview (in rules text, `a.ref-link` pointing to `/<ruleset>/<type>/<id>/`)
  after 380ms, staying open while the pointer is over the link or preview,
  closing 260ms after leaving or immediately on scroll; leaving the link before
  the preview has loaded opens nothing. Links in the contents
  sidebar, pager, breadcrumb, list rows and cards, drawer, and palette show no
  preview.
- **Click or tap** on a rule link opens the preview as a non-modal dialog
  (`role="dialog"`), moving focus into it; Escape or clicking outside closes it
  and returns focus to the link. Clicking a rule link inside a preview replaces
  its content and adds "← Back to <rule>". A rule link whose preview can't be
  shown (the rules index didn't load, or doesn't hold the rule) follows the
  link instead. Clicking an entry link follows the link normally.
- **Content and placement:** up to `26rem` wide and `min(28rem, 60vh)` high,
  placed under the link or flipped above when room is tight, clamped `12px`
  inside the viewport, and placed again as the page scrolls or resizes. A rule preview shows its page eyebrow, title, rules text
  from `rules.json` (with no link lists), and "Open in <page> →"; an entry
  preview shows its key line, name, subtitle, summary, source, and "Open page
  →".

### Gallery

**One gallery per type.** Each type's page, `/<ruleset>/<type>/`, is one
Preact island (`site/src/components/gallery/`, logic in
`site/src/lib/gallery/`), the ruleset's Library, fixed to that type: it shows
the type's entries alone, with no Type dropdown, since the contents sidebar
changes type, and it opens on the type's registry `defaultSort`
(`typeConfig` in `site/src/lib/gallery/state.ts`). Its filters and sorts are
the ruleset's part of the registry (`rulesetRegistry` in
`site/src/lib/gallery/library-url.ts`), so content never mixes between
rulesets. The ruleset stays part of the view's filter state (`f.ruleset`, see
"Filters"), set by old links rather than in the filters. The style guide's
gallery, over every ruleset's fixtures, isn't fixed to a type and keeps the
Type dropdown. The Collection is one across rulesets
([The Collection](#the-collection)).

**Loading.** The island fetches `library.json` once per page load, revalidated
([Fresh data](#fresh-data)), and filters it in memory; the Collection reads every
ruleset's records from it. Each entry's subtitle comes from the build as an
island prop (`entrySubtitle` in `site/src/rulesets/dnd-5e-2024/lib/subtitle.ts`), and so does its
source band for the preview pane (`entrySource` in
`site/src/lib/shell/sidebar-load.ts`), since `library.json` holds neither. Without JavaScript, the page shows the table
of the type's entries from every source, in its `defaultSort`, each name
linking to its page, or a primitive's to its rules page section; the filters,
Sort, and Collection need JavaScript.

**The page.** A type's page scrolls as a page, in the frame
([The frame](#the-frame)). Top to bottom (`pages/[ruleset]/[type]/index.astro`,
`components/gallery/Gallery.tsx`):

1. **The head:** the chapter that holds the type
   ([Contents sidebar](#contents-sidebar)) as an eyebrow in the type's accent,
   the type's `plural` as the visible `h1` in the display face, and under it a
   count line in a polite live region, in Alegreya Sans in the muted ink:
   "475 creatures from 3 sources" while the list shows every entry of the
   type, "42 of 475 creatures" while it shows fewer (`countLine` in
   `site/src/lib/gallery/list.ts`). The total counts every entry of the type,
   from every source, and the sources are counted as the Source column names
   them. At its right, a **Table | Cards** switch, the shared segmented
   control ([Components](site/components.md#component-reference)). The list opens
   in the type's registry `view`; the switch isn't kept in the URL.
2. **The toolbar**, sticky under the top bar: the name field, a search field
   (`role="search"`, placeholder "Filter creatures by name") with a search
   icon, the filter buttons ("Filters" below), and **Sort**, a popover of radios for the
   sort choices with a Ghost button that reverses the direction ("Sort"
   below).
3. **The active filters bar** ("Active filters" below).
4. **The results:** the table or the cards, with the preview pane beside them
   from `69rem` ("The preview pane").

The toolbar, the active filters bar, and the table are one joined sheet: the
toolbar with a radius at its top, the bar on the raised sheet, and the results
with a radius at its bottom and the sheet shadow. In the cards view the
results drop the sheet, and the cards sit on the desk. The Collection button
sits in the top bar ([Page header](#page-header)), and the ruleset's types and
rules pages in the contents sidebar ([Contents sidebar](#contents-sidebar)).

**Phones (below `40rem`).** The name field takes the toolbar's full width; the
filter buttons sit in one row under it that scrolls sideways without a
scrollbar, and Sort follows them. The active filters bar hides while it holds
only its hint. A row or card opens its entry's page rather than the preview. The breakpoint and the toolbar's knobs are tokens in
`tokens/components.css` ([styling.md](styling.md#tokens)).

**The table** (`components/shared/DataTable.tsx`, layout `list`). One row per entry. Its
columns: the bookmark ([The Collection](#the-collection)), **Name**, the
type's registry `columns`, then **Source**.

- **Name** is the row's header cell: the entry's name, linking to its page,
  in the body face, with its subtitle under it in small muted text, the line
  its stat block's header shows ("Large Aberration, Lawful Evil"; a spell's
  "Level 2 Evocation (Wizard)"). A template whose header names only the type
  reads the type's label; one with no subtitle of its own (an encounter's, a
  module's) reads the summary.
- **Cells** read facet values as the type's filters do (formats,
  vocabularies, ref names; `cell` in `list.ts`). A number is tabular and
  right-aligned, its header too; a rarity reads as a colored dot
  (`data-rarity`) and its label; a spell school reads as a circular glyph
  (`data-school`) with its full name; a casting-time unit reads as a pill
  (`data-cast`); a column with an `abbr` vocabulary reads as circular
  abbreviation pills with full names; a true boolean reads "Yes"; a missing or
  false value is a dash. The first column after Name is bold, in ink.
- **Flags** read as small lettered squares (`data-flag`), one per
  toggle filter that's true ("C", "R"), each titled with its filter's label
  and read by it.
- **Grouped rows.** When a type configures `groupBy` and the table is sorted by
  that facet, rows group into `<tbody>` sections under a group-header row with
  the group heading and singular/plural entry count; any other sort renders flat
  rows.
- **Source** is the source's name, ellipsized, with its full name as a title:
  the entry's `source`, an official entry without one under its ruleset's
  official source, homebrew without one as "Uncollected homebrew". A homebrew
  entry's starts with a small "HB" tag, read as "Homebrew".
- **The header row** sticks under the toolbar. Each column but the bookmark,
  the flags, and a card-only facet's is a sort button
  ([Components](site/components.md#component-reference)): it sorts by its
  column ascending, and again descending; the sorted column carries
  `aria-sort` and reads in ink with an arrow after its label.
- **Narrow tables** hide priority 2 columns below a `46rem` results
  container, then priority 1 columns and Source below `34rem`, so the table
  never scrolls sideways; the subtitle ellipsizes.
- **No results:** "No <plural> match", "Try removing a filter.", and a
  **Clear filters** button, which does what Clear all does.

**Cards** (`components/shared/Card.tsx`, in a `CardGallery`). A grid of up to four columns, one
on phones. A card shows its type's label as an eyebrow
in the type's accent beside its bookmark; its art, when the entry has it, or a
map's diagram; its name in the display face, linking to its page; its subtext: the type's
`cardLine.<type>` sentence in the phrase book, read like a key line ("Hit die: d10",
"CR 10"), then the entry's subtitle when it says more than the type's label and isn't
its summary, joined with " · "; its summary,
up to three lines; when configured in `card`, a 6-cell ability strip
(`STR DEX CON INT WIS CHA`, with primary abilities filled in the accent, saving
throws dotted, a legend beside the count line, and a screen-reader summary) and
a metadata footer line; and a footer over a thin rule with its source, as the
Source column names it, and for homebrew a "Homebrew" tag and "· by
<author>". A map's diagram is a thumbnail from its record's `diagram` in an
inset box: the shapes colored as on its page, without the labels, which are
too small to read, and hidden from assistive technology, since the card's
name says what it is. Its name links to its page; a click elsewhere on it
previews it ("The preview pane"), so a list's card isn't one whole-card link,
as the style guide's static card is ([Components](site/components.md#component-reference)). Neither
rows nor cards show a type badge or an official star: a list holds one type,
and the source column, the HB tag, and the Homebrew tag carry whose an entry
is.

- **SRD equipment and conditions.** Each primitive with a record
  ([Index build](#index-build)) has a row or card under its type, filtered,
  counted, and sorted with the type's custom entries: Condition counts the
  SRD's 15 conditions and the custom ones. It's official, so it shows on a
  fresh list; it has no summary, and sorting by date added puts it last. It
  opens the primitive's section on its rules page, since a primitive has no
  detail page, and refs to it still land there. The Collection and its export
  take it like any other entry, and its print and capture fragments are its
  type's template ([Print](export.md#print), [PNG](export.md#png)).

**The preview pane** (`components/gallery/PreviewPane.tsx`, backed by the shared
`PreviewShell` in `components/shared/PreviewShell.tsx`, logic in
`site/src/lib/gallery/preview.ts`). Clicking a row or card outside its links,
or Enter on a focused row, opens its entry in the pane:

- **From `69rem`:** a region beside the results, named by the entry's name,
  sticky under the top bar and scrolling on its own. The results narrow
  beside it, hiding columns by priority ("The table"). Focus stays on the
  row, so ↑ and ↓ keep stepping.
- **Below `69rem`:** a sheet over the page, the shared Dialog risen from the
  bottom to `10vh` from the top, modal over the ink scrim
  ([Components](site/components.md#component-reference) "Dialog"), with the same
  head, body, and foot. Opening it moves focus to its Close button.
- **Below `40rem`:** a row opens the entry's page instead.

The pane's head sticks at its top: the key line ([Key lines](#key-lines)) as
an eyebrow in the type's accent with a Ghost Close button ("Close preview")
at its right, the name in the display face at `1.65rem` as an `h2`, the
subtitle in italics, the source band
([Components](site/components.md#component-reference) "Source band"), then
**Open page**, a link set as a small secondary button with an external-link
icon, and the Collection button, a detail page's as a small secondary button
([The Collection](#the-collection)). Then the summary in italics in the muted
ink, the entry's stat block from its preview fragment (a class's and a spell's
are built from the same parts as their pages: Facts `tiles` for the traits, read
from the data the hero strip and the spell sheet read), and a foot on the
raised sheet in Alegreya Sans at `0.78rem`: its source as the Source column
names it, "· by <author>" for homebrew, and "Esc closes". Beside the results
it's `22rem` to `34rem` wide, on the sheet with a thin-rule border, a `10px`
radius, and the float shadow. The pane's knobs are tokens in
`tokens/components.css`, and its `69rem` breakpoint is `PANE_QUERY` in
`components/shared/PreviewShell.tsx` (re-exported by `preview.ts`).

- **Preview fragments.** The build emits each entry's template in `screen`
  mode as bare markup, without its name header, at
  `preview/<ruleset>/<type>/<id>/` (`pages/preview/`,
  `components/gallery/PreviewEntry.astro`), as it emits print fragments
  ([Print](export.md#print)); a primitive with a card has one too
  (`fragmentEntries` in `site/src/lib/rules/data.ts`). Classes (`class-page`) render
  `site/src/rulesets/dnd-5e-2024/previews/ClassPreview.astro` instead (7 trait tiles, a 20-level
  features table, and linked subclass cards), and spells (`spell-card`) render
  `site/src/rulesets/dnd-5e-2024/previews/SpellPreview.astro` (school seal, 4 trait tiles, effect
  prose, Higher-Level / Cantrip Upgrade `Callout`, linked class chips, and any
  embedded stat block). The pane fetches only the
  fragment it shows, once per page load, and the type's page carries the
  templates' styles. While it loads the pane reads "Loading the preview…"; if
  it fails, "The preview couldn’t be loaded. Open the page instead."
- **The selected row** carries `aria-selected="true"`, tinted with the type's
  accent and barred in it at its start; the selected card carries
  `aria-current="true"`, bordered in the accent.
- **The body**, the summary and the stat block, is focusable, so a stat block
  with no links still scrolls from the keyboard.
- **Closing.** Escape, from the row or inside the pane, or Close closes it and
  returns focus to the row; so does the scrim, for the sheet.

**Keyboard.** Rows and cards are focusable, as one Tab stop: the last one
focused takes Tab focus, else the first. On a focused row or card, ↑ and ↓
move to the one before or after, stopping at either end, and an open preview
follows. Enter or Space opens the preview, and again on the previewed row
opens its page. A double click opens the page. On a row's name link or
bookmark, keys and clicks do what that control does.

**Opening an entry.** Following an entry's name from the list, Open page,
Enter on a previewed row, a double click, or a row on a phone hands the list's
results to the detail page as its set: session storage's `ttrpg-library:set`
holds `{ keys, href, label }`, the results' `<ruleset>/<type>/<id>` keys in
order, the list's path and query, and the type's plural. The list also saves
its query, as its URL writes it, under `ttrpg-library:query:<ruleset>/<type>`
as the view changes, so a detail page opened from elsewhere can use the type's
current filters. With storage blocked, nothing is kept.

**Active filters** (`components/gallery/ActiveFilters.tsx`). A bar under the
toolbar. While the list is narrowed beyond a fresh list, it reads "Showing",
then one removable chip per active value (`activeChips` in `list.ts`), in
order: the search ("“drag”"), Sources that differ from the default ("Source:
Official", "Source: Homebrew", "Source: <source, author, or ruleset name>"),
ranges ("CR 5–10"), then each value by its name, a toggle by its label, and a
number under chips with its filter's label ("Level 1"). Removing a chip
removes its value; removing the last Sources chip returns Sources to the
default. Then **Clear all**, a link button, which clears the search and the
filters and returns Sources to the default, keeping the type and the sort.
While the list shows 1 to 150 entries (`ADD_LIMIT` in
`site/src/lib/collection/view.ts`), **Add <n> to collection**, a secondary button
with a plus, sits at the bar's end. A fresh list's bar holds a hint instead:
"Click a row to preview it. Open the name for the full page. ↑ ↓ step
through.", the arrows as keyboard hints.

**Adding many.** Add to collection adds every entry the list shows at once:
each goes to the end of the Collection in the list's order, skipping those
already in (`collectAll` in `site/src/lib/collection/store.ts`), and the toast counts
the entries it added: "Added 12 entries to your collection".

**Filters.** The Library shows one type at a time. Its filters
(`site/src/lib/gallery/menu.ts`, rendered by `components/gallery/Filters.tsx`)
are buttons in the toolbar: the Type dropdown, off a type's page, then
**Source**, then the active type's filters in registry order. A toggle filter
is a pressed button in the toolbar itself (Concentration, Ritual), and a
segmented filter shows its label beside an inline `SegmentedControl` in the
toolbar with "Any" plus each value; every other is a button that opens a
popover under it holding its control, the shared `Popover` and its `Floating` panel
([Components](site/components.md#component-reference)), with spell school chips
adding their circular school glyph (`data-school`) before each school name. A
button shows its label, then the count of values chosen in a pill, or a range filter's range
("5–10", "17…" or "…4" for an open end), then a chevron, and takes the type's
accent while active (`data-active`). Source is active only while Sources
differ from the default. Opening a popover moves focus to its Find field, else
its range Min, else its first value; changing a value applies at once and keeps
it open; Escape closes it and returns focus to its button, and a click outside
closes it. Values with no matches show dimmed (`data-empty`). Nothing in the
filters groups by ruleset, since a Library holds one. Sources, with the ruleset filter the
page and old links set, are the **ruleset set**, which is additive: it chooses
which entries are in the results at all. The type and its filters narrow
those entries. Every filter checkbox behaves the same way: it reads checked
when its filter holds its value, and a click adds or removes that value;
Homebrew also reads checked while a value under it is.

- **Type**, off a type's page, is a popover of radios labeled "Type", for the type filter
  (`f.type`), listing the ruleset's types that have entries, and the active
  one, by their `plural` label, in registry order. Exactly one type is active.
  Each option shows its count of entries under the current search and
  Sources, "Spells (4)", so a name search still shows which types hold
  matches.
- **Sources** ([Source and author](content-model.md#source-and-author)), in
  the Source button's popover, the same for every type:
  - **Official** is a checkbox for the author filter's `"publisher"`
    (`f.author=publisher`): the ruleset's own material, such as the SRD for
    `dnd-5e-2024`. It always shows.
  - **Homebrew** is a checkbox for the author filter's `"homebrew"`
    (`f.author=homebrew`), which stands for every entry that isn't official,
    with the **Source** and **Author** filters (`f.source`, `f.author`) over
    those entries indented under it, always open. Each lists its values as
    checkboxes, with no official source, no `"publisher"`, and no
    `"homebrew"`. Homebrew shows when either has a value. A value under it
    narrows the homebrew entries as any filter narrows, and brings Homebrew
    in with it, so Homebrew reads checked while one is; unchecking Homebrew
    clears them too.
- **The ruleset set.**
  - **Additive.** An entry is in the results when the ruleset filter holds
    its ruleset, Official is checked and it's official, or Homebrew is in and
    it's homebrew, matching the values under Homebrew (`SCOPE_PATHS` in
    `site/src/lib/gallery/config.ts`, `scopeMatcher` in `view.ts`): with
    Official checked and Bardic's Compendium of Test Fixtures under
    Homebrew, the results are the official entries and the collection's.
    With nothing in the set checked, no entry is.
  - **The ruleset filter** (`f.ruleset`) holds the page's ruleset when a link
    asks for the whole ruleset, homebrew included, as old links and the
    redirects from type galleries do ([Redirects](#redirects)). It has no box,
    so Official reads unchecked while it alone shows the official entries.
  - **Default.** A fresh Library has Official and Homebrew checked, so it
    shows every entry. Clear all, and the no-results Clear filters, clear the
    search and the type's filters and return the set to this default, keeping
    the type and the sort.
  - **Counts.** Official, Homebrew, a source, or an author counts what checking it adds:
    its entries under the search and the other filters, whatever else in the
    set is checked.
- **The type's filters** follow its registry `filters`, in order, each a
  control in its `control` ([Type registry](#type-registry)), in a popover
  named for the filter; a toggle is the pressed button alone. A filter shows
  when some entry of the type has a value for it, or it's active.
  - **Values.** Chips and checkboxes list the type's values, each with its
    count: the entries of the type it matches under the search and every
    other active filter. Values come in declared order (ordered enums), by
    number (a range facet's values under chips), by name (ref facets), or
    alphabetically, plus any selected value no entry has, so it can be
    cleared. A groups facet's groups nest, each indented under its parent and
    always open.
  - **Range** inputs accept fractions such as `1/8` and decimals. Each
    filters as the reader types, whenever its text reads as a number or is
    empty, so `1/` and `1.` on the way to `1/8` and `1.5` change nothing.
    While an input has focus its text stays as typed; when focus leaves, it
    shows the filter's value (`0.125` reads `1/8` for CR).
    A range's presets are chips under its inputs ([Type registry](#type-registry)).
  - **A toggle** is one pressed button that filters to `true`, counting the
    entries it matches.
  - **Find** filters a checkbox list by name as the reader types, ignoring
    case, and lists a groups facet's matches flat. It shows above a combobox's
    values always, and above a checkbox list's when it has more than eight.
- Values within a filter combine as OR; filters combine as AND. An entry
  missing a filter's value never matches it. Matching compares strings
  case-insensitively; a value displays in its stored case. A path two types
  share (`stats.level` on spells and feats) is read by the active type's
  facet and control: its vocabulary's labels, its declared order when
  sorting, and its own groups when matching (`recordDef` in `config.ts`), so
  Starships & Galaxies' items and celestial bodies, which share `stats.kind`,
  keep their own kinds.
- The filters' ref names and groups come from the build: the gallery island
  passes the names of every ref a ref facet holds, and each grouped type's
  groups (`site/src/lib/gallery/facet-data.ts`). A category reads by its
  `noun` and a group by its `qualifier`, else by name: Equipment's Group lists
  Weapon, Martial under it, and Martial Melee Weapons under that.

**Changing type.** In the style guide's gallery, choosing another type clears the filters of the type it
leaves, and keeps the search and Sources. The sort returns to the new type's
`defaultSort`, else `name:asc`.

**Sort.** By name, created date, a facet, or source, ascending or descending.
The toolbar's Sort popover offers name, date added, the active type's facets,
minus card-only ones, in registry order, then Source (`sortChoices` in
`site/src/lib/gallery/config.ts`): on Spells, it lists name, date added,
level, school, the spell's other facets, and Source, but not CR. The button
beside it reverses the direction, and the table's column headers sort too
("The table"). A sort the type doesn't offer reads as `name:asc`. Ordered enums sort by declared order, an array
facet (size) by its first item, a span by its minimum. Ties break by name, then ruleset, type, and id,
so the order never depends on `library.json` order. Entries missing the sort
value go last in either direction. A type's page starts on its registry
`defaultSort`; the style guide's gallery on `name:asc`.

**Search.** A filter on names: an entry matches when its `name` contains the
query, ignoring case and accents, so "barb" and "BARB" find the Barbarian and
"naive" finds "Naïve". Nothing else is searched, not the summary, the rules
text, or a component's name: "Rage" doesn't find the Barbarian. A blank query
matches everything. Search narrows the results like any other filter, and they
keep the active sort, so "bandit" by CR descending lists the Bandit Captain
before the Bandit. There's no search index: the query is matched against the
records in memory.

**URL state.** Query, sort, and filters live in the query string, so any view
can be bookmarked or linked:
`?q=frost&sort=stats.cr:desc&f.type=dnd-5e-2024/creature&f.stats.cr=2..8&f.stats.creatureType=dragon,fiend`.
Ranges use `min..max` (either side may be empty). The ruleset set is
written only when it differs from the default: a query naming any of
`f.ruleset`, `f.source`, or `f.author` sets the whole set, so `?f.type=spell`
shows official spells and `?f.ruleset=dnd-5e-2024&f.type=spell` every spell,
and `f.ruleset=` with no value is an empty set. Keys and values are
URL-encoded, so a comma inside a value is `%2C` and a bare comma separates
values; a `/` stays as is. Enum values are case-folded. The type filter is
`f.type`, and its values are `<ruleset>/<type>`, as the data nests a type in
its ruleset (`f.type=dnd-5e-2024/spell`). `f.type` holds one type: a URL
naming several reads the first the Library has, so an old
`?f.type=dnd-5e-2024/spell,dnd-5e-2024/creature` opens on Spells, and one
naming none, or none the Library has, reads the ruleset's `defaultType`. A
bare type id reads as that type in the Library's ruleset (where a Library
offers several rulesets, as the style guide does, in a ruleset the link's
`f.ruleset` names, else the first), so `?f.type=spell` shows its official
spells, and the gallery writes it back qualified. Filters are read by the
active type's filters: unknown parameters, filters on paths its `filters` don't
list (another type's, a facet left out, or an old `f.tags.theme`), a sort the
type doesn't offer (wherever the filters come in the query), and malformed
values, such as a range on a filter under chips, are ignored; of several
sorts, the last one offered applies. The gallery rewrites the URL as the view
changes, replacing the history entry, in one canonical form: the ruleset,
source, author, and type filters, then the type's filters in its toolbar order,
with the default sort and ignored parameters left out. A type's page neither
reads nor writes `f.type`, since its route names the type, so
`/dnd-5e-2024/spell/?f.stats.level=3` is the spells on level 3; the style
guide's gallery always writes it. An old Library link's query reads the same
on the type's page it's sent to ([Redirects](#redirects)).

**Scale.** The index is loaded once and filtered in memory, sized for a few
thousand entries. Past about 2,000, revisit the index size.

### The Collection

The **Collection** gathers entries to print or download. It's the
print and export set (`site/src/lib/collection/store.ts`, with its
wording, grouping, and toggle in `site/src/lib/collection/view.ts`). Its storage
key keeps its original value, `ttrpg-library:cart`, so a saved Collection survives.

- **Storage.** The Collection lives in the browser's local storage under
  `ttrpg-library:cart`, as a list of `<ruleset>/<type>/<id>` keys in the order
  they were added, so it survives page changes and reloads in that browser,
  and every open tab follows it. Every read and write is wrapped: with
  storage blocked or unreadable, it lasts only for the page. It isn't in the
  URL. Its controls need JavaScript, so they show only once their island runs.
- When the Library loads `library.json`, or the header loads it on another
  page, entries it no longer has drop out of the Collection. A detail page's
  count can include them until then.
- **The bookmark** (`components/shared/Bookmark.tsx`) sits on each list row and
  card: a
  square Ghost icon button (`aria-pressed`) at `--bookmark-size`, named "Add
  <name> to collection", or "Remove <name> from collection" while pressed. It
  shows an outlined bookmark in the muted ink while the entry is out and a
  filled one in the accent red while it's in; hovered, it reads in ink on the
  sheet with a strong-rule border.
- **A detail page's button** (`components/collection/CollectButton.tsx`) is the primary
  button "Add to collection" with a plus, which reads "In collection" with a
  check, on the confirm green, while pressed
  ([Components](site/components.md#component-reference) "Buttons").
- Toggling either adds the entry to the end of the Collection or removes it,
  and the toast says so ([Components](site/components.md#component-reference)
  "Toast"): "Added Aboleth to your collection", or "Removed Aboleth".
- **The Collection button**
  (`components/collection/CollectionDrawer.tsx`), in the top bar, is a secondary
  button (`aria-haspopup="dialog"`, named "Collection,
  3 entries") showing a bookmark, the word Collection from `56rem`, and the
  count as its count badge. It opens **the drawer**, the shared Dialog
  ([Components](site/components.md#component-reference) "Dialog"):
  - **Head:** "Your prep" as a muted eyebrow over "Collection", an `h2` in the
    display face at `--collection-title-size`, which names the dialog, and a
    Ghost Close button (an ×).
  - **Body:** the entries grouped by type, the types in the order they were
    first added among the entries now in it, each group under its `plural`
    and count ("Creatures · 3") as an eyebrow in the type's accent. Each entry
    is an entry row in one column, its name linking to its page and its key
    line ([Key lines](#key-lines)), then a Remove icon button (an ×, "Remove
    <name>"). An empty Collection reads "Nothing collected yet" in the display
    face and "Use the bookmark on any row, card, or page to gather entries for
    your next session."
  - **Remove** takes the entry out at once; the drawer stays open, and focus
    moves to the next row's Remove in the drawer's order, else to Close.
    Escape, Close, and the scrim close the drawer and return focus to the
    Collection button. A removal shows no toast: the toast sits behind the
    modal drawer.
  - **Foot** (`components/export/SetActions.tsx`), shown while the Collection
    holds entries: "Export 3 entries" as a muted eyebrow, naming a group of
    one button per format ([Controls](export.md#controls)), then **Clear
    collection**, a link button, then the export status and report.
    Clear empties the Collection at once, with no toast; the foot leaves with
    the entries, and focus moves to Close.
- **Export** acts on the Collection alone: its entries in the order they were
  added, whatever the filters show. The Library's filtered results are no
  longer an export scope; a reader collects entries to export them, and a
  single entry is exported the same way.
- An export whose exporter reads entries in full, such as Open5e, first
  fetches the export bundles of its entries. If any fails to load, nothing
  runs, and a polite status region says so. Print, JSON, and PNG read only
  the entries' keys, so they fetch no bundles
  ([Exporter interface](export.md#exporter-interface)).


### Detail page

From `74rem`, a detail page (`components/detail/EntryDetail.astro`,
`components/detail/EntryFrame.astro`, `components/detail/EntrySheet.astro`,
`components/detail/EntryMargin.astro`) lays out **the source band**
([Components](site/components.md#component-reference) "Source band") across the
top, naming the source the entry counts under in the contents sidebar, with its
status and who it's by, and linking to the source's page
([Source and author](content-model.md#source-and-author),
[Source pages](#source-pages); an author of `"publisher"` reads as the
ruleset's publisher, "Official SRD 5.2 by Wizards of the Coast"), above two
columns: the **sheet** (the entry, on `--sheet-bg` with `--sheet-border`,
`--sheet-radius`, and `--sheet-shadow`, padded `--detail-sheet-padding-top`
above and `--detail-sheet-padding-inline` at the sides) beside a `17.5rem`
**margin** that sticks under the top bar and scrolls on its own. Below `74rem`,
the margin follows the sheet, its sections flowing in columns.

- **The hero**, at the top of the sheet (or spanning full width above the sheet
  and margin on a class or subclass page or when `hero-top`, `hero-aside`, or
  `hero-footer` slots are given), ends in a strong rule with a `4.5rem`
  by `3px` bar in the type's accent at its start when inline:
  1. **Parent-class band** (`SubclassParentBand.astro`, in `hero-top` on a
     subclass page when its parent class resolves): full-bleed `--accent-class`
     link to the parent class with text-only primary abilities, saving throws,
     and hit die.
  2. Art, only when the entry has it.
  3. **An eyebrow** in the type's accent: the type's label and its key line
     ([Key lines](#key-lines)), "Creature · CR 14 · Dragon", without repeating
     the type's label when the key line is the type's label alone
     (`entryEyebrow` in `site/src/lib/detail/detail.ts`).
  4. **The name**, the page's only `h1`, in the display face at the detail size
     (`--title-detail`).
  5. **The subtitle** (the stat block's header subtitle, keeping any inline
     links), in italics at `1.15rem` in the secondary ink, omitted when it
     reads only the type's label or repeats the summary (`heroSubtitle` in
     `site/src/lib/detail/detail.ts`).
  6. **The summary**, at `1.12rem` in the secondary ink, up to `44rem` wide.
  7. **Actions** (`components/detail/EntryActions.tsx`, one Preact island that
     renders once hydrated): the Collection button
     ([The Collection](#the-collection)) and **Copy link**, a Ghost button with
     a link icon, which copies the page's URL and confirms in the toast
     ([Components](site/components.md#component-reference) "Toast"): "Link
     copied", or "Copying isn't allowed here" when the browser refuses
     (`copyLink` in `site/src/lib/shared/copy-link.ts`). Below `40rem` they share the
     row's width. The page has no export controls of its own: the Collection's
     export acts on the Collection alone ([Controls](export.md#controls)).
  8. **Intro** (in `hero-intro` on a subclass page): its `text` rendered via
     `RulesText` inside the hero and omitted from `.entry-body`.
  9. **Siblings** (`SubclassSiblings.astro`, in `hero-aside` on a subclass page
     when other subclasses share its parent class): linked cards with
     `Tag` and italic tagline.
  10. **At-a-glance strip** (`Facts` `tiles`, in `hero-footer`), cells across
      the hero's foot, each a small caps label over its content. On a class page (`ClassGlanceStrip.astro`),
      five columns: primary ability, saving throws, the hit die drawn as its
      die, training (armor, weapons, and optional tools with inline links), and
      skills. On a module page (`ModuleGlanceStrip.astro`), the module's
      [lines](#parts), Length, Levels, Encounters, and Maps, each value set
      large in the display face; the template then leaves its lines out of the
      body (`omitIntro`).
  11. **Subclass level track** (`SubclassLevelTrack.astro`, in `hero-footer` on
      a subclass page when its parent class resolves): 20 cells (`1..20`,
      scrollable on narrow viewports) jumping to `#class-feature-<first>` at
      subclass levels and to the parent class at class-feature levels, with
      non-overlapping under-track feature labels bounded to column 21.
- **The body** is the type's template in `screen` mode at `level={1}` with its
  first stat-block header removed (`splitNameHeader` in
  `site/src/lib/detail/detail.ts`), so the name isn't repeated on screen and the
  template's top-level sections are `h2`s under the hero's `h1`. Then a page
  type's components, in its order: each a section with its name as a heading
  one level below the entry's, anchored at `#<type>-<id>`, holding its rules
  text as paragraphs or its other `stats` as the generic lines
  (`PageComponents`), unless its template places them itself
  (`PLACES_COMPONENTS` in `site/src/lib/entries/template.ts`), as the species page
  prints its traits as titled paragraphs and the class and subclass pages
  print their features and options in their own sections.
  - **Classes:** On screen, `ClassPage` orders sections as `Progression`
    (`ClassProgression.tsx`, a level 1–20 `Slider` island omitted in
    `PreviewEntry` fragments, hiding `[data-progression-fallback]` on mount and
    restoring it for print and no-JS), `Subclasses` (cards with a timeline
    overlay toggle dispatching `class-subclass-change` to `ClassProgression`),
    `Starting equipment` (option cards with inline ref/text pills and gold,
    separated by *or*), `<Class> Spell List` (`Tabs` per present level over spell tables,
    omitted for non-casters), `Multiclassing`, a collapsed `All <Class> features`
    `Accordion` holding a compact `FeatureTimeline` (the subclass page's
    level-medal cards at a smaller size), and option lists below.
    Print and capture keep every section and feature open in SRD order without
    `<details>` or tablists.
  - **Subclasses:** on screen, open feature cards on a `FeatureTimeline`, a
    circular level-medal timeline (solid `--accent` for the first feature at a level, outlined for
    subsequent features at the same level) and `#class-feature-<id>` on each
    feature heading; in print and PNG capture, compact `Level N: Name`
    sections preserving anchors and spell tables.
  - **Creatures:** from a `42rem` sheet (`@container entry-sheet`), the stat
    block flows in two columns with a thin rule between them, with no property
    group, ability strip, trait, or action split across columns.
  - **Ability scores** read on screen as a strip of six boxes (three across in
    two-column creature mode and on sheets narrower than `30rem`), each on the
    raised sheet with a thin-rule border and a `5px` radius: the ability in
    small caps in the accent, the score bold beside its modifier, and its save
    under them ("Save +7"), a proficient save in the accent and bold. Print and
    capture keep the ability table.
  - **Page types** keep their accordion sections and contents
    ([Accordion pages](#accordion-pages)); print and PNG capture show every
    section open, the species page's traits as titled paragraphs. A card
    entry's page has no sections to collapse.
  - **Lore** (`description`) opens with a drop cap in the type's accent, three
    lines deep in the display face, under a thin rule, in the secondary ink.
  - An encounter's page renders its parts ([Parts](#parts)), then
    adds a **Difficulty** section after its template
    ([Difficulty calculator](#difficulty-calculator)). A module's page opens
    with its structured summary, then renders its parts.
- **The provenance line** sits at the foot of the sheet, under a thin rule:
  created and updated dates, without naming the entry's source issues (an entry
  page links nothing on GitHub outside the contents sidebar's foot). An
  imported entry's line adds "Adapted from a work by <author>", linked to the
  source, "licensed under <license>", linked to its legal code
  ([Meta](content-model.md#meta)).
- **The margin** (`components/detail/EntryMargin.astro`, data from
  `site/src/lib/detail/margin.ts` and `site/src/lib/detail/similar.ts`) holds its sections in
  order, each omitted when empty, each under a small uppercase label
  (Alegreya Sans 700 at `0.74rem`, tracked `0.12em`, muted ink, over a strong
  rule):
  1. **On this page:** links to the body's top-level `h2` section headings
     (`bodyHeadings` in `site/src/lib/detail/detail.ts`, reusing existing section or
     accordion ids and adding `section-<slug>` ids to bare headings) when there
     are two or more, with a `2px` strong rule on the start edge that takes the
     type's accent on hover or focus.
  2. **Each label's links** ([content-model.md](content-model.md#references)):
     forward refs and back-refs grouped under the ruleset's labels; a page
     type's include its components'
     ([content-model.md](content-model.md#components)), and a back-link into a
     map's zone stays under its zone (`outsideZones` in `site/src/rulesets/dnd-5e-2024/lib/map.ts`).
     A target listed under a specific label isn't listed again under the generic
     "References" or "Referenced by"
     ([The ruleset module](rulesets.md#the-ruleset-module)).
     - Links to rules (primitives and groups of the ruleset) render as term
       chips ([Components](site/components.md#component-reference) "Chip");
       under the generic forward label they sit under **Rules referenced**.
     - Links to entries render as entry rows with their key lines
       ([Components](site/components.md#component-reference) "Entry row"), under
       **Mentions** for the generic forward label, with the list's count after
       the label ("Casts · 5"). Component targets (`class-feature`,
       `class-option`, `species-trait`) carry their parent's `type` accent and
       key line, labeled `"<Parent> › <Component>"` (`buildMarginIndex` in
       `site/src/lib/detail/margin.ts`). Duplicate section labels across forward and
       back-links (such as "Classes") merge into one list, and back-links
       across "Cast by" and "Referenced by" spanning two or more display
       categories consolidate into one **Referenced by** section with
       category tabs (`Tabs`), omitting the section-level count because each tab
       carries its own count; a single-category back-link stays an untabbed
       list. Each list or tab holds the page's own source's entries first, then
       entries from other sources, which read in their source's color (green
       for official, brown for homebrew) with a second line holding an
       "Official" or "Homebrew" tag and the source's name. With JavaScript, the
       first eight rows per list or tab show and a **Show all <n>** link button
       reveals the rest (`initMarginMore` in `site/src/lib/detail/detail.ts`); without
       JavaScript every row stays visible and the button stays hidden.
  3. **Similar <plural>:** up to six entries like this one, computed at build
     time (`buildMarginIndex` in `site/src/lib/detail/margin.ts`, `similarEntries` in
     `site/src/lib/detail/similar.ts`). When the type declares `similar` in the
     registry (`creature`: creature type near CR; `spell`: level preferring
     school; `item`: category preferring rarity; `subclass`: class), candidates
     are the type's other entries matching `match`, ordered by `prefer` matches,
     then distance on `near`, then name; a type without `similar` lists entries
     from the same source, by name. Entries from another source than the page's
     carry the same source color, status tag, and source name.
- **The set** (`components/detail/EntrySetNav.tsx`, logic in
  `site/src/lib/detail/set.ts`): a detail page steps through the list it was
  opened from:
  - **From a type's list:** its results in their order, under its filters
    ([Gallery](#gallery) "Opening an entry").
  - **From a source page:** that source's entries of the type, by name
    ([Source pages](#source-pages)).
  - **From a detail page in the set**, by previous or next: the same set. The
    set lasts while the reader moves between detail pages in it; every
    non-detail page clears `ttrpg-library:set` on load (`layouts/Base.astro`),
    and clicking a link in the margin to another page clears it before
    navigation (an "On this page" link keeps it).
  - **From anywhere else** (search, a margin link, a recent list, a direct
    visit): the type's list under its current filters (the session's saved
    query for the type, else the defaults).
  - The set is kept in session storage (`ttrpg-library:set`): its keys, the
    href of its list or source page, its label, and its kind. It needs
    JavaScript; without it the page has no pager or set line.
  - **The pager**, beside the breadcrumb: **previous** and **next** links, each
    with a chevron and the neighbor's name, ellipsized, titled and labelled
    "Previous: <name>" or "Next: <name>"; either end leaves its button out.
    Each is a small bordered button on the sheet, up to `14rem` wide. From
    `40rem` they sit at the breadcrumb's right; below `40rem` they fill a row
    of two equal columns, a lone button keeping its own column (next on the
    right).
  - **The set line**, on its own line under the breadcrumb, wrapping, in
    Alegreya Sans at `0.92rem` in the muted ink: a link back to the set,
    underlined in the secondary ink, "27 of 45 creatures · SRD 5.2, Dragon"
    for a list (its active filters, the first two then "+n") or "2 of 73
    creatures in Bardic's Compendium of Test Fixtures" for a source.
  - **Outside the set:** when the entry isn't in the type's current filters,
    the page has no pager, and the set line reads "Not in your current filters
    (<the filters>)" in italic with a small secondary **Reset filters** button.
    Reset clears the type's saved filters to the defaults, which hold every
    entry. The page then shows its pager in the new set, the toast says
    "<Plural> filters reset", and focus moves to the set line's link. An
    entry missing from `library.json` can't join a set, so Reset leaves it
    outside and saves nothing.
  - **Swipe and keys:** a quick horizontal swipe (over 70px, at least twice as
    far horizontally as vertically, within 0.7s, not starting in a table or a
    carousel's row that scrolls sideways) goes to the next entry leftward and
    the previous rightward. ← and → do the same, unless focus is in a field
    or in a table or carousel's row that scrolls sideways, or an overlay is
    open.
- `<title>` and Open Graph tags (name, summary, and art when present).

### Difficulty calculator

An encounter's page has a Difficulty section after its template
(`EncounterDifficulty.astro` in `site/src/rulesets/dnd-5e-2024/encounter/`, passed in
the detail page's default slot), comparing the reader's party against the
encounter ([Encounter difficulty](rulesets.md#encounter-difficulty)). It
formats the derived values; it computes none of them but the party's budgets,
through the ruleset's `difficulty.ts`.

- **Without JavaScript,** it shows the encounter's total XP ("1,875 XP", or a
  span, "75 to 675 XP"), its Base XP when it has one, and E ("×1.25 (note)")
  when it has an `environment`, composed in `site/src/rulesets/dnd-5e-2024/lib/encounter.ts`.
- **The calculator** (`DifficultyCalculator.tsx`) is a Preact island that
  renders once it hydrates, as one container with three parts, top to bottom:
  - **The result,** in a polite live region and featured: the encounter's
    total XP large (a span when a spawn table's rows differ), E beside it, and
    what the total reads for the party. An encounter with several creature
    parts, or a spawn table, adds a closed disclosure below ("Breakdown") holding a small numbered timeline of plain numbers: one step for
    each creature part, labeled as its heading is (`creaturePartLabels`), with
    its XP and what it reads; a spawn table's step lists its rows, low to
    high, each with its average XP, its minimum to maximum, and what the
    average reads. With one part and no spawn table there is no disclosure.
  - **Party budget:** the party's Low, Moderate, and High budgets, g(Party).
  - **Your party:** a Party size number field (1–10), then one number field
    for each member's level (1–20), labeled "Character N". A value below the
    range counts as its minimum and one above it as its maximum; the box keeps
    what was typed until focus leaves it, then shows the value in force. A
    larger party adds members at the last member's level; a smaller one drops
    members from the end. Where the library has characters, each member's line
    leads with a button named "Character N" that opens a popover, titled
    "Characters library", listing them by name with their total level; the
    level box follows it. Choosing one sets the member's level to the
    character's and puts its name on the button, closing the popover with
    focus back on the button; Clear, in the popover, or changing the level to
    another number, drops the name. The names are not stored.
- **XP shows whole,** rounded, with thousands separators; it's compared
  unrounded, so 112.5 XP reads above a Low budget of 112. Difficulties show
  by the phrase book's `difficulty` vocabulary: Low, Moderate, High, and
  Beyond High.
- **The party** (`site/src/rulesets/dnd-5e-2024/lib/party.ts`) is kept in local storage under
  `ttrpg-library:party` as a list of levels, wrapped as the Collection is
  ([The Collection](#the-collection)), at most ten of them: with storage blocked it lasts
  only for the page. A stored value that isn't a level is dropped, a party
  with none left falls back to four characters of level 1, and an
  unreadable one keeps the page's copy. It carries
  to the next encounter, and follows a change made in another tab.

### Templates

- Seven page templates have a component of their own: `character-profile`, `class-page`,
  `encounter-page`, `map-page`, `module-page`, `species-page`, and `subclass-page`. Every other
  type's sheet is one `StatBlockTemplate`, driven by a config in `site/src/rulesets/dnd-5e-2024/lib/stat-block-configs.ts` keyed by
  the registry's `template` name (`background-card`, `condition-card`, `creature-stat-block`,
  `equipment-card`, `feat-card`, `item-card`, `spell-card`), plus a `generic` fallback that renders
  the fixed keys, `stats` and then the ruleset's derived values as one definition list. A derived
  value is labeled as a stored one is, from its key, and listed in the order the ruleset's module
  returns it. Each text in `stats` renders the ruleset's text tokens through its module's
  `renderTokens` ([Text tokens](rulesets.md#text-tokens)); a template's `module` prop supplies the
  module where the library's own isn't the entry's, as in tests. `EntryTemplate` picks the component
  from the registry's `template`, falling back to `generic`. The generic lines render a ref as its
  target's name, linked to its page or rules anchor; a rules page renders a primitive's `stats` with
  the same lines.
- **A config** gives a stat block's label and `type` (and an item's rarity), its `subtitle`, and an
  ordered list of `parts`. Each part names a part and a `props` function of the entry, its derived
  values, and its refs; `props` may return a list to render the part once per item, `when` hides it,
  and consecutive parts with the same `group` share one `.flow` wrapper. The parts are `facts`,
  `paragraph`, `rules-text`, `ability-strip`, `actions`, `callout`, `embedded-stat-block`,
  `condition-effects`, `equipment-body`, and `ref-list`, mapped to components in
  `StatBlockParts.astro`. To add a simple type's template, add a config entry and name it in the
  registry; to add a part, add it to that map. An embedded stat block (a spell's or a magic item's)
  renders the creature's part names one level down through `embeddedParts`.
- **`LoreBlock`** is the description a page type shows as italic, muted lore in print and capture
  (characters, encounters, modules, maps); the detail page shows the description itself. `.flow`
  is the utility that spaces a container's children.
- The same component renders on the detail page, in the preview pane, in PNG
  capture, and in print, with a `mode` prop (`screen`, `capture`, `print`) that
  adjusts presentation, spacing, columns, and interactive elements.
- **Screen look.** In `screen` mode, a stat block sits directly on its sheet or
  preview pane with thin rules between property groups; property labels read in
  small caps in the accent in a two-column grid with their values; section
  headings read in small caps at `1.3rem` in the accent over a rule of the
  accent at 35%, and nested headings a step smaller (`1.1rem`) with no rule;
  trait and action names read in bold italic ink; ability scores read as the
  six-box strip (`AbilityTable`); markdown tables sit in a thin-ruled box with
  their header row on the raised sheet in the table head recipe (Label `sm`), and alternate
  rows faintly tinted; a read-aloud box sits on the raised sheet with a `3px`
  accent bar on its start edge and italic text; and an embedded stat block sits
  in a raised box. Print and capture keep their framed stat-block look, ability
  table, and print table styles.
- Each template is built from small parts with one job each (`StatBlockHeader`,
  `AbilityTable`, `Facts`, `ActionList`, …), so refining one
  part never means editing a large file. Markup is semantic: the entry name is a
  heading, section labels are subheadings, property lines and ability scores are
  definition lists or tables, and action names are inline headings.
- Each template renders the entry name as a heading at a `level` its page
  chooses (2 by default; the detail page renders at `1` with the header removed
  so sections sit directly under the hero's `h1`), with sections one level
  below.
- Templates receive the entry and its derived values and render tokens through
  the ruleset's `tokens.ts`; they never compute rules values. A template that
  lists the entry's back-links itself gets them as `refBy`, as `map-page` does
  by zone; the detail page, print, and PNG capture pass them.
- Every template shows a `stats` field by the situational-field rule, through
  one helper (`present` and `whenPresent` in `site/src/lib/entries/display.ts`).
- Rules text and `description` render through one sanitizing markdown helper
  (`site/src/lib/entries/markdown.ts`): raw HTML is escaped, and links, images, and
  headings read as plain text. In every `Text` field, tokens render first, then
  markdown, and each `{ref:…}` token renders as its target's name linked to its
  page. Fields that aren't `Text` (action names, save targets, plain-string
  spells) are escaped before they join generated markdown, so a `*` displays as
  typed.
- Every inline heading prints bold italic, as SRD 5.2 prints them: the ones a
  template adds (action and trait names, the items of an embedded stat block)
  and the ones rules text writes itself, written `***Regaining Charges.***`.
  On spell cards, higher-level slot scaling and cantrip upgrades sit in a
  `Callout` titled with the phrase book's heading ("Using a Higher-Level Spell
  Slot", "Cantrip Upgrade").
- A pipe table renders as a `<table>` with `scope="col"` header cells, inside a
  `.md-table` box that scrolls sideways on its own when the table is wider than
  its column; the page never does. A titled table puts its title in a
  `<caption>` above the headers, in the heading font and bold. The box is
  focusable and labeled "Table: " plus the title, or the column headers when
  there's none. One style in `base.css` serves every template and mode: on
  screen, a thin-ruled box with a raised uppercase header and faint striping;
  in print and capture, headers in the heading font over an accent rule, thin
  rules between rows, no striping, and wrapping cell text, except that a
  one-word cell such as `9–10` stays on one line. Its knobs are the
  `--table-*` tokens; print and capture take their size from the surrounding
  text.
- A spell or item's embedded stat blocks render after its rules text, inside its
  card, with the creature stat block's parts (`EmbeddedStatBlock`): the block's
  name one heading level below the entry's, its type line, the AC, Initiative,
  HP, and Speed lines, the ability strip on screen or ability table in print
  and capture, the remaining lines, then its Traits, Actions, Bonus Actions,
  and Reactions. Lines display as written; the ability modifiers and saves come
  from the derived values.
- Template tests render components with Astro's container API.

### Parts

An arrangement's page renders its parts
([Arrangements](content-model.md#arrangements)) in the order its
`stats.parts` lists them, each by its shared component in
`site/src/rulesets/dnd-5e-2024/arrangement/`, so every arrangement reads alike. The
`encounter-page` template is the encounter's name and summary, then its
parts (`Parts`). The `module-page` template is the module's name and
summary, its lines, its structured summary, then its parts (below), on
screen down a timeline. Each
part is a section under its heading, one level below the entry's name:
Description, Running the Encounter or Running the Module (`dm-guide`),
Creatures (a roster or spawn table: its `title`, else "Creatures", numbered when there are several), Sequence, Loot, Map, and Hook; a `prose`
part under its `title`, or none (a titled table is a `prose` part, its `text`
a pipe table); and an `arrangement` under its contained entry's name.
Headings and other composed text come from the phrase book's `part.`
sentences and its `coin` vocabulary, through `site/src/rulesets/dnd-5e-2024/lib/arrangement.ts`.

Text parts render through `RulesText`. Where the arrangement's type allows
directives (`textDirectives`, [Directives](content-model.md#directives)), a
`:::timeline` is a compact `Timeline` of dots, or of plain numbers (no medal) with
`numbers`, a `:::callout` is a note `Callout` with its title, and a `:::rules-list`
is a `RulesList` ([Rules pages](#rules-pages) "List view") of its table's rows,
without the A–Z rail, in print and capture the table itself. A `dm-guide`
also shows each list of two or more items as a dot timeline. In print and
capture, a timeline is its list (an ordered one with `numbers`, else a
bulleted one) and a callout is its bold title then its body. Only `prose`,
`dm-guide`, and `hook` text takes directives; a `description` and a
sequence's fields never do.

- **Refs.** Each ref object reads as a line, a ref row
  ([Components](site/components.md#component-reference) "Entry row"): its count
  and its name linked (`2 × Bandit`, `1d4+1 × Bandit`), or its name alone when
  it has no count.
  As its `show` says, `link` is the line alone; `thumbnail` puts the target's
  small form before the line, a map's diagram (`thumbnailDiagram`, with a
  named zone's shape marked `data-target`) or an entry's art, or nothing for
  a target with neither; and `card` embeds the target's type template after
  the part, one heading level below its heading, once per target in the order
  the part first lists it. The detail page, print, and PNG capture load the
  entries an arrangement shows with it, and the entry of each `arrangement`
  part (`shown` on a loaded entry, from `shownKeys` in
  `site/src/lib/data/library.ts`).
- **The Library's cards.** On a module's or an encounter's page on screen, a ref shown as a
  card or a thumbnail shows instead as the Library's card
  ([Gallery](#gallery) "Cards", `partGallery` and
  `entryCard` in `site/src/lib/gallery/entry-card.ts`) after the part, its name one
  heading level below the part's: one card in a card grid, two or more in a
  carousel's row ([Components](site/components.md#component-reference)
  "Carousel") named by their type's plural, as a hook's preset characters
  are. In a list (a roster, a
  hook, a map part), such a ref has no line unless the line says more than
  the card, a count or a note (`listedRef` in `site/src/rulesets/dnd-5e-2024/lib/arrangement.ts`); a
  table's lines stay. The page's own copy runs the cards as an island
  (`CardGallery.tsx`), so each bookmark keeps the Collection; a preview
  fragment's have no bookmarks. A contained arrangement shown as a link or a
  thumbnail is its target's Library card in place of its heading, the name at
  the part's heading level, and on a module's timeline it stands in place of
  the item's card, as wide; one shown as a card is still its target's
  template.
- **Text parts** (`prose`, `description`, `dm-guide`) render as rules text;
  a description, read aloud, is a read-aloud `Callout`.
- **Roster:** its lines, then its cards.
- **Spawn table:** a table of its rows, low to high: when it has a `roll`,
  the die as the first column's header and each row's range on it ("1–2",
  or "6"); then the difficulty and the row's creature lines; then its cards.
- **Sequence:** structured, the trigger, then each stage (its name as a
  heading, its turn loop, and its transition; on screen, a numbered step of a
  `Timeline`: a medal on an encounter's own page, a plain number when nested in a card), then the victory condition,
  each label an inline heading ("***Trigger.***"); or its example, as one
  prose text. Every node renders its `{ref:…}` tokens as links.
- **Table:** its text as a table in text renders, with its `title` as the
  caption ([Templates](#templates)).
- **Loot:** its rows, low to high, each its difficulty, then its coins
  ("3d6 SP", "4d6 × 10 GP") and its item lines; then its cards.
- **Map:** the map, or its zone, as a line linked to the map's page or the
  zone's anchor, with its thumbnail or its card as its `show` says. `setIn`
  alone shows nothing in the template; the detail page lists it under "Set
  in".
- **Hook:** its text, then each entry it brings in as a line, its name
  linked and its note after it in parentheses ("Guard Captain (the party's
  contact)"); then its cards.
- **Arrangement:** a contained encounter or module. Shown as a link, its
  heading is its name linked to its page, after its art as a thumbnail when
  `show` is `thumbnail` and it has art; shown as a card, it embeds the
  target's type template, the name at the part's heading level, with the
  target's own parts and cards below it.
- **The module page** (`ModulePage.astro`, `site/src/rulesets/dnd-5e-2024/lib/module.ts`):
  - **Lines:** Length (the phrase book's `moduleLength` vocabulary), Levels
    ("2–4", or "3" for one level), and the counts it derives, Encounters and
    Maps ([Modules](rulesets.md#modules)).
  - **The structured summary** (`Contents`,
    [Accordion pages](#accordion-pages)) lists its parts in order, each
    linked to its section: by its heading, a table by its title, and an
    arrangement by its contained entry's name; a `prose` part without a
    title isn't listed. Each listed part's section is anchored at
    `section-<slug>` of its label, `-2`, `-3`… after a label used before
    (`#section-hook-2`). Under a contained module, the arrangements it
    contains are listed in story order, through its own, each linked to its
    page.
  - **Front matter and the timeline:** on screen, the parts before its
    first map or contained arrangement (its background, description, hooks,
    and DM guide) are its front matter, each a section as above
    (`timelineStart`). From there, each part is a card on a compact
    `Timeline` (`Timeline.astro`, `TimelineItem.astro`, the rail
    `FeatureTimeline` uses), its heading set as a feature card's title. A
    contained encounter's medal numbers it among the module's encounters,
    "Enc" over its number, and a map part's among its maps, "Map" over its
    number, each read as "Encounter 3" or "Map 1" (`partMedals`, the phrase
    book's `module.medal` sentences); any other part's medal is empty and
    outlined.
  - **Embedded** as a card in another module, it shows no summary and
    carries no anchors, which are the outer page's.
- **Print and capture** follow the page: a card prints as the target's card,
  in the same mode, and a link reads as its name, in the text's color with no
  underline. The entry's description, which the detail page shows as lore,
  follows the parts. A module prints no summary, as an accordion page
  doesn't, no anchors, and no timeline, and a card or thumbnail prints as its
  `show` says rather than as the Library's card.

### Key lines

An entry's **key line** names its key stats in a few words, "CR 10 ·
Aberration" (`site/src/lib/entries/key-line.ts`). Entry rows show it
([Source pages](#source-pages), [The Collection](#the-collection)). Each type's is the sentence
`keyLine.<type>` in the ruleset's phrase book ([Wording](#wording)), whose
slots are the type's facets ([Type registry](#type-registry)), each named by
the last part of its path (`stats.creatureType` is `{creatureType}`).

- **A slot reads its facet as a table cell does:** by its vocabulary, its refs'
  names, its groups, or its `format`. A number with none of those is grouped
  by thousands ("1,250"), a span reads as its bounds ("5–7", or one number
  when they're equal), and a list of values is joined with "and".
- **A variant**, `keyLine.<type>.<slot>.<value>`, takes the type's place when
  that facet's stored value matches: `keyLine.spell.level.0` reads a cantrip
  as "Evocation cantrip" rather than "Level 0 Evocation".
- **A type without one**, or an entry missing a slot's facet, reads as the
  type's label. So does a carded primitive of a type with none
  ("Condition").

`dnd-5e-2024`'s key lines:

| Type | Sentence | Reads |
|---|---|---|
| creature | `CR {cr} · {creatureType}` | "CR 14 · Dragon" |
| spell | `Level {level} {school}`, or `{school} cantrip` at level 0 | "Level 2 Evocation", "Evocation cantrip" |
| item | `{rarity} {category:lower}`, or `{category}, rarity varies` when its rarity varies | "Rare armor", "Armor, rarity varies" |
| equipment | `{group} · {costGp} gp` | "Adventuring Gear · 25 gp" |
| feat | `{category} feat` | "General feat" |
| subclass | `{class} subclass` | "Fighter subclass" |
| class | `{hitDie:lower} hit die` | "d6 hit die" |
| encounter | `{xp} XP` | "1,250 XP" |
| module | `Levels {levels}` | "Levels 5–7" |
| character | `{class} {level}` | "Wizard 6" |

`tests/site/key-line.test.ts` checks each against an entry.

### Wording

Every string a reader sees is **stored text**, written in an entry (rules text
and lines kept as printed), or **composed text**, built by a template from
structured fields: a subtitle, a labeled line, an intro sentence, a list of
links. Stored text is rendered, never rewritten. Composed text is built only
through the wording layer, for SRD and custom entries alike, so both read in
one house style ([SRD and custom entries](content-model.md#srd-and-custom-entries)).

- **`lib/wording/`** is ruleset-independent English, shared by the site, the
  exporters, and the build:
  - a **phrase** is composed text as a list of parts: plain text, markdown
    already written (a `Text` field placed in a line), or a link by key with
    optional display text. A part can be
    tagged with the field it states, so a view that shows that field on its
    own (a table column) drops it from the line with `omitFields`. `toMarkdown` renders it for templates, links as
    `{ref:…}` tokens; `toPlain` reads it as plain text for subtitles and exports.
  - **grammar:** one `titleCase` (minor words lowercase but first),
    `capitalize`, `label` (a key as a sentence-case label), `list` ("A, B, and
    C", or "or"), `plural` and `counted` ("y" to "ies", else "s", with the
    phrase book's irregular ones), and `article` ("a" or "an" by first letter,
    with exceptions).
- **`rulesets/<ruleset>/phrases.json`**, the phrase book, holds the ruleset's
  wording as data: each fixed sentence by key with `{slot}` holes
  (`"condition.intro": "While you have the {name} condition, you experience
  the following {effects}."`), the display name of each enum value by
  vocabulary (`ability`, `skill`, `creatureType`, `rarity`, …), and its
  irregular plurals and articles. `sentence` fails when a slot is missing or
  unused, and a vocabulary lookup fails on an unknown value, so the book and
  its callers can't drift. A slot written `{slot:lower}` reads its value in
  lower case: `"{rarity} {category:lower}"` is "Rare armor". The ruleset
  module exports it as `phrases`.
- **Composers** (`site/src/rulesets/<ruleset>/lib/<type>.ts`, through `site/src/rulesets/dnd-5e-2024/lib/wording.ts`)
  only compose: they pick fields, fill sentences, and look up names.
  `tests/repo/wording-layer.test.ts` fails when a module in `site/src/lib/` or a
  template or rules component defines its own casing, list, plural, or
  article helper, or holds a fixed sentence (four lowercase words in a row
  in a string). Static page copy, such as a redirect page's, is written, not
  composed, and isn't checked.

## Where the rules live

- `config/types.json`: the registry.
- `lib/wording/` and `rulesets/<ruleset>/phrases.json`: the wording layer.
- `scripts/build-index/`: the index builder.
- `site/src/pages/`: routes. `site/src/components/`: the landing page, gallery, detail,
  print, and generic template components. `site/src/rulesets/<ruleset>/`: a
  ruleset's presentation (`lib/` composers, `templates/`, `arrangement/`,
  `encounter/`, `previews/`). `site/src/lib/`: their logic, including
  `gallery/`, `display.ts`, `markdown.ts`, `format.ts`, and `fetch-fresh.ts`.

## Extending

| To add | Touch |
|---|---|
| A filter or sort on a `stats` field | A facet in the registry |
| A template for a type | A component in `site/src/rulesets/<ruleset>/templates/`, named in the registry, and a composer in `site/src/rulesets/<ruleset>/lib/` |
| Wording for a type | Its sentences and vocabulary in `rulesets/<ruleset>/phrases.json` |
| A filter that reads display names | `vocabulary` on its facet in the registry |
| Data storage outside the repo | `scripts/build-index/`; the site keeps reading the same `library.json` shape |
