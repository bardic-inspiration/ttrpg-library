---
issue: 532
depends: []
---

# The sourcebook look

## Goal

Make the site look like the prototype. The frame, the landing page, and the
source pages are built, but in a plainer style than the prototype shows:
small caps on every title, red underlined links in every list, boxed
sections, and a cream sheet. This area restyles them, and sets the standards
and shared components every later area builds with: a display face for
titles, entry rows with key lines, section heads, status tags, and a toast.
It serves P9 and the owner's direction for a polished sourcebook (#532).

## Current

- [Palette](../../docs/styling.md#palette), [Visual direction](../../docs/styling.md#visual-direction),
  [Hierarchy and standards](../../docs/styling.md#hierarchy-and-standards), and
  [Shared components](../../docs/styling.md#shared-components): the tokens,
  faces, heading roles, underline rule, buttons, and source band.
- [The frame](../../docs/site.md#the-frame), [Breadcrumbs](../../docs/site.md#breadcrumbs),
  [Landing page](../../docs/site.md#landing-page), and
  [Source pages](../../docs/site.md#source-pages).
- Code: `site/src/styles/tokens/`, `site/src/styles/base.css`,
  `components/shared/`, `components/shell/`, `components/landing/`,
  `components/source/`.

## Design

### Faces and text

The display face, title sizes, body text, eyebrow, and tabular counts are
built ([Visual direction](../../docs/styling.md#visual-direction)). Still to
take the display face: chapter tiles, source cards, list cards, and the
titles of the preview pane, the palette's preview, rule previews, and the
drawer, each in its area.

### Shared components

New patterns, each one component in `components/shared/` and shown in
`/styleguide/`. The section head, entry row, and status tag are built
([Shared components](../../docs/styling.md#shared-components)); the landing
page and the drawer still take the section head and entry rows, and the
source cards the status tag.

- **Source band** ([Shared components](../../docs/styling.md#shared-components)
  "Source band"): a thin border all round in a mid tint of its status color
  (`#cddfd1` official, `#e5cdae` homebrew) with a `7px` radius, in place of the
  rule on its start edge; its badge is a status tag in white on the solid
  status color; the source's name bold in ink, then "by …" in the status
  color. It sizes to its content, never wider than its column.
- **Term chip:** a link to a rule as a pill: Alegreya Sans at `0.93rem` on the
  sheet, with a strong-rule border; hovered, its border and text take the
  rules accent. Quick reference and the margin's rules use it.
- **Toast** (`Toast`, with `showToast(message)` in `site/src/lib/toast.ts`):
  one `role="status"` region, polite, fixed at the bottom center above the
  safe area, in paper on ink with the float shadow. A message shows for 2.6
  seconds and fades and rises in (no motion under reduced motion); a new
  message replaces the shown one. It confirms what a reader did: collecting,
  copying a link, resetting filters.
- **Keyboard hint** (`Kbd`): a key as Alegreya Sans at `0.78em`, with a
  strong-rule border, a `2px` bottom border, and a `4px` radius.
- **Buttons** take the prototype's shape: `2.4rem` high, a `7px` radius,
  Alegreya Sans at `0.95rem` weight 500, an icon before the label. **Primary**
  is paper on ink, and when pressed (`aria-pressed`) paper on the confirm
  green. A new **Ghost** variant has no border or ground until hovered: the
  menu button, Close buttons, Copy link, and the sort direction. A **count
  badge** on a button is white on the accent red, tabular, and muted (inset
  sheet, muted ink) at zero.

### The frame

- **The top bar** is the sheet at 94% over the page, blurred behind, with a
  thin rule under it, padded to the safe areas. The menu button is a Ghost
  icon button.
- **Breadcrumbs** ([Breadcrumbs](../../docs/site.md#breadcrumbs)) read in
  Alegreya Sans at `0.92rem` in the muted ink, links in it too, with a `/` in
  the strong rule's color between items, in place of the `›`. Assistive
  technology still skips it.
- **Sheets** (lists, detail pages, rules pages) are the sheet color with a
  thin-rule border, a `4px` radius, and the sheet shadow.

### The landing page

[Landing page](../../docs/site.md#landing-page), restyled:

1. **The hero:** "TTRPG Library" in the display face at the landing size; the
   ruleset line under it in Alegreya Sans at `1.15rem`, tracked `0.02em`, in
   the muted ink; and the search, a field `3.1rem` high and up to `34rem` wide
   with the sheet shadow and a search icon, then space before the sections.
2. **Each section** opens with a section head. Chapters reads "<n> entries
   and <m> rules": every entry of a registered type, and the sum of the rules
   pages' section counts. Sources reads "Official rules and homebrew,
   published as packages by their authors." Quick reference and Rules have
   none; [lookup.md](lookup.md) gives Quick reference one.
3. **Quick reference:** its groups side by side as columns, as many as fit at
   a `17rem` minimum, each under its label as a muted eyebrow; its rules as
   term chips.
4. **Chapter tiles:** each group's label as a muted eyebrow over a grid of
   tiles at a `15rem` minimum. A tile is a sheet with a thin-rule border, the
   `6px` radius, and the sheet shadow, with no accent rule. Its first row holds
   its `plural` in the display face at `1.45rem` in the type's accent and its
   count at the right in the muted ink; under them, its three sample names in
   the secondary ink, ending with "…". Hovered, its border takes the accent and
   it rises `1px` (no motion under reduced motion).
5. **Rules:** the rules pages as entry rows, each with its count of sections
   as its key line ("142 sections") in the rules accent.
6. **Source cards:** a grid at a `20rem` minimum. A card is a sheet in two
   columns: a `3.2rem` **spine** (the binding for an official source, the
   homebrew spine for a homebrew one) holding the status word, "Official" or
   "Homebrew", set vertically from bottom to top in gilt small caps, tracked,
   and hidden from assistive technology; and the **body**: its status tag, its
   name in the display face at `1.3rem`, "by <author> · <n> entries" in
   Alegreya Sans in the muted ink, the type bar, and the counts in words at
   `0.85rem` in the muted ink. Hovered, its border darkens.
7. **Recently added:** entry rows with their key lines and source lines, in
   columns.

### Motion

Under `prefers-reduced-motion: reduce`, every transition and animation the
site adds is instant.

## Cases

- `character/aldric-marrowquill` in Recently added: "Wizard 6" as its key
  line, and "Uncollected homebrew · bardic-inspiration" under its name.
- `encounter/forbidden-words` in Recently added: "2,800 XP".
- The landing page at 1440px: the three source cards in one row, the official
  one with a binding spine reading "Official", the homebrew ones brown; the
  three Quick reference groups side by side.

## Done when

- The term chip, toast, keyboard hint, and Ghost button are shared components
  shown in `/styleguide/`, and the shared-components test covers them.
- The landing page and breadcrumbs render as designed at 390, 820, and
  1440px, and `npm run a11y` passes on them.

## Open questions

- **Conditions in the sidebar.** `dnd-5e-2024`'s conditions are both an entry
  type, listed under "More" (17, homebrew included), and a rules page, listed
  under Rules (16 sections). The prototype lists only the rules page. Should a
  type whose official entries are a rules page's primitives leave the
  chapters, with its homebrew entries reached from that rules page and its
  Extensions page? Until settled, the sidebar and the landing page's Chapters
  keep "More".

## Out of scope

- Type pages, detail pages, and rules pages: [library.md](library.md),
  [entry-page.md](entry-page.md), and [lookup.md](lookup.md) restyle them.
- A dark theme: the site keeps one palette
  ([Palette](../../docs/styling.md#palette)).
