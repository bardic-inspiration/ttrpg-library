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
take the display face: list cards, and the titles of the preview pane, the
palette's preview, rule previews, and the drawer, each in its area.

### Shared components

New patterns, each one component in `components/shared/` and shown in
`/styleguide/`. The section head, entry row, status tag, source band, term
chip, and Ghost button are built
([Shared components](../../docs/styling.md#shared-components)); the drawer
still takes the section head and entry rows, and the margin's rules the term
chip.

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
  green. The Ghost variant takes the same shape. A **count
  badge** on a button is white on the accent red, tabular, and muted (inset
  sheet, muted ink) at zero.

### Motion

Under `prefers-reduced-motion: reduce`, every transition and animation the
site adds is instant.

## Done when

- The toast and keyboard hint are shared components shown in `/styleguide/`,
  and the shared-components test covers them.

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
