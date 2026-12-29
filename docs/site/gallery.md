# Gallery

## Purpose

The page that lists a type's entries, called the Library in the interface: filters, table and cards, the preview pane, and the key lines on each card. The overview is [site.md](../site.md).

## Behavior

### Gallery

**One gallery per type.** Each type's page, `/<ruleset>/<type>/`, is one
Preact island (`site/src/components/gallery/`, logic in
`site/src/lib/gallery/`), the ruleset's Library, fixed to that type: it shows
the type's entries alone, with no Type dropdown, since the contents sidebar
changes type, and it opens on the type's registry `defaultSort`
(`typeConfig` in `site/src/lib/gallery/state.ts`). Its filters and sorts are
the ruleset's part of the registry (`rulesetRegistry` in
`site/src/lib/gallery/library-url.ts`), so content never mixes between
rulesets. The ruleset stays part of the view's filter state (`f.ruleset`, see
"Filters"), set by old links rather than in the filters. The style guide's
gallery, over every ruleset's fixtures, isn't fixed to a type and keeps the
Type dropdown. The Collection is one across rulesets
([The Collection](collection.md#the-collection)).

**Loading.** The island fetches `library.json` once per page load, revalidated
([Fresh data](../site.md#fresh-data)), and filters it in memory; the Collection reads every
ruleset's records from it. Each entry's subtitle comes from the build as an
island prop (`entrySubtitle` in `site/src/rulesets/dnd-5e-2024/lib/subtitle.ts`), and so does its
source band for the preview pane (`entrySource` in
`site/src/lib/shell/sidebar-load.ts`), since `library.json` holds neither. Until it
arrives, the list announces loading and shows its hero over blank blocks in
the shape of the toolbar and rows. The placeholder reserves the active bar on
phones when the incoming URL narrows the list. The first results already
reflect its filters, search and sort. Without JavaScript, the page shows the table
of the type's entries from every source, in its `defaultSort`, each name
linking to its page, or a primitive's to its rules page section; the filters,
Sort, and Collection need JavaScript.

**The page.** A type's page scrolls as a page, in the frame
([The frame](shell.md#the-frame)). Top to bottom (`pages/[ruleset]/[type]/index.astro`,
`components/gallery/Gallery.tsx`):

1. **The hero**, a `tool` [PageHero](components.md#component-reference): the chapter that holds the type
   ([Contents sidebar](shell.md#contents-sidebar)) as an eyebrow in the type's accent,
   the type's `plural` as the `h1`, and under it a
   count line in a polite live region:
   "475 creatures from 3 sources" while the list shows every entry of the
   type, "42 of 475 creatures" while it shows fewer (`countLine` in
   `site/src/lib/gallery/list.ts`). The total counts every entry of the type,
   from every source, and the sources are counted as the Source column names
   them. Its corner holds a **Table | Cards** switch, the shared segmented
   control ([Components](components.md#component-reference)), and, for a type whose registry entry has a
   `form`, a primary **Create** button, linking to its [create page](create.md#entry-points), and at its foot, in the cards view of a type with an ability strip, the strip's legend. The list opens
   in the reader's last choice of view, which holds site-wide in local storage, or
   in the type's registry `view` before any choice; the switch isn't kept in
   the URL. The build draws the hero, before the library loads.
2. **The toolbar**, the hero's foot, sticky under the top bar: the name field, a search field
   (`role="search"`, placeholder "Filter creatures by name") with a search
   icon, **Sort**, a popover of radios for the
   sort choices with a bordered icon button that reverses the direction ("Sort"
   below), and the filter buttons ("Filters" below) in a row of their own.
   At every width the row scrolls sideways to reveal more filters. The filter
   row, chip row and Sort menu fade only the edges with more options beyond
   them where scroll timelines are available.
3. **The active filters bar** ("Active filters" below).
4. **The results:** the table or the cards, with the preview pane beside them
   from `69rem` ("The preview pane"). The hero, toolbar, and bar stay across
   the full width, so opening a preview, filtering, or switching view doesn't
   move the results.

The hero, the toolbar, the active filters bar, and the table are one joined sheet: the
hero with a radius at its top, the bar on the raised sheet, and the results
with a radius at its bottom and the sheet shadow. In the cards view the
results drop the sheet, and the cards sit on the desk. The Collection button
sits in the top bar ([Page header](shell.md#page-header)), and the ruleset's types and
rules pages in the contents sidebar ([Contents sidebar](shell.md#contents-sidebar)).

**Phones (below `40rem`).** Name, Sort, direction and the Table | Cards icons
share the first sticky row. The second holds the filters. The active bar
collapses when empty. A tap on a row or card opens the entry's page directly.
The breakpoints and toolbar sizes live in `tokens/components.css`
([styling.md](../styling.md#tokens)).

**The table** (`components/shared/DataTable.tsx`, layout `list`). One row per entry. Its
columns: the bookmark ([The Collection](collection.md#the-collection)), **Name**, the
type's registry `columns`, **Rating** for a type with a homebrew entry
([Lists](reviews.md#lists)), then **Source**.

- **Name** is the row's header cell: the entry's name, linking to its page,
  in the body face, with its subtitle under it in small muted text, the line
  its stat block's header shows ("Large Aberration, Lawful Evil"; a spell's
  "Level 2 Evocation (Wizard)"). A template whose header names only the type
  reads the type's label; one with no subtitle of its own (an encounter's, a
  module's) reads the summary. A long subtitle ellipsizes and keeps the full
  text as its title. Equipment shows its full group name in the Group cell
  alone, even when the filter tree uses a shorter name under a parent.
- **Cells** read facet values as the type's filters do (formats,
  vocabularies and ref names in `cell` in `list.ts`). A numeric column aligns
  its tabular numbers, missing values and header to the right. A rarity reads
  as colored text (`data-rarity`) here and in its filter, with Varies in
  neutral ink. Creature sizes use "or" as in the subtitle. A spell school
  reads as a circular glyph (`data-school`), Ev for Evocation and En for
  Enchantment, with the full name in a title and for assistive technology.
  Casting-time units use a pill (`data-cast`). An `abbr` column shows abbreviation
  pills with full names, up to four per line or two below `60rem` of results
  width. A true boolean reads "Yes". A missing or false value is a dash.
  The first column after Name is bold, in ink.
- **Flags** read as small lettered squares (`data-flag`), one per
  toggle filter that's true ("C", "R"), each titled with its filter's label
  and read by it.
- **Grouped rows.** When a type configures `groupBy` and the table is sorted by
  that facet, rows group into `<tbody>` sections under a group-header row with
  the group heading and singular/plural entry count; any other sort renders flat
  rows.
- **Source** is the source's name, ellipsized, with its full name as a title:
  the entry's `source`, an official entry without one under its ruleset's
  official source, homebrew without one as "Uncollected homebrew". A homebrew
  entry's starts with a small "HB" tag, read as "Homebrew".
- **The header row** sticks under the toolbar. Each column but the bookmark,
  the flags, and a card-only facet's is a sort button
  ([Components](components.md#component-reference)): it sorts by its
  column ascending, and again descending; the sorted column carries
  `aria-sort` and reads in ink with an arrow after its label.
- **Narrow tables** hide priority 2 columns, including Rating, below a
  `52rem` results container. Below `46rem` the table shows the bookmark,
  Name and one more column. Its header becomes a "Show column" menu of
  the type's columns and Source. A manual pick holds until the sort moves
  to another available column. Otherwise the table shows the sorted column
  or the first when the sort has no column. When group headings already
  name the sort it starts at the first other column, such as School under
  spell levels. Selection returns focus to the current column's menu button.
  The static table uses the same initial choice without a menu or bookmarks.
- **No results.** A name search alone includes the query in the message.
  Other filters give "No <plural> match". Both offer **Clear all**, the
  same reset as the active bar.

**Cards** (`components/shared/Card.tsx`, in a `CardGallery`). A grid of up to four columns, one
on phones. A card shows its type's label as an eyebrow
in the type's accent beside its bookmark; its art, when the entry has it, or a
map's diagram; its name in the display face, linking to its page; its subtext: the type's
`cardLine.<type>` sentence in the phrase book, read like a key line ("Hit Die: d10", the die drawn as in the table,
"CR 10"), then the entry's subtitle when it says more than the type's label and isn't
its summary, joined with " · "; its summary,
up to three lines; when configured in `card`, a 6-cell ability strip
(`STR DEX CON INT WIS CHA`, with primary abilities filled in the accent, saving
throws dotted, a legend in the hero, and a screen-reader summary) and
a metadata footer line; and a footer over a thin rule with its source, as the
Source column names it, and for homebrew a "Homebrew" tag and "· by
<author>", then a compact rating at its end for an entry with reviews. The
credit wraps to keep the source and author visible. The ruled foot appears
only with a source, a note or a rating. Ability strips and metadata can
stand alone. The strip and footer lines are pinned to the card's foot.
A map's diagram is a thumbnail from its record's `diagram` in an
equal-height inset box. The thumbnail uses the map's colors and omits
labels at that scale. The card name identifies the map to assistive technology. Its name links to its page; a click elsewhere on it
previews it ("The preview pane"), so a list's card isn't one whole-card link,
as the style guide's static card is ([Components](components.md#component-reference)). Neither
rows nor cards show a type badge or an official star: a list holds one type,
and the source column, the HB tag, and the Homebrew tag carry whose an entry
is.

- **Rules types.** A rules type that takes extensions, such as equipment or
  conditions, lists only its extensions. The SRD's own primitives have no
  record ([Index build](../site.md#index-build)) and live on the rules pages.

**The preview pane** (`components/gallery/PreviewPane.tsx`, backed by the shared
`PreviewShell` in `components/shared/PreviewShell.tsx`, logic in
`site/src/lib/gallery/preview.ts`). Clicking a row or card outside its links,
or Enter on a focused row, opens its entry in the pane:

- **From `69rem`:** a region beside the results, named by the entry's name,
  sticky under the toolbar and scrolling on its own. The results narrow
  beside it, hiding columns by priority ("The table"). The pane starts level
  with the results. Focus stays on the row, so ↑ and ↓ keep stepping.
  Filtering out that entry closes its preview.
- **Below `69rem`:** a sheet over the page, the shared Dialog risen from the
  bottom to `10vh` from the top, modal over the ink scrim
  ([Components](components.md#component-reference) "Dialog"), with the same
  head, body, and foot. Opening it moves focus to its Close button.
- **Below `40rem`:** a row opens the entry's page instead.

The pane's head sticks at its top: the key line ([Key lines](#key-lines)) as
an eyebrow in the type's accent with a Ghost Close button ("Close preview")
at its right, the name in the display face at `1.65rem` as an `h2`, the
subtitle in italics, the source band
([Components](components.md#component-reference) "Source band"), then
**Open page**, a link set as a small secondary button with an external-link
icon, and the Collection button, a detail page's as a small secondary button
([The Collection](collection.md#the-collection)). Then the summary in italics in the muted
ink, the entry's stat block from its preview fragment (a class's and a spell's
are built from the same parts as their pages: Facts `tiles` for the traits, read
from the data the hero strip and the spell sheet read). An entry with
a linked source band needs no footer. Otherwise `footSource` supplies the
source and the homebrew author's credit in the foot. Beside the results
it's `22rem` to `34rem` wide, on the sheet with a thin-rule border, a `10px`
radius, and the float shadow. The pane's knobs are tokens in
`tokens/components.css`, and its `69rem` breakpoint is `PANE_QUERY` in
`components/shared/PreviewShell.tsx` (re-exported by `preview.ts`).

- **Preview fragments.** The build emits each entry's template in `screen`
  mode as bare markup, without its name header, at
  `preview/<ruleset>/<type>/<id>/` (`pages/preview/`,
  `components/gallery/PreviewEntry.astro`), as it emits print fragments
  ([Print](../export.md#print)). Classes (`class-page`) render
  `site/src/rulesets/dnd-5e-2024/previews/ClassPreview.astro` instead (7 trait tiles, a 20-level
  features table, and linked subclass cards), and spells (`spell-card`) render
  `site/src/rulesets/dnd-5e-2024/previews/SpellPreview.astro` (school seal, 4 trait tiles, effect
  prose, Higher-Level / Cantrip Upgrade `Callout`, linked class chips, and any
  embedded stat block). The pane fetches only the
  fragment it shows, once per page load, and the type's page carries the
  templates' styles. While it loads the pane reads "Loading the preview…"; if
  it fails, "The preview couldn’t be loaded. Open the page instead."
- **The selected row** carries `aria-selected="true"`, tinted with the type's
  accent and barred in it at its start; the selected card carries
  `aria-current="true"`, bordered in the accent.
- **The body**, the summary and the stat block, is focusable, so a stat block
  with no links still scrolls from the keyboard.
- **Closing.** Pressing Escape on a result or inside the preview, choosing
  Close or tapping the sheet's scrim closes the preview and returns focus
  to the selected row or card. Focus also returns there when resizing
  replaces the modal sheet with a side pane or removes a focused preview.

**Keyboard.** Rows and cards are focusable, as one Tab stop: the last one
focused takes Tab focus, else the first. On a focused row or card, ↑ and ↓
move to the one before or after, stopping at either end, and an open preview
follows. Enter or Space opens the preview, and again on the previewed row
opens its page. A double click opens the page. On a row's name link or
bookmark, keys and clicks do what that control does. The focused result or
control scrolls into view below the sticky toolbar and table headings.
Opening or closing the side pane keeps the focused result in view as the
layout changes.

**Opening an entry.** Following an entry's name from the list, Open page,
Enter on a previewed row, a double click, or a row on a phone hands the list's
results to the detail page as its set: session storage's `ttrpg-library:set`
holds `{ keys, href, label }`, the results' `<ruleset>/<type>/<id>` keys in
order, the list's path and query, and the type's plural. The list also saves
its query, as its URL writes it, under `ttrpg-library:query:<ruleset>/<type>`
as the view changes, so a detail page opened from elsewhere can use the type's
current filters. With storage blocked, nothing is kept.

**Active filters** (`components/gallery/ActiveFilters.tsx`). A bar under the
toolbar. While the list is narrowed beyond a fresh list, it reads "Showing",
then one removable chip per active value (`activeChips` in `list.ts`), in
order: the search ("“drag”"), Sources that differ from the default ("Source:
Official", "Source: Homebrew", "Source: <source, author, or ruleset name>"),
ranges ("CR 5–10"), then each value by its name, a toggle by its label, and a
number under chips with its filter's label ("Level 1"). Chips for Magic,
Damage immunities and Condition immunities include their facet labels.
Removing one leaves focus on a neighboring chip or, after the last chip,
on the name field. Removing the last Sources chip restores default Sources.
**Clear all** clears the search and the filters, restores default Sources
and keeps the type and sort. While the list shows 1 to 150 entries
(`ADD_LIMIT` in `site/src/lib/collection/view.ts`), the secondary button
**Add <n> to collection** sits at the bar's end. Phones shorten it to **Add <n>**. The bar reserves its
height on wider screens even when empty. Chips scroll sideways in one row,
keeping both actions in reach.

**Adding many.** Add to collection adds every entry the list shows at once:
each goes to the end of the Collection in the list's order, skipping those
already in (`collectAll` in `site/src/lib/collection/store.ts`), and the toast counts
the entries it added: "Added 12 entries to your collection".

**Filters.** The Library shows one type at a time. Its filters
(`site/src/lib/gallery/menu.ts`, rendered by `components/gallery/Filters.tsx`)
are buttons in the toolbar: the Type dropdown, off a type's page, then
**Source**, then the active type's filters in registry order. A toggle filter
is a pressed button in the toolbar itself (Concentration, Ritual), and a
segmented filter shows its label beside an inline `SegmentedControl` in the
toolbar with "Any" plus each value; every other is a button that opens a
popover under it holding its control, the shared `Popover` and its `Floating` panel
([Components](components.md#component-reference)), with spell school chips
adding their circular school glyph (`data-school`) before each school name. A
button shows its label, then the count of values chosen in a pill, or a range filter's range
("5–10", "17…" or "…4" for an open end), then a chevron, and takes the type's
accent while active (`data-active`). Source is active only while Sources
differ from the default. Opening a popover focuses the panel. Tab reaches Find
when present, or the first focusable control. Changing a value applies at
once and keeps the panel open. Escape closes it and returns focus to its
button. Clicking outside closes it. Values with no matches stay selectable
in their declared order, with muted labels and readable counts (`data-empty`).
Numeric spell levels carry their label before the count. Nothing in the
filters groups by ruleset, since a Library holds one. Sources, with the ruleset filter the
page and old links set, are the **ruleset set**, which is additive: it chooses
which entries are in the results at all. The type and its filters narrow
those entries. Every filter checkbox behaves the same way: it reads checked
when its filter holds its value, and a click adds or removes that value;
Homebrew also reads checked while a value under it is.

- **Type**, off a type's page, is a popover of radios labeled "Type", for the type filter
  (`f.type`), listing the ruleset's types that have entries, and the active
  one, by their `plural` label, in registry order. Exactly one type is active.
  Each option shows its count of entries under the current search and
  Sources, "Spells (4)", so a name search still shows which types hold
  matches.
- **Sources** ([Source and author](../content-model.md#source-and-author)), in
  the Source button's popover, the same for every type:
  - **Official** is a checkbox for the author filter's `"publisher"`
    (`f.author=publisher`): the ruleset's own material, such as the SRD for
    `dnd-5e-2024`. It always shows.
  - **Homebrew** is a checkbox for the author filter's `"homebrew"`
    (`f.author=homebrew`), which stands for every entry that isn't official,
    with the **Source** and **Author** filters (`f.source`, `f.author`) over
    those entries indented under it, always open. Each lists its values as
    checkboxes, with no official source, no `"publisher"`, and no
    `"homebrew"`. Homebrew shows when either has a value. A value under it
    narrows the homebrew entries as any filter narrows, and brings Homebrew
    in with it, so Homebrew reads checked while one is; unchecking Homebrew
    clears them too.
- **The ruleset set.**
  - **Additive.** An entry is in the results when the ruleset filter holds
    its ruleset, Official is checked and it's official, or Homebrew is in and
    it's homebrew, matching the values under Homebrew (`SCOPE_PATHS` in
    `site/src/lib/gallery/config.ts`, `scopeMatcher` in `view.ts`): with
    Official checked and Bardic's Compendium of Test Fixtures under
    Homebrew, the results are the official entries and the collection's.
    With nothing in the set checked, no entry is.
  - **The ruleset filter** (`f.ruleset`) holds the page's ruleset when a link
    asks for the whole ruleset, homebrew included, as old links and the
    redirects from type galleries do ([Redirects](../site.md#redirects)). It has no box,
    so Official reads unchecked while it alone shows the official entries.
  - **Default.** A fresh Library has Official and Homebrew checked, so it
    shows every entry. Clear all in either place clears the search and
    the type's filters and restores this default, keeping
    the type and the sort.
  - **Counts.** Official, Homebrew, a source, or an author counts what checking it adds:
    its entries under the search and the other filters, whatever else in the
    set is checked.
- **The type's filters** follow its registry `filters`, in order, each a
  control in its `control` ([Type registry](../site.md#type-registry)), in a popover
  named for the filter; a toggle is the pressed button alone. A filter shows
  when some entry of the type has a value for it, or it's active.
  - **Values.** Chips and checkboxes list the type's values, each with its
    count: the entries of the type it matches under the search and every
    other active filter. Values come in declared order (ordered enums), by
    number (a range facet's values under chips), by name (ref facets), or
    alphabetically, plus any selected value no entry has, so it can be
    cleared. A groups facet's groups nest, each indented under its parent and
    always open.
  - **Range** inputs accept fractions such as `1/8` and decimals. Each
    filters as the reader types, whenever its text reads as a number or is
    empty, so `1/` and `1.` on the way to `1/8` and `1.5` change nothing.
    While an input has focus its text stays as typed; when focus leaves, it
    shows the filter's value (`0.125` reads `1/8` for CR).
    A range's presets are chips under its inputs ([Type registry](../site.md#type-registry)).
  - **A toggle** is one pressed button that filters to `true`, counting the
    entries it matches.
  - **Find** filters a checkbox list by name as the reader types, ignoring
    case, and lists a groups facet's matches flat. It shows above a combobox's
    values always, and above a checkbox list's when it has more than eight.
- Values within a filter combine as OR; filters combine as AND. An entry
  missing a filter's value never matches it. Matching compares strings
  case-insensitively; a value displays in its stored case. A path two types
  share (`stats.level` on spells and feats) is read by the active type's
  facet and control: its vocabulary's labels, its declared order when
  sorting, and its own groups when matching (`recordDef` in `config.ts`), so
  Starships & Galaxies' items and celestial bodies, which share `stats.kind`,
  keep their own kinds.
- The filters' ref names and groups come from the build: the gallery island
  passes the names of every ref a ref facet holds, and each grouped type's
  groups (`site/src/lib/gallery/facet-data.ts`). A category reads by its
  `noun` and a group by its `qualifier`, else by name: Equipment's Group lists
  Weapon, Martial under it, and Martial Melee Weapons under that.

**Changing type.** In the style guide's gallery, choosing another type clears the filters of the type it
leaves, and keeps the search and Sources. The sort returns to the new type's
`defaultSort`, else `name:asc`.

**Sort.** By name, created date, a facet, or source, ascending or descending.
The toolbar's Sort popover offers name, date added, the active type's facets,
minus card-only ones, in registry order, then, for a type with a homebrew entry,
Rating and Reviews ([Lists](reviews.md#lists)), then Source (`sortChoices` in
`site/src/lib/gallery/config.ts`): on Spells, it lists name, date added,
level, school, the spell's other facets, and Source, but not CR. The button
beside it reverses the direction, and the table's column headers sort too
("The table"). A sort the type doesn't offer reads as `name:asc`. Ordered enums sort by declared order, an array
facet (size) by its first item, a span by its minimum. Ties break by name, then ruleset, type, and id,
so the order never depends on `library.json` order. Entries missing the sort
value go last in either direction. A type's page starts on its registry
`defaultSort`; the style guide's gallery on `name:asc`.

**Search.** A filter on names: an entry matches when its `name` contains the
query, ignoring case and accents, so "barb" and "BARB" find the Barbarian and
"naive" finds "Naïve". Nothing else is searched, not the summary, the rules
text, or a component's name: "Rage" doesn't find the Barbarian. A blank query
matches everything. Search narrows the results like any other filter, and they
keep the active sort, so "bandit" by CR descending lists the Bandit Captain
before the Bandit. There's no search index: the query is matched against the
records in memory.

**URL state.** Query, sort, and filters live in the query string, so any view
can be bookmarked or linked (a type with a homebrew entry also reads
`f.rating=3` or `f.rating=4` and `sort=rating:desc`; see [Lists](reviews.md#lists)):
`?q=frost&sort=stats.cr:desc&f.type=dnd-5e-2024/creature&f.stats.cr=2..8&f.stats.creatureType=dragon,fiend`.
Ranges use `min..max` (either side may be empty). The ruleset set is
written only when it differs from the default: a query naming any of
`f.ruleset`, `f.source`, or `f.author` sets the whole set, so `?f.type=spell`
shows official spells and `?f.ruleset=dnd-5e-2024&f.type=spell` every spell,
and `f.ruleset=` with no value is an empty set. Keys and values are
URL-encoded, so a comma inside a value is `%2C` and a bare comma separates
values; a `/` stays as is. Enum values are case-folded. The type filter is
`f.type`, and its values are `<ruleset>/<type>`, as the data nests a type in
its ruleset (`f.type=dnd-5e-2024/spell`). `f.type` holds one type: a URL
naming several reads the first the Library has, so an old
`?f.type=dnd-5e-2024/spell,dnd-5e-2024/creature` opens on Spells, and one
naming none, or none the Library has, reads the ruleset's `defaultType`. A
bare type id reads as that type in the Library's ruleset (where a Library
offers several rulesets, as the style guide does, in a ruleset the link's
`f.ruleset` names, else the first), so `?f.type=spell` shows its official
spells, and the gallery writes it back qualified. Filters are read by the
active type's filters: unknown parameters, filters on paths its `filters` don't
list (another type's, a facet left out, or an old `f.tags.theme`), a sort the
type doesn't offer (wherever the filters come in the query), and malformed
values, such as a range on a filter under chips, are ignored; of several
sorts, the last one offered applies. The gallery rewrites the URL as the view
changes, replacing the history entry, in one canonical form: the ruleset,
source, author, and type filters, then the type's filters in its toolbar order,
with the default sort and ignored parameters left out. A type's page neither
reads nor writes `f.type`, since its route names the type, so
`/dnd-5e-2024/spell/?f.stats.level=3` is the spells on level 3; the style
guide's gallery always writes it. An old Library link's query reads the same
on the type's page it's sent to ([Redirects](../site.md#redirects)).

**Scale.** The index is loaded once and filtered in memory, sized for a few
thousand entries. The list reuses menu counts, row cells and card content
across focus and preview changes, keeping every result in the document
for browser Find, keyboard navigation and opening a set. Past about 2,000,
revisit the index size.

### Key lines

An entry's **key line** names its key stats in a few words, "CR 10 ·
Aberration" (`site/src/lib/entries/key-line.ts`). Entry rows show it
([Source pages](landing.md#source-pages), [The Collection](collection.md#the-collection)). Each type's is the sentence
`keyLine.<type>` in the ruleset's phrase book ([Wording](../site.md#wording)), whose
slots are the type's facets ([Type registry](../site.md#type-registry)), each named by
the last part of its path (`stats.creatureType` is `{creatureType}`).

- **A slot reads its facet as a table cell does:** by its vocabulary, its refs'
  names, its groups, or its `format`. A number with none of those is grouped
  by thousands ("1,250"), a span reads as its bounds ("5–7", or one number
  when they're equal), and a list of values is joined with "and".
  Equipment costs use a whole amount in GP, SP or CP. The index keeps its
  numeric GP value. Encounter XP uses the same grouped numbers and ranges
  as its budget.
- **A variant**, `keyLine.<type>.<slot>.<value>`, takes the type's place when
  that facet's stored value matches: `keyLine.spell.level.0` reads a cantrip
  as "Evocation cantrip". Equal bounds use the `.single` variant when one
  exists, so the campaign and module key lines and card lines read "Level 5".
- **A type without one**, or an entry missing a slot's facet, reads as the
  type's label ("Condition").

`dnd-5e-2024`'s key lines:

| Type | Sentence | Reads |
|---|---|---|
| creature | `CR {cr} · {creatureType}` | "CR 14 · Dragon" |
| spell | `Level {level} {school}`, or `{school} cantrip` at level 0 | "Level 2 Evocation", "Evocation cantrip" |
| item | `{rarity} {category:lower}`, or `{category}, rarity varies` when its rarity varies | "Rare armor", "Armor, rarity varies" |
| equipment | `{group} · {costGp}` | "Adventuring Gear · 25 GP" |
| feat | `{category} feat` | "General feat" |
| subclass | `{class} subclass` | "Fighter subclass" |
| class | `{hitDie:lower} hit die` | "d6 hit die" |
| encounter | `{xp} XP` | "1,250 XP" |
| campaign | `Levels {levels} · {modules} modules` | "Levels 7–10 · 10 modules" |
| module | `Levels {levels}` | "Levels 5–7" |
| character | `{class} {level}` | "Wizard 6" |

`tests/site/key-line.test.ts` checks each against an entry.


## Where the rules live

- `site/src/components/gallery/`: the page's components.
- `site/src/lib/gallery/`: filters, sorting, and the list state.
- `site/src/lib/entries/key-line.ts`: key lines.
