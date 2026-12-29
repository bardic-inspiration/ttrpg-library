# Search

## Purpose

The header search field and its dropdown, Recent Searches, and the hover previews over rule and entry links. The overview is [site.md](../site.md).

## Behavior

### Search

The top bar's and landing page's search field
(`components/search/SearchBox.tsx`, logic in `site/src/lib/search/search.ts`) is a
combobox. Focusing it, by clicking or with `/` (outside an editable field) or
Ctrl/⌘ K anywhere, opens a dropdown under it; the shortcuts leave the field
again when it has focus. Below `35rem` the header dropdown spans the bar
inside its gutters. The landing dropdown stays with its own field.

- **Scope:** the current filter set. On a type's page, the entries passing the
  list's filters, its own search aside (the gallery publishes them through
  `library-view.ts`), and no rules. The header label names the type even when
  the filters leave no entries. On every other page, the page's ruleset
  (the home ruleset off every ruleset's pages): its entries in `library.json`
  (shared via `loadLibrary`) and its rules index, `data/<ruleset>/rules.json`,
  which Astro's endpoint writes (`loadRulesIndex`, fetched once per page load through `fetchFresh`). SRD
  conditions and equipment, which have no records, come from the rules index
  and open their sections on the rules pages.
- **Suggestions:** up to six (`MAX_SUGGESTIONS`) matching the field's text,
  each its name, with the matched substring underlined in gilt, and its type's
  label in its accent (or a rule's page title in the rules accent). Matching
  ignores case and accents and strips bracketed rule tags like `[Action]`. It
  ranks exact matches, then starts-with, then all query words starting name
  words, then contains; within each rank, conditions and rules come ahead of
  other entries, then shorter names first. With no text, there are none; with
  text and no match, "Nothing here matches “<query>”." shows above the list.
- **Recent Searches** ends the list, under a rule only when suggestions precede it, and opens the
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
  query and no match, "Nothing recent matches “<query>”." An empty list has no
  preview column.
- **Preview:** the selected entry's key line, name, subtitle, summary, and
  preview fragment fetched on demand.
- **Keys and pointer:** ↑ and ↓ move, wrapping at either end; Enter opens;
  Escape or Close returns focus to the originating field with suggestions
  closed. Typing, clicking or focusing it again reopens suggestions. Hovering
  selects an entry and clicking opens it. Touch screens omit the key hints.

### Rule and entry previews

A link to a rule (`a.ref-link` pointing to `/rules/<page>/#<anchor>`, or a
a rule `Chip` in a detail page's margin) opens an in-place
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
  (`role="dialog"`), moving focus into it. Close, Escape or clicking outside
  dismisses it and restores focus to the original link if still present,
  scrolling just enough to reveal it if the layout has moved it off screen.
  Hovering another link while the clicked rule loads keeps the click in control.
  A dismissed request cannot reopen the dialog. Following a nested rule link
  replaces the content and adds "← Back to <rule>". In either direction the
  dialog takes focus at the top of the new content. A rule link whose preview can't be
  shown (the rules index didn't load, or doesn't hold the rule) follows the
  link instead. Clicking an entry link follows the link normally.
- **Content and placement:** up to `26rem` wide and `min(28rem, 60vh)` high,
  placed under the link or flipped above when room is tight, clamped `12px`
  inside the viewport below the sticky header, and placed again as the page scrolls or resizes. An
  entry preview is the type's library card, without its art (key line, name, subtitle, summary,
  source), and equipment's rule preview is a card of the same arrangement: its
  category, name, group, one summary line (a weapon's damage drawn as dice, its
  properties, and its mastery), weight and cost, and source. Either card's name
  opens its page. Any other rule preview shows its page eyebrow, title, rules text
  from `rules.json` (with no link lists), and "Open in <page> →".


## Where the rules live

- `site/src/components/search/`: the search field and Recent Searches.
- `site/src/components/shell/HoverPreview.tsx`: the hover preview.
- `site/src/lib/search/`: matching and the rules index.
- `site/src/lib/shell/hover-preview.ts`: the hover preview's logic.
