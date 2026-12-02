---
issue: 532
depends: [collection]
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

- [Gallery](../../docs/site.md#gallery): one Library island over a ruleset,
  the Type dropdown, the sidebar menu, cards, filters, sort, search, and URL
  state.
- [Type registry](../../docs/site.md#type-registry): `facets`, `cardFields`,
  `filters`, `defaultSort`.
- [Shared components](../../docs/styling.md#shared-components): the controls
  and the card link.
- Code: `site/src/components/gallery/`, `site/src/lib/gallery/`,
  `pages/[ruleset]/[type]/index.astro`.

## Design

### The page

`/<ruleset>/<type>/` is the type's list: one Preact island over the type's
records in `library.json`. Its parts, top to bottom:

1. **The head:** the chapter group as an eyebrow, the type's `plural` as the
   `h1`, and a count line: "475 creatures from 3 sources" unfiltered, "42 of 475
   creatures" filtered, in a polite live region. At its right, a **Table |
   Cards** switch (two `aria-pressed` buttons).
2. **The toolbar**, sticky under the top bar: a name field ("Filter creatures
   by name"), the filter buttons ("Filters" below), and **Sort**, a select of
   the sort choices with a button that reverses the direction.
3. **The active filters bar** ("Active filters" below).
4. **The results**: the table or the cards, with the preview pane beside them
   when open.

The Library's menu, its Type dropdown, and its Filters and Rules buttons are
removed: types and rules are in the contents sidebar
([Contents sidebar](../../docs/site.md#contents-sidebar)). The page has a
visible `h1`, under the breadcrumb ([Breadcrumbs](../../docs/site.md#breadcrumbs)).
The toolbar and results sit on a sheet (`--color-sheet`) with a thin border
and a soft shadow, on the desk, and the head's eyebrow reads the type's
accent.

Without JavaScript, the page renders the table of the type's entries, every
source, each marked by its source, in the type's `defaultSort`, each name
linking to its page; the filters, Sort, preview, and Collection need
JavaScript.

### Registry

Each type gains two optional keys in `config/types.json`:

| Key | Purpose |
|---|---|
| `columns` | The table's columns after the name, in order: each `{ "path": …, "label"?: …, "priority"?: 1 \| 2 }`, a facet path or `"flags"` (the type's boolean facets as lettered badges). `priority` 2 columns hide first as the table narrows, then priority 1; a column without one never hides. |
| `view` | `"table"` or `"cards"`: the layout the list opens in. Default `"table"`. |

`dnd-5e-2024`'s columns:

| Type | Columns | View |
|---|---|---|
| creature | CR, Type, Size (1), AC (1), HP (1) | table |
| spell | Level, School, Casting (1), C · R flags (1), Classes (1) | table |
| item | Rarity, Category (2), Attunement (1) | table |
| equipment | Group, Cost, Damage (1), Mastery (1) | table |
| feat | Category, Level (1), Repeatable (1) | table |
| subclass | Class | table |
| character | Class, Level, Species (1), Background (1) | table |
| background | Abilities, Feat (1) | cards |
| class | Hit die, Primary ability (1) | cards |
| species | Size, Speed (1) | cards |
| encounter | XP, Creatures (1) | cards |
| map | Scale | cards |
| module | Levels, Length (1) | cards |
| condition | (none) | cards |

A column's path must be one of the type's `facets`; a test checks it.

### The table

One row per entry. The columns: a bookmark ([collection.md](collection.md)),
**Name**, the type's `columns`, then **Source**.

- **Name** is the entry's name, linking to its page, with its subtitle line
  (the stat block's header subtitle: "Huge Dragon (Chromatic), Chaotic Evil")
  under it in small muted text.
- **Cells** read facet values as cards do now ([Type registry](../../docs/site.md#type-registry)
  formats, vocabularies, and ref names). A rarity reads as a colored dot and
  its label, numbers are tabular and right-aligned, a missing value is a dash,
  and the first column after Name is bold.
- **Source** is the source's name, ellipsized with its full name as a title. A
  homebrew entry's starts with a small "HB" tag, read as "Homebrew".
- **The header row** sticks under the toolbar. Each column but the flags is a
  button that sorts by it, ascending, and again descending; the sorted column
  carries `aria-sort`.
- **Narrow tables** hide priority 2 columns, then priority 1 and Source, by
  container width, so the table never scrolls sideways; the subtitle line
  ellipsizes.

The type badge and the official star are gone from rows and cards: a list
holds one type, and the source column and tags carry official and homebrew.

### Cards

The cards view keeps a card per entry in a grid of up to four columns. A card
shows: its key line as an eyebrow and its bookmark on one row; a map's
diagram thumbnail; its name, linking to its page; its subtitle when it says
more than the type's label; its summary, up to three lines; and a footer with
its source, a "Homebrew" tag and the author for homebrew. Clicking a card
outside its links opens the preview, as a row does.

**Key line.** A short line per entry that names its key stats, used on
cards, in the sidebar's lists, the landing page's Recently added (in place of
the type's label it shows now), a source page's entry lists
([Source pages](../../docs/site.md#source-pages), after each name), the
margin, and search results.
Each type's is a sentence in the ruleset's phrase book, `keyLine.<type>`, with
facet slots read through the facets' formats
([Wording](../../docs/site.md#wording)): "CR 14 · Dragon", "Level 2
Evocation", "Evocation cantrip", "Rare armor", "Adventuring Gear · 25 gp",
"General feat", "Fighter subclass", "1,250 XP", "Levels 5–7", "d6 hit die". A
type without one reads as its label.

### Filters

The toolbar's filter buttons, in order: **Source**, then the type's registry
`filters`. Each shows its label, a count of chosen values when it has any, and
takes the type's accent while active. The filters keep their meaning, matching,
counts, and URL form ([Gallery](../../docs/site.md#gallery) "Filters", "URL
state"); only their controls move.

- **A toggle** filter is a pressed button in the toolbar itself (Concentration,
  Ritual, Requires attunement, Cursed, Repeatable).
- **Every other filter** is a button (`aria-expanded`) that opens a popover
  (a non-modal dialog named for the filter) below it, holding its control:
  - **chips**: the values as chips with their counts;
  - **checkboxes**: the values as checkboxes with counts, with a "Find…" field
    above them when there are more than eight;
  - **combobox**: as checkboxes, always with the Find field, replacing the
    `<datalist>` field;
  - **range**: Min and Max inputs, placeholders showing the type's bounds, and
    the filter's `presets` as chips when it has any: a range filter gains an
    optional `presets` key, a list of `[min, max]` pairs (creature CR: 0–1, 2–4,
    5–10, 11–16, 17+).
  - **Source**: the Sources controls as now (Official; Homebrew with its
    Source and Author values under it), with their counts.

  Values with no matches show dimmed. Changing a value applies at once and
  keeps the popover open. Escape or a click outside closes it and returns
  focus to its button.
- **Defaults stay**: a fresh list shows official entries only, and Clear all
  returns to that, keeping the type.

### Active filters

A bar under the toolbar. With filters active, it reads "Showing", then one
chip per active value ("Undead ×", "CR 5–10 ×", "“drag” ×", "Source: Bardic's
Compendium ×"), each removing its value, then **Clear all**. While filters
narrow the results to 150 entries or fewer, **Add <n> to collection** sits at
its end ([collection.md](collection.md) "Adding many"). With no filters active
beyond the default, the bar holds a short hint: "Click a row to preview it.
Open the name for the full page." On phones it hides when it holds only the
hint.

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
button, then its stat block from its preview fragment, and a foot line with
its source and "Esc closes".

**Preview fragments.** The build emits each entry's template in `screen` mode
as bare markup, without its name header, at
`preview/<ruleset>/<type>/<id>/`, as it emits print fragments
([Print](../../docs/export.md#print) "Print fragments"). A primitive with a
card has one too. The pane fetches only the fragment it shows (P11). The selected row is marked (`aria-selected`) with the type's
accent. Escape or Close closes it and returns focus to the row.

### Keyboard

Rows and cards are focusable. ↑ and ↓ move between them, and the open preview
follows. Enter opens the preview, and Enter again on the same row opens the
page. A double click opens the page.

### Opening an entry

Following an entry's name from a list, or Open page, hands the list's results
to the detail page as its set ([entry-page.md](entry-page.md) "The set").
The list saves its own query for the type in session storage, so a detail
page opened from elsewhere can use the type's current filters.

## Cases

- `creature/aboleth` in the creature table: CR 10, Aberration, Large, AC 17,
  HP 150, SRD 5.2.
- `creature/scree-pika`: on a fresh creature list it isn't shown (official
  only); with Homebrew checked it shows with the HB tag.
- `spell/acid-arrow`: Level 2, Evocation, Action, no flags, Wizard.
- `item/flame-tongue`: its rarity cell reads as a dot and label.
- `map/greencheck-tavern`: the map list opens as cards, showing its diagram.
- Creature CR presets: choosing 5–10 shows the creatures from CR 5 to 10.

## Done when

- `/<ruleset>/<type>/` renders the table or cards for every type, with the
  registry's columns and view; a test checks every `columns` path and every
  `presets` pair.
- Tests cover sorting by column, the active filter chips, Add to collection's
  limit and order, and the keyboard movement.
- The page renders its table without JavaScript.
- The build emits a preview fragment for every entry and every primitive with
  a card; a test checks them against the library.
- `npm run a11y` passes on a list with a filter open and the preview open.

## Out of scope

- Searching rules text or summaries from a list: search stays a filter on names
  ([Gallery](../../docs/site.md#gallery) "Search").
- Saved views beyond the URL and the session's filters.
