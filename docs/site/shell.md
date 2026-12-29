# Shell

## Purpose

The frame around every page: the top bar with search and the Collection button, the sidebar with a ruleset's chapters, the breadcrumb, the page header, and the `/next/` notice banner. The overview is [site.md](../site.md).

## Behavior

### The frame

`layouts/Base.astro` wraps every page in the frame (`.shell` in
`styles/layout.css`). From `56rem` it has two columns: the contents sidebar on
the left, sticky at the viewport's height and scrolling on its own while the
page scrolls, and the main column, on the desk color, which holds the top bar
and the page. The first thing Tab reaches on every page is **Skip to content**,
shown only while it has focus, which goes past the sidebar and top bar. The page scrolls as a page, the Library included
([Gallery](gallery.md#gallery) "Layout"). On desktop the sidebar scrolls its
current link into view independently, keeping the article at its anchor.
The frame preloads the regular Latin Alegreya Sans font to limit wrapping
changes in the top bar and breadcrumbs on a cold visit. Redirects skip it.

- **Below `56rem`** the sidebar is a drawer (`site/src/lib/shell/drawer.ts`). The top
  bar's menu button, a Ghost icon button named "Contents" (`aria-controls` the
  sidebar, `aria-expanded`), opens it over the page with a scrim, moves focus
  to its first link, and makes the main column and skip link inert. The drawer alone scrolls.
  Close beside the logo, Escape and the scrim return focus to the button.
  Following a link or opening sign-in closes the drawer. A drawer
  left open as the window widens past the breakpoint closes. If narrowing
  hides a focused sidebar link, focus moves to the menu button. Closed, it's
  hidden (`--drawer-closed-visibility`) once it has slid out (the closing
  transition runs only with `data-closing`, so initial setup on page load never
  flashes open), so its links aren't in the tab order, and opening shows it at
  once so focus can move in. The frame sets the drawer layout before painting
  Contents, even while the menu script is still loading.
- **Without JavaScript** the menu button stays hidden, and below `56rem` the
  sidebar follows the page instead.
- **The top bar** (`.site-header`) is sticky at the top of the main column,
  at least one row of controls high (`--top-bar-block-size`): the sheet at 94%
  over the page (`--header-bg`), blurred behind (`--header-blur`), with a thin
  rule under it, and padded to the safe areas. From `56rem` it's
  one row: search, then the Collection button, right-justified
  ([Page header](#page-header)). Below it, it's still one row: the menu button,
  then search when the page has it, then the Collection button. `html` sets `scroll-padding-block-start` (`--header-scroll-padding`)
  so anchor links and `scrollIntoView` land below the top bar at both widths.
- **Sheets**, the paper lists, detail pages, and rules pages sit on, read
  `--sheet-bg`, `--sheet-border` (a thin rule), `--sheet-radius` (`4px`), and
  `--sheet-shadow`.
- **The toast** region closes the page, after the frame: the one polite
  status region `showToast` fills
  ([Components](components.md#component-reference) "Toast"), above every
  other layer (`--toast-z`).
- **In print** the sidebar and top bar are hidden on every page.

The breakpoint and the frame's knobs (`--shell-columns`, the drawer's position
and transform, the menu button's display, the top bar's grid) are tokens in
`tokens/components.css` ([styling.md](../styling.md#tokens)).

#### Contents sidebar

`site/src/components/shell/Sidebar.astro`, static, a `nav` labelled
"Contents" on the binding colors. Its data is read once per build
(`site/src/lib/shell/sidebar-load.ts`, rules in `site/src/lib/shell/sidebar.ts`) from the
records `library.json` lists: every entry of a registered type. It holds, in order:

1. **The logo** (`site/src/assets/logo.webp`), `--logo-contents-height` high,
   linking to the ruleset's landing page.
2. **Library home**, linking to the ruleset's landing page, and **Your library**, linking to `/your-library/`
   ([User library](user-library.md#the-page)), with the count of the active profile's drafts and entries from a small
   island (`LibraryCount`), so the sidebar stays static.
3. **The chapters**: the ruleset's types with entries, under the registry's
   `chapters` groups, each heading in letter-spaced capitals, each type by its
   `plural` with a swatch of its accent and its count of entries (every
   source), linking to `/<ruleset>/<type>/`. A ruleset's `chapters` may place
   `variant-rule` alongside rules extensions (`dnd-5e-2024` defines **Variant Rules**
   with `variant-rule`, `condition`, and `equipment`), and any type with entries
   that no group names goes under a last "Variant Rules" group in registry
   order, so a new type always shows. A group with no type that has
   entries is left out.
4. **Rules**: the ruleset's rules pages, in `rules/pages.json` order, each
   with a visible section count and unit (the top-level items of its table of contents)
   ([Rules pages](rules.md#rules-pages)).
5. **Sources**: each source with entries, official first, then by count, then
   by name, each by name with its count and, under it, "Official" or
   "Homebrew" and its author: the ruleset's publisher for official content. An
   entry with no `source` counts under "Uncollected homebrew" by its author.
   An official one counts under the official source most
   of the ruleset's official entries name (ties to the first by name), or
   under the ruleset's `label` by its publisher when none names one. Each links to its page
   ([Source pages](landing.md#source-pages)).
6. **Attribution and GitHub**, at its foot.

The link to the current page carries `aria-current="page"` and a gilt bar at
the sidebar's left edge: Library home on the landing page, a type on any of its
detail pages and on `/<ruleset>/<type>/`, a rules page or a source on its own
page. Counts read
"<n> entries" or "<n> sections" to assistive technology.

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
| An account or policy page | Library / <page> |

Library links to the landing page, a type's `plural` to its page (or, on a
detail page, to the active list set's URL), Rules to the
landing page's `#rules`, and Sources to its `#sources`; a detail page opened
from a source inserts the source's name, linked to its page, before the type
([Detail page](detail.md#detail-page)). `layouts/Base.astro`
draws the trail from the page's path and the name the page gives it (its
`crumb`), and fails the build of a page below a landing page that gives none,
so a new route can't leave one out. A page outside a ruleset has one when it gives a
`crumb` (Your library, the profile, Moderation, the review guidelines, the content policy), whose Library is the home
ruleset's; the landing page, `/print/`, the style guide, and redirect pages have none. The breadcrumb is
hidden in print.

### Page header

The top bar's controls ([The frame](#the-frame)): search, and the Collection
button, right-justified (`site/src/components/header/HeaderActions.tsx`, one
Preact island in `layouts/Base.astro`), after the menu button below `56rem`.

- **Search** is the [search field](search.md#search), labeled with the
  type on a type's page, with a `/` keyboard hint (hidden below
  `35rem`) while out of focus, up to `40rem` wide and `2.5rem` high, shown on
  every page except the landing page. Without JavaScript, it's a plain
  form whose field opens a ruleset's `defaultType` page with the
  query, `/<ruleset>/<defaultType>/?q=<query>`: on one of a ruleset's entries'
  or rules pages, that ruleset's; on every other page, the home ruleset's
  (`pageRuleset` and `defaultType` in `site/src/lib/gallery/library-url.ts`).
- **The Collection button** opens the Collection's drawer
  ([The Collection](collection.md#the-collection)), whose foot holds export, the one
  export control on every page ([Controls](../export.md#controls)). Off a type's
  page, the drawer loads `library.json` when it first needs the Collection's
  entries, so entries the library no longer has drop out of it.
- **The Account control** ([Accounts and Profiles](auth.md#shell-controls-and-profile-page))
  sits beside the Collection button in the top bar from `56rem` up (`AccountMenu`)
  and moves into the contents hamburger drawer below `56rem` (`DrawerAccount`) so
  the mobile top bar stays uncrowded.
- **First paint.** The build draws the search field and both controls, so they hold their
  place on load. What the browser stores (the Collection's count, the signed-in
  profile) fills in once the island mounts. Without JavaScript the Collection and
  Account controls are hidden.
- Where the browser can, one page cross-fades into the next
  (`site/src/styles/layout.css`), unless the reader asks for less motion.
- The gallery and the header talk through a window event
  (`site/src/lib/data/library-view.ts`): the gallery publishes the records it
  loaded, and the header reads the Collection's entries from them.
  `layouts/Base.astro` gives the header the library's facet data
  (`headerFacetData` in `site/src/lib/gallery/facet-data.ts`, read once per
  build), which the drawer and the Recent Searches modal read key lines with.


## Where the rules live

- `site/src/layouts/Base.astro`: the frame's layout.
- `site/src/components/shell/`: the sidebar, breadcrumb, `/next/` notice, and hover preview.
- `site/src/components/header/`: the top bar's actions.
- `site/src/lib/shell/`: their logic.
