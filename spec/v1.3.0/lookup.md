---
issue: 532
depends: [library, entry-page]
---

# Lookup at the table

## Goal

Make looking something up mid-session take one keystroke and no page change.
A search palette finds any entry or rule by name and shows it beside the
results; a rule named in any text opens its definition in place; rules pages
read as reference chapters with a contents list that narrows as you type. It
serves P11: previews fetch only what the reader opens.

## Current

- [Page header](../../docs/site.md#page-header): search as a form that opens
  the Library.
- [Gallery](../../docs/site.md#gallery) "Search": names only.
- [Rules pages](../../docs/site.md#rules-pages): sections, contents, and
  their links.
- [Hierarchy and standards](../../docs/styling.md#hierarchy-and-standards)
  "Underlines".
- Code: `components/rules/`, `site/src/lib/rules.ts`, `lib/refs.ts`.

## Design

### The rules index

The build emits `data/<ruleset>/rules.json`: for each primitive, group, and
titled prose section on a rules page, its anchor id, page, page title, title,
and its rules text as markup without its link lists. The palette and rule
previews fetch it once per page load, when first needed. Entry previews use
the preview fragments ([library.md](library.md) "The preview pane").

### The search palette

`/` (outside a field) or Ctrl/⌘ K anywhere, or the top bar's and landing
page's search, opens the palette: a modal dialog with a scrim, a field
(`role="combobox"`, `aria-activedescendant`) and a listbox of results, and
from `56rem` a preview beside them.

- **The top bar's search** becomes a button styled as a field, "Search
  creatures, spells, items, rules…", with a `/` key hint; the landing page's
  becomes a wide field-styled button with example queries as its placeholder.
  Without JavaScript, both stay the
  search forms they are now ([Page header](../../docs/site.md#page-header),
  [Landing page](../../docs/site.md#landing-page)).
- **What it searches:** names of every entry in `library.json` and every
  rules-index item, ignoring case and accents, as the Library's search does.
- **Ranking:** an exact name, then a name that starts with the query, then one
  whose words each start with one of the query's words, then one that contains
  it; shorter names first within each, conditions and rules a step ahead of
  entries at the same rank. Only matches rank.
- **Groups:** results group by type (`plural`) or "Rules", the groups in the
  order of their best result, up to six per group.
- **Each result** shows its name, the matched part underlined, and its key line
  or, for a rule, its page ("Glossary").
- **Empty query:** Recently viewed (the last eight detail pages, in local
  storage), then Conditions.
- **Preview:** the selected result's rule text from the rules index, or the
  entry's key line, name, subtitle, summary, and preview fragment.
- **Keys:** ↑ and ↓ move, Enter opens, Escape closes and returns focus. A rule
  opens at its section on its rules page; an entry, its page.
- On phones the palette fills the screen and has no preview.

### Rule and entry previews

A link to a rule (a glossary term, condition, equipment, or property) in any
rules text, margin chip, or quick-reference chip opens the rule's preview:

- **Look:** rule links keep their underline but dotted, in the rules accent;
  entry links keep a solid underline. This adds to the underline rule
  ([Hierarchy and standards](../../docs/styling.md#hierarchy-and-standards)).
- **Hover** (fine pointers) shows the preview after a short delay, and it
  stays while the pointer is over the link or the preview. Moving away closes
  it.
- **Click or tap** opens it as a non-modal dialog, focus moving into it;
  Escape or a click outside closes it and returns focus to the link.
- **The preview** shows the rule's page as an eyebrow, its title, its rules
  text, and "Open in <page> →", which goes to its section. A rule link inside a
  preview replaces its content, with "← Back to <rule>".
- **Entry links** in rules text show a hover preview of the entry's key line,
  name, subtitle, and summary, with "Open page →". A click follows the link.

### Rules pages

A rules page keeps its content and anchors ([Rules pages](../../docs/site.md#rules-pages))
and is laid out as a reference chapter:

- **Two columns** from `56rem`: a sticky contents list on the left, the page's
  sheet (`--color-sheet`, with a thin border and a soft shadow, on the desk) on
  the right. Below, the contents list sits above the sheet in a box
  that scrolls on its own.
- **Find:** a page with more than twelve sections has a "Find in <page>…"
  field over its contents; typing hides the sections and contents items whose
  titles don't contain the text.
- **Each section's links** (its refs and back-refs, and the Homebrew links
  after them) collapse into one closed disclosure, "Links · <n>", whose
  homebrew labels read "Homebrew: <label>".
- **Copy link** on each section's heading copies the section's URL.
- **Arriving at a section**, by its anchor or Open in, scrolls it under the top
  bar and marks it briefly with a gilt flash (none under reduced motion); its
  contents item reads current.

## Cases

- `spell/fireball` in the palette: typing "fireb" lists it first under Spells,
  with its preview fragment beside it.
- Typing "grap": the Grappled condition first, then Grappling under Rules,
  then the Grappler feat; nothing unrelated is listed.
- `creature/adult-black-dragon`: hovering "Disadvantage" in Cloud of Insects
  shows its glossary text; "D20 Test" inside the preview replaces it, with Back.
- `condition/fading`, a homebrew condition, is found by the palette and opens
  its page.

## Done when

- The build emits the rules index for every rules page; a test checks it
  against the rules data.
- Unit tests cover the palette's ranking and grouping, including the "grap"
  case.
- Tests check rule links render with their anchor and page, and that rules
  index text holds no link lists.
- `npm run a11y` passes on a rules page with Find in use and on a page with a
  rule preview open.

## Out of scope

- Searching rules text or summaries: the palette searches names, as the
  Library does.
- Offline use.
