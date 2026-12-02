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

### Palette

The tokens take the prototype's values. Contrast tests cover the new pairs.

| Role | Value | Notes |
|---|---|---|
| Sheet | `#fdfbf6` | Was `#fffaf0`, which reads cream beside the prototype |
| Raised sheet | `#f5f0e5` | Bars, table headers, and feet on a sheet: the active filters bar, the drawer's foot, a preview's foot |
| Inset sheet | `#ede6d7` | Empty count badges, the type bar's track |
| Thin rule | `#e4dccd` | Between rows and around sheets |
| Strong rule | `#cdc2ad` | Under section heads and margin labels, control borders |
| Ink | `#1f1c18` | Body text |
| Secondary ink | `#554f46` | Summaries, sample names, table cells |
| Muted ink | a step darker than `#6f685c` | Counts, descriptions, second lines. The prototype's value reaches only 4.43:1 on the desk, so this must reach 4.5:1 on the desk and the sheet |
| Focus | `#2b67a8` | Focus rings on the desk and the sheet |
| Confirm | `#2f6b3a` | A pressed primary button ("In collection") |
| Homebrew spine | `#5a2f22` | A homebrew source card's spine; an official one is the binding |
| Rules accent | the condition slate, `#3b4e69` | A token of its own (`--accent-rule`) for rule links, term chips, and rules pages |

Two shadows: the **sheet shadow** (`0 1px 0 rgb(60 45 20 / .06), 0 10px 30px -18px rgb(60 45 20 / .35)`)
under sheets, tiles, cards, and the landing page's search, and the **float
shadow** (`0 18px 50px -12px rgb(30 22 10 / .38), 0 2px 6px rgb(30 22 10 / .12)`)
under popovers, the preview pane, the drawer, the palette, and the toast.
Tiles, cards, and source cards take a `6px` radius, controls `7px`, and
popovers and joined list sheets `10px`.

### Faces and text

- **Display face.** A new `--font-display` (Alegreya, weight 500, tight
  leading, `-0.01em` tracking) sets page titles (every `h1`), chapter tiles,
  source cards, list cards, and the titles of the preview pane, the palette's
  preview, rule previews, and the drawer. Small caps (`--font-heading`,
  Alegreya SC 700) stay for section heads, stat-block labels and section
  headings, rules sections, and the site name. This replaces "Alegreya SC for
  headings" in [Visual direction](../../docs/styling.md#visual-direction).
- **Title sizes** are tokens: the landing title `clamp(2.3rem, 4.5vw, 3.4rem)`;
  a list, source, or rules page title `clamp(2rem, 3.6vw, 2.75rem)`; a detail
  page's name `clamp(2.2rem, 4.6vw, 3.25rem)`.
- **Body text** is `1.0625rem` on screen, at a line height of 1.5.
- **Eyebrow:** a small label above a title: Alegreya Sans 700 at `0.8rem`,
  uppercase, tracked `0.09em`, in the element's accent or the muted ink. A
  type page's chapter group, a detail page's type and key line, and a
  preview's key line use it.
- **Numbers** in counts, tables, and stats are tabular.

### Links

The underline rule ([Hierarchy and standards](../../docs/styling.md#hierarchy-and-standards)
"Underlines") changes:

- **Links in running text** (rules text, lore, summaries) read in the text's
  own color, underlined in the entry's accent at 60% (the rules accent,
  dotted, for rule links, as decided). Hovered, a link takes the accent and a
  faint tint of it behind.
- **Entry rows, tiles, cards, chips, breadcrumbs, and navs** read in ink, not
  the link red, and underline only on hover and focus. A row's name
  underlines in its type's accent.

### Shared components

New patterns, each one component in `components/shared/` and shown in
`/styleguide/`:

- **Section head** (`SectionHead`): a small-caps `h2` (`1.35rem`), a muted
  description beside it ("1,530 entries and 279 rules"), an optional action
  link at the far end ("Browse in the Library →"), and a strong rule under
  all of them. The landing page, source pages, and the drawer use it.
