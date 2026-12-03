---
issue: 532
depends: []
---

# Type lists

## Goal

Make browsing fast and scannable. Each type gets its own list page: a dense,
sortable table whose columns are the stats a DM compares (CR, type, AC, and
HP for creatures; level, school, and concentration for spells), with filters
as a row of buttons above it and a preview pane that shows an entry's full
stat block without leaving the list. Visual types open as cards. It serves
P4 (columns and filters are registry data) and P11.

## Current

- [Gallery](../../docs/site.md#gallery): each type's list page, with its head,
  toolbar, filter popovers, active filters bar, table, cards, and the no-JS
  table.
- [Type registry](../../docs/site.md#type-registry): `facets`, `filters` and
  their `presets`, `columns`, `view`, `defaultSort`.
- [Shared components](../../docs/styling.md#shared-components): the controls,
  the popover, and the card link.
- [The Collection](../../docs/site.md#the-collection): the bookmark on rows
  and cards, a detail page's Collection button, and the drawer.
- Code: `site/src/components/gallery/`, `site/src/lib/gallery/`,
  `pages/[ruleset]/[type]/index.astro`.

## Design

### The preview pane

Clicking a row or card outside its links, or pressing Enter on a focused row,
opens the entry in the preview pane:

- **From `69rem`:** a pane beside the results, sticky under the top bar,
  scrolling on its own. The results narrow beside it, hiding columns by
  priority.
- **Below `69rem`:** a sheet over the lower part of the screen, with a scrim.
- **Below `40rem`:** a row opens the entry's page instead.

The pane holds the entry's key line, name, subtitle, its source band
([Shared components](../../docs/styling.md#shared-components) "Source band"), **Open page** and the Collection
button (a detail page's, [The Collection](../../docs/site.md#the-collection),
as a secondary button), then its summary in italics in the muted ink, its stat block from its
preview fragment, and a foot line with its source, "by <author>" for
homebrew, and "Esc closes".

**Look.** Beside the results the pane is `22rem` to `34rem` wide, on the sheet
with a thin-rule border, a `10px` radius, and the float shadow, and holds its
own scrolling. Its head sticks at its top: the key line as an eyebrow in the
type's accent with a Ghost Close button at the right, the name in the display
face at `1.65rem`, the subtitle in italics, the source band, and the two
buttons as small secondary buttons (Open page with an external-link icon).
The foot is on the raised sheet in Alegreya Sans at `0.78rem`. As a sheet below
`69rem`, it rises from the bottom to `10vh` from the top, with a `14px` radius
on its top corners.

**Preview fragments.** The build emits each entry's template in `screen` mode
as bare markup, without its name header, at
`preview/<ruleset>/<type>/<id>/`, as it emits print fragments
([Print](../../docs/export.md#print) "Print fragments"). A primitive with a
card has one too. The pane fetches only the fragment it shows (P11). The selected row is marked (`aria-selected`) with the type's
accent. Escape or Close closes it and returns focus to the row.

### Keyboard

Rows and cards are focusable. ↑ and ↓ move between them, and the open preview
follows. Enter or Space opens the preview, and again on the same row opens the
page. A double click opens the page.

### Opening an entry

Following an entry's name from a list, or Open page, hands the list's results
to the detail page as its set ([entry-page.md](entry-page.md) "The set").
The list saves its own query for the type in session storage, so a detail
page opened from elsewhere can use the type's current filters.

## Done when

- The build emits a preview fragment for every entry and every primitive with
  a card; a test checks them against the library.
- Tests cover the keyboard movement.
- `npm run a11y` passes on a list with the preview open.

## Out of scope

- Searching rules text or summaries from a list: search stays a filter on names
  ([Gallery](../../docs/site.md#gallery) "Search").
- Saved views beyond the URL and the session's filters.
