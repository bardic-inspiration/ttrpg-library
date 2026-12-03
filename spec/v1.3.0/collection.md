---
issue: 532
depends: []
---

# The Collection

## Goal

Give a DM one place to gather entries for a session and export them. The
cart becomes the **Collection**: a bookmark on every row, card, and page adds
an entry, and one drawer lists what's collected and exports it. Export stays
where a reader always finds it, now inside the Collection rather than beside
it. It serves P11 (export fetches only what's collected) and P9.

## Current

- [The Collection](../../docs/site.md#the-collection): the Collection's
  storage, the bookmark on cards, a detail page's Collection button, the top
  bar's Collection button, and the drawer's head and body.
- [Page header](../../docs/site.md#page-header): the Collection button and
  Export.
- [Controls](../../docs/export.md#controls): Export's menu and the export
  report.
- Code: `site/src/lib/cart.ts`, `site/src/lib/collection.ts`,
  `components/cart/`, `components/export/SetActions.tsx`,
  `components/header/HeaderActions.tsx`.

## Design

### The bookmark

- **Rows** ([library.md](library.md)) take the bookmark cards have.
- **The preview pane's** is a detail page's Collection button as a secondary
  button.

### The drawer's foot

- **Foot:** "Export <n> entries", then one button per format: Print first, then
  the `download` exporters that offer the set scope, in config order, laid out
  two per row ([Controls](../../docs/export.md#controls)). PNG shows while the
  Collection holds a card entry. Under them, **Clear collection**, a link
  button. The export status and report sit in the foot.

**Look.** The foot sits on the raised sheet over a thin rule (the shared
Drawer's foot), its formats' buttons centered in their cells, Print primary
and the rest secondary.

Export acts on the Collection alone, as it acts on the cart now. The header's
Export button is removed.

### Adding many

A type's list adds every entry it shows at once ([library.md](library.md)
"Active filters"); each added entry goes to the end in the list's order,
skipping those already in, and the toast says "Added 12 entries to your
collection".

## Cases

- `creature/aboleth`'s row: the bookmark adds it; the count goes up and the
  drawer lists it under Creatures.
- `class/wizard` and `creature/adult-black-dragon` both collected: PNG shows;
  exporting as PNG skips the class and reports it, as now.

## Done when

- The drawer clears and exports the Collection; tests cover the PNG rule.

## Open questions

- **Export on a detail page.** The prototype puts an Export menu in a detail
  page's hero, between the Collection button and Copy link, exporting that one
  entry: Print ("Print-ready page or PDF"), PNG ("Stat block image"), JSON
  ("Raw entry with derived values"), and Open5e ("For Open5e-compatible
  tools"). v1.3.0's header area decided export
  appears in one place and acts on the cart alone (#532). Should a detail page
  get its own Export again? Until settled, a detail page has none.

## Out of scope

- Several named collections, or sharing a Collection by link.