- **Entry row** (`EntryRow`): one link per entry or rule. Its name in the body
  face at weight 500, ellipsized; its key line ("Key line") at the right in
  the type's accent, in Alegreya Sans at `0.82rem`; and an optional second
  line in the muted ink ("SRD 5.2", or "Uncollected homebrew ·
  bardic-inspiration": a homebrew source adds its author). Rows sit in a list
  with a thin rule under each, and a list of rows flows in as many columns as
  fit at a `19rem` minimum with a `2rem` gap. Recently added, the landing
  page's Rules section, source pages, the margin, and the drawer use it.
- **Status tag** (`StatusTag`): "Official" or "Homebrew" in Alegreya Sans 700
  at `0.72rem`, uppercase and tracked, in the status color on its tint, with a
  `3px` radius. It replaces the pill badge on source cards and source pages.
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

### Key line

A short line per entry that names its key stats, used in entry rows, on
cards ([library.md](library.md) "Cards"), in previews, the margin, and search
results. Each type's is a sentence in the ruleset's phrase book,
`keyLine.<type>`, with facet slots read through the facets' formats
([Wording](../../docs/site.md#wording)):

| Type | Key line |
|---|---|
| creature | "CR 14 · Dragon" |
| spell | "Level 2 Evocation", or "Evocation cantrip" at level 0 |
| item | "Rare armor" |
| equipment | "Adventuring Gear · 25 gp" |
| feat | "General feat" |
| subclass | "Fighter subclass" |
| class | "d6 hit die" |
| encounter | "1,250 XP" |
| module | "Levels 5–7" |
| character | "Wizard 6" |

A type without one, or whose facets are missing, reads as its label. A
primitive with a card reads as its type's label ("Condition").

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

### Source pages

[Source pages](../../docs/site.md#source-pages), restyled:

- **The head:** the status tag, the name as the `h1` in the display face at
  the page size, the "by …" line in Alegreya Sans in the muted ink, the type
  bar (up to `30rem` wide), and the counts in words.
- **Each type** is a section on the desk, not a boxed sheet: a section head
  with its `plural` in the type's accent, its count as the description, and
  **Browse in the Library →** as its action; then its first twelve entries and
  carded primitives by name as entry rows with their key lines and no second
  line; then, when the type has more than twelve, **See all <n>**, a link to
  the same place as Browse.

### Motion

Under `prefers-reduced-motion: reduce`, every transition and animation the
site adds is instant.

## Cases

- `creature/aboleth` on the SRD 5.2 source page: a row reading "Aboleth" and
  "CR 10 · Aberration" in the creature accent, under Creatures' section head
  with "329" and Browse in the Library; See all 329 under the twelve rows.
- `character/aldric-marrowquill` in Recently added: "Wizard 6" as its key
  line, and "Uncollected homebrew · bardic-inspiration" under its name.
- `encounter/forbidden-words` in Recently added: "2,800 XP".
- `spell/acid-arrow` as a row: "Level 2 Evocation" in the spell accent.
- The landing page at 1440px: the three source cards in one row, the official
  one with a binding spine reading "Official", the homebrew ones brown; the
  three Quick reference groups side by side.
- A source page at 390px: rows in one column, the section head's Browse link
  on the head's row, wrapping under it when it doesn't fit.

## Done when

- The new tokens are in place, and `tests/site/` checks the muted ink, the
  focus color, and the status tags at 4.5:1 on their grounds.
- The section head, entry row, status tag, term chip, toast, keyboard hint,
  and Ghost button are shared components shown in `/styleguide/`, and the
  shared-components test covers them.
- Every type in the table has its `keyLine` in the phrase book; a test checks
  each table example against its entry.
- The hierarchy test checks the display face on every `h1` and the new
  underline rule.
- The landing page, source pages, and breadcrumbs render as designed at 390,
  820, and 1440px, and `npm run a11y` passes on them.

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
