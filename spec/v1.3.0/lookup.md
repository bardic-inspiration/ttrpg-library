---
issue: 532
depends: [entry-page]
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
the preview fragments ([Gallery](../../docs/site.md#gallery) "The preview pane").

### The search palette

`/` (outside a field) or Ctrl/⌘ K anywhere, or the top bar's and landing
page's search, opens the palette, and the keys close it again when it's open: a modal dialog with a scrim, a field
(`role="combobox"`, `aria-activedescendant`) and a listbox of results, and
from `56rem` a preview beside them.

- **The top bar's search** becomes a button styled as a field, "Search
  creatures, spells, items, rules…", with a `/` key hint, up to `40rem` wide
  and `2.5rem` high, shown on every page but the landing page: a type's page
  shows it too, since it searches everything and no longer repeats the list's
  name filter. Its key hint hides below `35rem`. The landing page's becomes
  the wide field-styled button ([Landing page](../../docs/site.md#landing-page))
  reading "Look up anything: “grappled”, “fireball”, “aboleth”…".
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
- **No results:** "Nothing matches “<query>”. Try a shorter word."
- **Keys:** ↑ and ↓ move, wrapping at either end, Enter opens, Escape closes
  and returns focus. Moving the pointer over a result selects it, and a click
  opens it. A rule opens at its section on its rules page; an entry, its page.
- **Look:** up to `60rem` wide, `8vh` from the top, on the sheet with a `12px`
  radius and the float shadow, over the scrim. The field row holds a search
  icon, the field in the body face at `1.25rem`, and an Esc key hint, over a
  thin rule. The results column is up to `22rem` wide with a thin rule beside
  it: group labels as small uppercase labels in the muted ink, each result its
  name in the body face and its key line or page at the right in its accent.
  The selected result is paper on ink; the matched part is underlined `2px` in
  gilt. The preview's title is in the display face at `1.7rem`. A foot on the
  raised sheet shows "↑ ↓ move", "Enter open", and "Esc close" with keyboard
  hints.
- Below `56rem` the palette has no preview; below `35rem` it fills the
  screen.

### Rule and entry previews

A link to a rule (a glossary term, condition, equipment, or property) in any
rules text, margin chip, or quick-reference chip opens the rule's preview:

- **Look:** rule links keep their underline but dotted, in the rules accent;
  entry links keep a solid underline. This adds to the underline rule
  ([Hierarchy and standards](../../docs/styling.md#hierarchy-and-standards)).
- **Hover** (fine pointers) shows the preview after a short delay (220ms for a
  rule link, 380ms for an entry link), and it stays while the pointer is over
  the link or the preview. Moving away closes it after 260ms, and so does
  scrolling. Links in the contents sidebar, the pager, the breadcrumb, list
  rows and cards, the drawer, and the palette show no hover preview.
- **Click or tap** opens it as a non-modal dialog, focus moving into it;
  Escape or a click outside closes it and returns focus to the link.
- **The preview** shows the rule's page as an eyebrow, its title, its rules
  text, and "Open in <page> →", which goes to its section. A rule link inside a
  preview replaces its content, with "← Back to <rule>".
- **Entry links** in rules text show a hover preview of the entry's key line,
  name, subtitle, and summary, with "Open page →". A click follows the link.
- **Look:** up to `26rem` wide and `min(28rem, 60vh)` high, scrolling on its
  own, on the sheet with a strong-rule border, a `9px` radius, and the float
  shadow. It opens under its link, flips above when there's no room below,
  and stays `12px` inside the viewport. Its head sticks at the top: the page
  or key line as an eyebrow, then the title in the display face at `1.35rem`
  and an entry's subtitle in italics. Its foot sticks at the bottom on the
  raised sheet: "Rules" or the entry's source at the left in the muted ink,
  and the Open link at the right. The links lists of rules text are left out
  of a preview.
- **Quick reference** on the landing page gains its description: "Hover or
  tap a rule to read it without leaving the page."

### Rules pages

A rules page keeps its content and anchors ([Rules pages](../../docs/site.md#rules-pages))
and is laid out as a reference chapter:

- **Two columns** from `56rem`: a sticky contents list (`15rem`) on the left,
  the page's sheet ([The frame](../../docs/site.md#the-frame) "Sheets") on the right. Below, the
  contents list sits above the sheet in a bordered box up to `16rem` high
  that scrolls on its own.
- **The hero** opens the sheet, as a detail page's does
  ([entry-page.md](entry-page.md) "The sheet"): "Rules" as an eyebrow in the
  rules accent, the page's title as the `h1`, "<n> sections" as its summary,
  and the accent bar on its bottom rule. The page's own "Contents" block
  leaves the sheet: the contents list replaces it.
- **Look:** each section's heading in small caps at `1.4rem` in the rules
  accent, sections separated by thin rules. The contents list is Alegreya Sans
  at `0.93rem` with a `2px` strong rule on its start edge; a hovered item takes
  the rules accent, and the current item reads bold in ink with the accent
  rule.
- **Find:** a page with more than twelve sections has a "Find in <page>…"
  field over its contents; typing hides the sections and contents items whose
  titles don't contain the text.
- **Each section's links** (its refs and back-refs, and the Homebrew links
  after them) collapse into one closed disclosure, "Links · <n>", whose
  homebrew labels read "Homebrew: <label>".
- **Copy link** on each section's heading, a link button at the heading's end
  that shows while the section is hovered or the button is focused, copies the
  section's URL; the toast says "Link to Grappled copied".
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

## Open questions

- **Conditions in the sidebar.** `dnd-5e-2024`'s conditions are both an entry
  type, listed under "More" (17, homebrew included), and a rules page, listed
  under Rules (16 sections). The prototype lists only the rules page. Should a
  type whose official entries are a rules page's primitives leave the
  chapters, with its homebrew entries reached from that rules page and its
  Extensions page? Until settled, the sidebar and the landing page's Chapters
  keep "More"; it stops no other part of this area.

## Out of scope

- Searching rules text or summaries: the palette searches names, as the
  Library does.
- Offline use.
