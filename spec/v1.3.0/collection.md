---
issue: 532
depends: [shell]
---

# The Collection

## Goal

Give a DM one place to gather entries for a session and export them. The
cart becomes the **Collection**: a bookmark on every row, card, and page adds
an entry, and one drawer lists what's collected and exports it. Export stays
where a reader always finds it, now inside the Collection rather than beside
it. It serves P11 (export fetches only what's collected) and P9.

## Current

- [Gallery](../../docs/site.md#gallery) "Cart and set actions": the cart, its
  storage, the "In cart" checkbox, and the cart menu.
- [Page header](../../docs/site.md#page-header): the cart menu and Export.
- [Controls](../../docs/export.md#controls): Export's menu and the export
  report.
- Code: `site/src/lib/cart.ts`, `components/cart/`,
  `components/export/SetActions.tsx`, `components/header/HeaderActions.tsx`.

## Design

### Naming

The reader-facing name is **Collection** everywhere: "Add to collection",
"In collection", "Collection, 3 entries". Code and storage keep `cart`: the
key stays `ttrpg-library:cart`, so readers keep what they collected.

### The bookmark

The "In cart" checkbox becomes a bookmark toggle (`aria-pressed`), named "Add
<name> to collection" or "Remove <name> from collection":

- **Rows and cards** ([library.md](library.md)): an icon button, an outlined
  bookmark when out and a filled one in the accent when in.
- **Detail pages** ([entry-page.md](entry-page.md)): the hero's primary
  button, "Add to collection", which reads "In collection" with a check when
  pressed.

Toggling adds the entry to the end of the Collection or removes it, and a
polite status says so ("Added Aboleth to your collection").

### The Collection button and drawer

The top bar's **Collection** button (`aria-haspopup="dialog"`) shows a
bookmark, the word Collection (from `56rem`), and the count. It opens the
drawer, a modal dialog from the right edge, with a scrim:

- **Head:** "Collection" and a Close button.
- **Body:** the entries grouped by type in the order the types were first
  added, each group under its `plural` and count, each entry a row with its
  name linking to its page, its key line, and a Remove button. An empty
  Collection says how to add entries.
- **Foot:** "Export <n> entries", then one button per format: Print first, then
  the `download` exporters that offer the set scope, in config order, laid out
  two per row ([Controls](../../docs/export.md#controls)). PNG shows while the
  Collection holds a card entry. Under them, **Clear collection**. The export
  status and report sit in the foot.

Remove takes an entry out at once; the drawer stays open and focus moves to
the next row's Remove, else the Close button. Escape, Close, and the scrim
close the drawer and return focus to the Collection button.

Export acts on the Collection alone, as it acts on the cart now. The cart
menu (`CartMenu.tsx`) and the header's Export button are removed.

### Adding many

A type's list adds every entry it shows at once ([library.md](library.md)
"Active filters"); each added entry goes to the end in the list's order,
skipping those already in.

## Cases

- `creature/aboleth`'s row: the bookmark adds it; the count goes up and the
  drawer lists it under Creatures.
- `class/wizard` and `creature/adult-black-dragon` both collected: PNG shows;
  exporting as PNG skips the class and reports it, as now.

## Done when

- The drawer lists, removes, clears, and exports the Collection; tests cover
  removal order and focus, and the PNG rule.
- No reader-facing text says "cart".
- A Collection saved under `ttrpg-library:cart` before the change loads
  unchanged.

## Open questions

- **Export on a detail page.** The prototype puts an Export menu in a detail
  page's hero, exporting that one entry. v1.3.0's header area decided export
  appears in one place and acts on the cart alone (#532). Should a detail page
  get its own Export again? Until settled, a detail page has none.

## Out of scope

- Several named collections, or sharing a Collection by link.
