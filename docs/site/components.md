# Components

## Purpose

The site's UI is built from one standard set of components in
`site/src/components/shared/`, plus the template parts in
`site/src/components/templates/parts/`. Each pattern (a card, a table, a
label, a dialog) is one component, configured by its caller, so the same job
looks and behaves the same everywhere and adding a type needs no new table,
card, list, or label component. This file lists the set, says when to reuse,
extend, or create one, and describes each component's configuration surface.
How things look (tokens, palette, text roles) is in
[styling.md](../styling.md); where each page uses them is in
[site.md](../site.md).

## Behavior

### Reuse, extend, or create

The rule is DRY applied to UI: one component per job, general enough to be
configured for every place that job appears
([P3, P4](../../AGENTS.md#principles)).

- **Reuse first.** Before building anything, find the component whose job
  matches in [The component set](#the-component-set) and pass it data and
  configuration. Two places that do the same job use the same component, even
  if their data differs.
- **Extend when the job is the same but the arrangement differs.** Add a named
  `layout` or `variant` to the existing component (as `Card`'s `compact` or
  `DataTable`'s `ability-strip`), or a data entry it already reads (a
  `DataTable` cell `kind`, a `Card` footer formatter, a `StatBlockTemplate`
  config or part, a hero slot). Don't add a boolean prop per case: a component
  that grows that way is harder to change than the copies it replaced.
- **Create only when no component does the job.** Name the new component for
  the pattern, not the page or type that first needs it (`Card`, not
  `SpellCard`). If more than one place will use it, put it in
  `components/shared/`, add a partial in `components/shared/styles/` and import it in `shared.css`,
  show it on `/styleguide/`, and extend `tests/site/shared-components.test.ts`
  so a copy of the pattern elsewhere fails.
- **Keep a look separate only on purpose.** A component that looks different
  for a reason goes on the [Intentionally separate](#intentionally-separate)
  list, and still uses the text roles for any text inside it.
- **The component owns structure, states, and accessibility; the caller owns
  data.** A page doesn't restyle a shared component's classes or rebuild its
  markup; it changes a token in `tokens/components.css`, or the component gets
  a new layout.
- **Text reads the role tokens.** Any label, meta line, count, or title inside
  any component uses the Label, Meta, Count, and title tokens
  ([Hierarchy and standards](../styling.md#hierarchy-and-standards)), never a
  per-component alias.
- **No twins.** A Preact component that needs no client behavior is rendered
  statically from Astro, with slot content passed as `children` and a named slot
  as the prop of the same name. A static render differs from an Astro
  component's only in harmless ways: Preact renumbers the
  `data-preact-island-id` of later islands, writes an apostrophe in text as `'`
  where Astro writes `&#39;`, and closes a void element as `/>`.

### The component set

The standard components, the layouts or variants each offers, and what they
serve. Details of each are in [Component reference](#component-reference).

| Component | File | Layouts / variants | Serves |
|---|---|---|---|
| Label | `.label` class, `styles/utilities.css` | `default`, `sm`, `xs`; `accent` | Every small uppercase label and table head |
| Meta | `.meta` class, `styles/utilities.css` | muted (default), `secondary` | Card footers, preview footer, provenance, pager line |
| Count | `Count.tsx` | `pill`, `plain` | Every count beside a label or on a control |
| Tag | `Tag.tsx` | `status` (optional `solid`), `short`, `badge` | Official/Homebrew tags, "HB", class and type badges |
| Chip | `Chip` in `Controls.tsx` | `as` `toggle`, `link`, `removable`, `static`; `tone` `rule`, `type`, `neutral`, `suggestion`; `layout` `pill`, `tag` | Filter chips, rule chips, Includes and Contents chips, active filters |
| Dialog | `Dialog.tsx` | `center`, `right`, `bottom` | Recent Searches, the Collection, the phone preview sheet |
| Floating | `Floating.tsx`, `Popover.tsx` | `click` (popover), `hover` | Filter, Sort, and Type popovers; hover preview; search dropdown; the calculator's Characters library |
| Combobox | `Combobox.tsx` (`Combobox`, `PickList`, `OptionList`) | strict, `onText`, `suggest` | Every pick of a library entry and every text with usual wordings on the create forms; the rules-text editor's menus |
| NumberField | `NumberField.tsx` | one | The calculator's party size and levels |
| PanelHead | `PanelHead.tsx` | eyebrow, title, subtitle, actions, close | Heads of every preview and panel |
| Card | `Card.tsx` | `library`, `compact`, `rule`, `source` | Library cards, subclass cards, source cards, rules-page cards, hover previews |
| CardGallery | `CardGallery.tsx` | `grid`, `carousel`; `cycle` | Library grid, module and encounter card rows, rules-page grids, a source page's rows |
| Media | `Media.tsx` | `art`, `thumbnail` | Hero art, card art, map and part thumbnails |
| DataTable | `DataTable.tsx` | `list`, `static`, `ability-strip` | Library table, rules tables, spell, spawn, and level tables, ability scores |
| Facts | `Facts.tsx`, `FactsCell.tsx` | `lines`, `tiles` | Stat block lines, hero strips, preview traits, loot parts |
| Contents | `Contents.astro` | `box`, `foot`, `rail` | The Contents box, the margin's "On this page", a rules page's side list |
| Volume | `Volume.astro` | `width` `xs`–`xl`; `tone` `type`, `binding`, `rule` | The landing page's shelf of chapters and rules pages |
| SectionHeading | `SectionHeading.astro` | `page`, `margin`; optional action | Every section title on landing, source, rules, and detail pages |
| CopyLinkButton | `CopyLinkButton.tsx` | `icon`, `labeled` | Every copy-link control |
| LevelBadge | `LevelBadge.astro` | `medal`, `cell`, `inline` | Timeline medals, the subclass level track, level marks |
| Row / RowList | `EntryRow.tsx` | `entry`, `ref`, `option` | Entry lists, part refs, search suggestions and results |
| Rating | `Rating.tsx` | `compact`, `large` | A homebrew entry's mean rating: a row's line, a summary |
| Rating input | `RatingInput.tsx` | — | Picking a rating from one to five stars |
| SearchField | `SearchField.tsx` | — | Every search or Find field that narrows a list |
| Callout | `Callout.tsx` | `note`, `read-aloud` | Spell notes, the Multiclassing box, read-aloud text, `:::callout` |
| Sheet, PageHero | `Sheet.tsx`, `PageHero.tsx` | `tool`, `page`, `cover` heroes | The surface of a page's content, and the head of every page |
| StatBlockTemplate | `templates/StatBlockTemplate.astro` | a config per template in `site/src/rulesets/dnd-5e-2024/lib/stat-block-configs.ts` | The sheet of every simple type ([Templates](../site/templates.md#templates)) |
| LoreBlock, `.flow` | `templates/parts/LoreBlock.astro`, `utilities.css` | — | Print and capture lore; spacing a container's children |
| Timeline | `templates/parts/Timeline.astro`, `TimelineItem.astro` | medal (large, for cards), dot and plain number (small, for lists of text); `compact` | Feature timelines, module parts, encounter stages, rules-page timelines and steps, text-part lists and `:::timeline` |
| Throughline list | `.throughline` in `shared/shared.css`, `renderMarkdown`'s `throughline` option | — | A rules page's bullet lists and lead-in term lists |

The set also holds the interaction primitives the patterns above build on:
Disclosure, Button, Controls (Checkbox, Toggle, PressButton, Segmented,
SortButton, Radio), Slider, Tabs, Carousel, CardLink, PreviewShell and
PreviewBody, SourceBand, Toast, Bookmark, and Kbd.

### Intentionally separate

These keep their own markup and look, and use the text roles (Label, Meta,
Tag, LevelBadge, Count) for any text inside them:

- `StatBlock` and `StatBlockHeader`, including stat block section headings and
  property labels
- `SourceBand` and `SubclassParentBand`
- `ClassProgression` (the class level slider, on a class page and, with
  `markers`, a character's: each `{ level, label }` drawn above the track by
  the Slider's markers; none on a class page) and `SubclassLevelTrack`
- `ClassGlanceStrip`, `ModuleGlanceStrip`, and `CharacterGlanceStrip`, built on Facts `tiles`
- the spell school seal
- `Toast` and `Breadcrumb`
- the preview list's A–Z rail
- `DifficultyCalculator`
- the Sidebar
- `NextNotice`

### Component reference

Every interactive pattern has one rule and one component, in
`site/src/components/shared/`, styled by `shared.css` beside them. Pages and
other components build these patterns only through them.
`tests/site/shared-components.test.ts` renders each component, and scans `site/src/` and fails when a file
outside that folder renders its own `<details>`, `<summary>`, `aria-expanded`,
`<button>`, checkbox, `<kbd>`, `<dialog>`, or `<table>` (markdown tables are the one exception, built by the markdown renderer), renders a card without `CardLink` (or with an `<a>` of
its own), renders or restyles a count class `Count` replaced, or restyles the chevron, the disclosure, or the card link.
`/styleguide/` shows each one. A shared component's rules sit in the
`components` layer, so a page's rule for the same element ties with them on
layer, and the order the bundled stylesheets land in isn't fixed. Where a page
sets a property a shared rule also sets, its selector outranks the shared one
on specificity. A component that takes its caller's `class` (a pressed
button, a sort button, a popover's button) has no rule of its own, so its
caller styles it.

- **Label and Meta** (the `.label` and `.meta` classes in
  `site/src/styles/utilities.css`). A Label is small uppercase text in the UI
  face at the label weight and tracking, muted by default: `label--sm` for
  table heads and dense rows, `label--xs` inside badges, and `label--accent`
  for a type key in the nearest accent. A Meta line is UI text at
  `--meta-size` in `--meta-color`, or with `meta--secondary` in the secondary
  ink for a summary. Both read the role tokens
  ([Hierarchy and standards](../styling.md#hierarchy-and-standards)).
- **Disclosure** (`Disclosure.tsx`; Astro pages render `Details` statically, its
  `summary` the named slot). One toggle, with the chevron on its left, pointing
  right when closed and turning down when open. `DisclosureButton` opens a
  panel it names with `aria-controls`; it can show only its chevron
  (`iconOnly`), with its label as its accessible name, and takes an optional
  `buttonRef` so a caller can return focus when its panel closes. Its `line`
  layout lies under a printed line that names it, with no chevron, as an
  `inline` [`EntryList`](create.md#page-forms)'s items do. `Details` is a
  `<details>` whose `<summary>` is the toggle. Accordion sections and the export report
  use it.
- **Throughline list** (`.throughline`, in `shared.css`). A bullet list as small
  dots on a thin line, each item's lead-in term (bold or bold italic) over its
  text: smaller and lighter than the timeline. A rules page's markdown bullet
  lists render as one (`renderMarkdown`'s `throughline` option).
- **Facts** (`Facts.tsx`, `FactsCell.tsx`). The one label/value display, from
  `PropertyLine[]`. `lines` is the stat block's definition list; `tiles` is an
  auto-fit grid of cells (hero strips, preview traits, module facts). A tile's value is a
  figure in the display face in the accent, or, past 24 characters, text in
  the interface face in a wider cell. A class strip fits five cells across
  when space permits. A character's strip shares the label and value rows
  across each group of cells so wrapped labels keep the values aligned. Its children are
  rows of its own content. It renders from Astro and from Preact alike.
- **DataTable** (`DataTable.tsx`). The one table, configured by `columns`.
  `layout` picks one of three: `list` is the Library's table (sortable,
  selectable rows, bookmarks, grouping; columns are the registry's
  `ColumnDef`); `static` is a read-only table of `columns` and `rows`, in the
  markdown tables' box and head. A visible `caption` also names the scroll
  region unless a separate `label` is supplied. It accepts `zebra`, `hover`, `compact`
  density, and `scroll` row and box styles, and a `divider` row (one cell across
  the table, on its own background, naming the rows after it), used by rules, spell, spawn,
  level, and calculator tables; `ability-strip` is a creature's or
  character's six scores as a strip of boxes on screen, keeping the plain
  table for print; with `skills` (`AbilityTable`'s `skills` layout, a
  character's page), each box also lists the skills that use its ability,
  proficiency in bold with a filled dot and Expertise ringed, with a matching
  legend. The six boxes run three across below `46rem`. A narrow box wraps
  the skill name and can move the bonus below it, keeping the marks visible.
  A static link cell can include flags, as a spell table does when its Tags
  column is hidden. A cell renders by its `kind` through one map in
  `DataTable.tsx` (`text`, `missing`, `flags`, `school`, `rarity`, `die`,
  `cast`, `abbrs`, `link`, `html`), so a new kind of cell is a map entry. A
  static table renders from Astro with no client code. Every table head,
  including the markdown tables', is one recipe (Label `sm` on the raised
  sheet), and one `row-flash` animation marks a row or section a link lands on.
- **Card** (`Card.tsx`). The one linked card, in a named `layout`, each a
  fixed arrangement of optional slots on one surface (`--card-padding`,
  `--card-radius`, `--sheet-*`) with the name at `--card-title-size`.
  `library` is the Library's card (key line, bookmark, art, name, subtitle,
  summary, the type's ability strip and footer from `CardConfig`, and source).
  `compact` is a name (`--card-title-size-compact`), a Tag, and an italic
  tagline, with room for rows under it; subclass cards use it. `rule` is a rule a rules page defines (a weapon, an armor) in the
  library card's arrangement: key line, name, subtitle, a summary that may draw
  dice, figures, and source; an equipment hover preview uses it. `source` is a spine label beside a `SourceSummary` (Tag, name,
  by-line, and the counts in words). A
  footer formatter for a type's `card.footer` path is an entry in
  `FOOTER_FORMATTERS`. Astro renders a card statically, passing its Tag and
  Count as the `tag` and `count` slots.
- **CardGallery** (`CardGallery.tsx`). The one grid or carousel of cards:
  `layout` `grid` (as many columns as fit `--card-min-width`) or `carousel`
  (a `Carousel` named by `label`). Given `cards` (the Library's card data) it
  renders Library cards with their names at heading `level` and bookmarks
  kept in step with the Collection when `bookmarks` is set. An item can
  supply a separate `nameId` for a repeated card and `referenceLines` of
  rendered inline Markdown above the card. Given children, they are its
  `<li>` items. `narrow` sets the grid's columns to
  `--card-narrow-min-width`, so a short set fits one row of a sheet (a
  character's species, background, and subclass).
  With `cycle` and `cards`, the cards are a pool and the collection is one
  centered row of them (`CardCycle.tsx`, rules in `lib/shared/card-cycle.ts`),
  whatever `layout` says:
  - **Alignment.** `align` sets where the row sits when it has room to spare:
    `left`, `center` (the default), or `right`. A phone's single card is always
    centered.
  - **How many.** As many whole cards as fit the row at `--card-cycle-width`,
    one at `--card-cycle-single-width` when the row is 600px wide or less, and
    never more than the pool holds. A pool no bigger than the row doesn't cycle.
  - **Cycling.** Every `interval` ms (2880) one card on screen, at random,
    fades out over `fade` ms (720) and a pool card not on screen fades in over
    the same. The next wait starts when it has faded in. The pool is walked as a
    shuffled deck, so a card repeats only once the pool is spent.
  - **Swipe.** A swipe across the row that passes 40px swaps one card at once,
    without waiting for release, and restarts the wait. It is ignored while a
    swap is under way.
  - **Still.** Hovering with a mouse or focusing a card pauses the wait; reduced
    motion stops cycling and leaves the first cards in place.
  - **Height.** The row reserves the height of the tallest pool card at the
    card width it has, measured on mount, on resize, and when fonts load, so a
    swap never moves the page.
  - **No script.** The first three cards of the pool show.
  Without `cycle`, a gallery shows its whole set, as before.
- **Media** (`Media.tsx`). The one frame for art and thumbnails: `variant`
  `art` (the picture at the art ratio, the entry name as its alt text) or
  `thumbnail` (`--media-thumbnail-size`, decorative beside a link), holding a
  `src` or a map's `diagram`. One radius and padding, and a diagram's labels
  are hidden in a thumbnail.
- **Click targets** (`CardLink.tsx`). The whole card opens its entry: the
  title's link covers the card, and the card's root carries `linked-card`,
  which lifts every other control on the card (the bookmark) above
  that link and shows the link's focus ring around the card. In a card
  without `linked-card`, as a type list's, the card link is its name's link
  alone, and a click elsewhere on the card opens the preview pane
  ([Gallery](../site/gallery.md#gallery) "The preview pane").
- **Carousel** (`Carousel.tsx`). One row of items (its children, each an
  `<li>`) that scrolls sideways, snapping to each item's start and swiped on
  touch, at `--carousel-item-width` per item and `--carousel-gap` apart. It's
  a region named by its `label`, described as a carousel. Its scrollbar
  is hidden. With `controls`, Previous and Next appear when the row
  overflows. A swipe or an arrow key in the row doesn't page the detail
  page's set. A module's preset characters use it
  ([Parts](../site/templates.md#parts)).
- **Buttons** (`Button.tsx`). A fixed set
  of variants, each with a fixed placement, all of one shape:
  `--button-height` (`2.4rem`) high, with `--button-radius`, Alegreya Sans at
  `--button-size` (`0.95rem`) weight 500, and an icon, if any, before the
  label. An icon button, and a Ghost button with a `label`, is square.

  | Variant | For | Placement |
  |---|---|---|
  | Primary | A place's one main action: the print view's Print. Paper on ink, black when hovered; pressed (`aria-pressed`), paper on the confirm green | First in its row |
  | Secondary | Every other action: the Collection, the export formats after Print, Clear filters | After the primary, or first when there is none |
  | Icon | An icon alone, named by its `label` for assistive technology | At the end of the row or card it acts on |
  | Ghost | An action with no border or ground until hovered; with a `label`, an icon alone named by it, shaped as an icon button: the top bar's menu button, a drawer's Close, a card's bookmark | Where its place puts it |
  | Link | A minor action set apart from the buttons beside it, read as a link in running text: ink underlined in the accent (`--button-link-underline`), the underline in ink when hovered, with no border, ground, or inline padding: Clear collection, Show all | Under or after the buttons or list it goes with |

  Any variant takes a **count badge** with `count`: a `Count` pill after the
  content. The number is part of the button's text, so it's read with the
  label.

- **Count** (`Count.tsx`, rendered statically from Astro too). A number beside
  a label or on a control: the Collection button, a filter button's chosen
  count, the sidebar, the margin headings, a page's
  Contents box, and a Library group row. `variant` is `pill` (white on the
  accent red, tabular, muted at zero) or `plain` (tabular, at `--meta-size`
  in `--meta-color`). Zero is marked by `data-count="0"`. `hint` is a hidden
  suffix that completes the number for a screen reader ("entries").
  `--count-*` tokens style the pill.

- **Controls** (`Controls.tsx`):
  - A **checkbox** (`Checkbox`, the box and its label) is one of a list of
    independent choices, any number of them on: filter types and values.
  - A **chip** (`Chip`) is one value as a pill; see "Chip" below. A toggle
    chip is one value of a small range, such as a spell level, shown as the
    value alone: a chip facet's filter values
    ([Display](../content-model.md#display)).
  - A **toggle** (`Toggle`, `role="switch"`) is one setting of the view, on or
    off by itself, not one of a list.
  - A **pressed button** (`PressButton`, `aria-pressed`, `data-active` while
    pressed) is a setting shown as a button in its caller's look: a toggle
    filter in a type list's toolbar.
  - A **segmented control** (`Segmented` in `Controls.tsx`, also exported as
    `SegmentedControl`) is one choice of a few, as
    `aria-pressed` buttons in one bordered group named by its `label`: the
    pressed one paper on ink (`--segmented-*`). A type list's Table | Cards switch
    and segmented filters use it.
  - A **sort button** (`SortButton`) is a column header's label as a button,
    with an arrow after it while its column is the sort (↑ ascending, ↓
    descending, hidden from assistive technology, since the header carries
    `aria-sort`).
- **Slider** (`Slider.tsx`). A native range input (`<input type="range">`) with its label,
  optional `valueText`, optional `ticks` marks, and optional `markers`: each a
  triangle and a short label in a row above the track, centered on the thumb's
  position at its value (`markerPosition`, inset half of `--slider-thumb-size`
  at either end) and hidden from assistive technology. Numeric ticks use the
  same position calculation. Text ticks spread across the track in order.
  A character's `ClassProgression` supplies a separate button to return
  to the marked level.
- **RepeatList** (`RepeatList.tsx`). An ordered list of editable items: `items`,
  `render(item)` for its fields, `summary(item)` for its line, `onChange`, and `create` for the add button.
  Each item is a `Details` whose summary is the item's line, so a collapsed item reads as it prints; the
  line spans the item's full width, and the buttons on a row under it, at the end, move it up and down and remove it, and the list adds one that opens at once. A page
  form's own lists are its `EntryList`, so only the style guide shows it. Removing one keeps focus in the list (`shared/focus.ts`).
- **RulesTextEditor** (`RulesTextEditor.tsx`). The one editor for every prose field of the create forms, on
  ProseMirror. Props: `label`, `value` and `onChange` (the stored markdown subset), `tokenText` (the text a token
  shows, which the caller binds to the ruleset's `renderToken` and a `derived`), `refs` (the `@` search),
  `refLabel`, `tokens` and `snippets` (what `/` offers), `slotEditor` (what a [slot](create.md#slots)'s chip opens), `chipEditor` (what a token's or a link's chip opens), `typedToken` (the token a phrase typed in full stands for), and `values` (the values written as words, which it underlines, and what pressing one opens). Its document is `lib/create/rules-text-schema.ts`, read and written
  by `lib/create/markdown-subset.ts`. Menus are `Floating` panels that leave focus in the text. It loads only on
  the style guide and the create pages ([the editor's interaction](create.md#the-rules-text-editor)).
- **Tabs** (`Tabs.astro`, with progressive
  enhancement via `initTabs` in `site/src/lib/shared/tabs.ts`). A horizontal WAI-ARIA
  tablist (`role="tablist"`, `role="tab"`, `role="tabpanel"`) with roving
  `tabindex`, `ArrowLeft`/`ArrowRight`/`Home`/`End` navigation, optional `count`
  and `sublabel`, and an accent underline (`--tabs-*`). `variant="chips"` makes each tab a chip with a large bold label over a small count, and hides the `sublabel` from sight only; a tab's optional `dots` draw a row of dots under its count, with their `label` ("4 slots") for assistive technology. `Tabs.astro` renders
  its tablist hidden and every panel visible under `.tabs__fallback-label`
  without JavaScript and in print, revealing the tablist when `initTabs` runs.
  `size="page"` makes a page's primary tabs: larger tabs in the heading face on one line across a
  raised band, the selected one joined to its panel with an accent bar, the bar scrolling sideways
  with no scroll bar showing. `hash` writes the selected tab's id to the address's hash with
  `replaceState`, and opens the tab a hash names on load and on `hashchange`, with the tabs it sits
  in; a hash naming no tab but starting with a tab's id and a hyphen (an anchor inside its panel, as
  a `PreviewList` row's `#<type>-<id>`) opens that tab. `aliases` maps old hashes to tab ids. `sticky`
  keeps the bar under the top bar while its panels scroll, and a nested sticky bar under its
  parent's (`--tabs-sticky-offset`). A tab with `hidden` stays out of the bar and out of keyboard
  focus: its panel shows until a tab in the bar is chosen, and choosing the parent tab whose id it
  shares opens it again. `stacked` renders every panel in order under its label with no tablist, as
  print and previews show a page.
  Class and character spell lists (`SpellListTabs`), detail margin `Referenced by` sections, and the
  campaign page use it.
- **ChapterMarks** (`ChapterMarks.astro`, markup from `chapterMarks` in
  `site/src/rulesets/dnd-5e-2024/lib/chapter-marks.ts`). A campaign's chapters as a row of small
  numbered cells, the given ones filled in the accent (`--chapter-mark-*`), read aloud as
  "Chapters 1, 3"; with none, nothing visible. A `PreviewList` row takes the same markup as its
  `markHtml`.
- **Callout** (`Callout.tsx`). `variant` is `note` or `read-aloud`. `note` is
  a tinted inset box (`--callout-bg`) with `--callout-*` padding and radius and
  an optional uppercase title in `--accent` (`<p class="callout__title">`,
  using no heading tags so detail-page outlines stay clean); spell cards and
  previews, and a class's Multiclassing box, use it. `read-aloud` is the boxed
  text a module or encounter reads out, with an accent bar
  (`--read-aloud-*`), in italics on screen.
- **Sheet** (`Sheet.tsx`). The raised page
  surface (`--sheet-*`) under a detail page's entry and a rules chapter,
  `as` an `article`, `section`, or `div`. `sheet--text` is a page of plain text,
  such as a policy, at a readable measure.
- **PageHero** (`PageHero.tsx`, in an island or statically from Astro). The head
  of every page: a sheet tinted from its top left corner in the page's accent
  (`--page-hero-accent`, else `--accent`; `gilt` for the library's own pages), so titles share one left edge.
  Down the left read an `eyebrow`, the `name` as the page's `h1` (or `title` in its place, the
  landing page's logo), an optional `subtitle` (HTML) or `byline` in italics, a
  `summary` that a `summaryLink` can end (a character's "Lore ↓"), an `intro`, and
  `actions`. The `corner` holds whose an entry is, or a tool's main buttons; the `footer`
  runs across the foot and holds what a kind of page has of its own (facts, a level track, contents, what's inside);
  `top` sits above everything. With `image` it holds art. `size` is the title's:
  `tool` for lists, the create page, and account pages, `page` for entries and rules, `cover` for a
  source and the landing page. `inset` makes it the head of the Sheet around it, for an
  entry beside its margin and for account and policy pages; else it's a sheet of its own.
  `site/src/lib/detail/hero-slots.ts` says, by template name, which part
  fills each slot of an entry's.
- **Search field** (`SearchField.tsx`, rendered statically from Astro). A
  boxed input with a search icon and a visually hidden `label`, named by `id`.
  Matching goes through `fold()` in `lib/text.ts`, so every list
  narrows case- and accent-blind. The Library's name search, the preview list's
  search, the filter popovers' Find, the rules page's Find, and the Extensions
  search use it; a form field that submits, with a `name`, is the header's and the
  landing page's search form before its script runs.
- **Preview shell** (`PreviewShell.tsx`). The responsive preview container
  shared by the Gallery preview pane (`PreviewPane.tsx`) and the preview
  list (`PreviewList.tsx`). From `69rem` (`PANE_QUERY`), or where its caller's
  `modal` says, it renders a sticky pane beside the list with a sticky head,
  scrolling body, and optional foot, closing on Escape when given an `onClose`;
  otherwise it renders the shared `Dialog` as a modal sheet, risen from the
  bottom or at its `placement`. Its head is a `PanelHead`. It restores focus via `returnFocus` and
  resets body scroll when `scrollKey` changes.
- **Floating** (`Floating.tsx`). The one non-modal panel placed against an
  anchor, with `trigger` `click` or `hover`. It sits fixed under its anchor,
  `--floating-viewport-margin` inside the viewport and `--floating-gap` from
  the anchor, on `--z-floating`, and follows the anchor as the page scrolls
  or resizes. A click outside it, or Escape, calls `onClose`, with the reason.
  `click` (a popover) keeps to the room below its anchor (`placement="auto"` opens above it when there is more
  room there, and `placement="cover"` does too but covers the anchor when neither side has room to be of use), scrolling on its own up
  to `--popover-width` wide and `--popover-height` high, and takes focus
  itself (`focus={false}` leaves it where it is, for a menu over a text editor), never a field in it, so a phone's keyboard stays down until the
  reader touches one. `hover` (a preview in place) flips above the anchor when
  there is more room there, and is a manual popover, in the top layer, so no
  ancestor (the page header's backdrop blur) can offset its fixed position;
  `topLayer` puts a `click` panel there too, as a Popover's, a Combobox's, and a page form's editor card are.
  `layout` `card` leaves the surface to the one Card inside it, which a library
  entry's preview is. One `.floating` surface (the sheet with a
  strong-rule border, `--popover-radius`, and `--shadow-float`) serves both,
  and the header search's dropdown.
- **Combobox** (`Combobox.tsx`). A box that shows the choice in force and, while it's used, its options in a
  `Floating` list under it, narrowed as the reader types (`rankOptions` in `lib/search/search.ts`); arrow keys move, Enter
  or Tab takes the active one, and Escape closes the list alone. Words that match nothing go back to the choice in force, unless `onText`
  takes them. With `suggest`, the options are only suggestions: every keystroke is the value, as in a text box.
  `PickList` is the same box and list for a popover that holds one choice, and `OptionList` the list alone, which the
  rules-text editor's menus draw. One row is lit, the one Enter takes: `onActive` moves it to the option under the pointer. The list takes no Tab: arrows move through it from its box.
- **Number field** (`NumberField.tsx`). A label (or a `shortLabel` shown in its place, with the label kept as the accessible name) and a boxed whole-number
  input (`type="number"`) held to a `min` and `max`, reporting each valid entry
  at once, held to the range: below it is the minimum, above it the maximum.
  With `steppers`, the browser's increment and decrement controls stay visible.
  Text that holds no number reports nothing. The box shows what was typed until
  focus leaves it, then the value in force. Dragging the label or the box up or
  down scrubs the value (a press that doesn't move still focuses the box); on touch
  the box must be tapped first, and only then does dragging it scrub, so the
  page scrolls freely past an unfocused field. A
  short range moves a step per fixed distance, scaled to the range; a wide range
  takes bigger steps (1, 10, 100, 1000) the longer a stroke runs, and a fall
  slows as the value nears zero. `lib/shared/int.ts` holds the parsing and the clamp,
  `lib/shared/scrub.ts` the scrubbing, and `use-scrub.ts` the gesture, which a page form's
  printed numbers share ([`Scrub`](../site/create.md#page-forms)).
- **Popover** (`Popover.tsx`). A button (`aria-expanded`, `aria-controls`,
  `data-active` while its setting is in force) that opens a `Floating` panel
  named by its `label`, which heads it as a small uppercase label. The panel
  opens below the button by default. `placement` passes the floating panel's
  other placement choices through. Escape
  returns focus to its button, and a click outside closes it. Changing a
  value inside keeps it open, unless its content takes `children` as a
  function and calls the `close` it's given, which closes it and returns
  focus to its button. A type list's filter buttons use
  it ([Gallery](../site/gallery.md#gallery) "Filters"), and so do the toolbar's Sort and
  Type, each holding a radio per choice.
- **Menu** (`Menu.tsx`). A Popover whose panel is a list of actions, one full-width
  button per item, for a row's secondary actions. Arrow keys, Home, and End move
  between items, and a menu opened by a key starts on the item in force, or else the first; choosing one closes the menu, returns focus to its button, and
  runs the action, so an action that opens a dialog hands focus on from there.
  Escape closes it and returns focus. The create page's header folds its
  secondary actions into one ([Create page](create.md#the-create-page)). An item can show its own `content` under its label's name and be
  marked `current`, for a menu that sets one value, such as a damage die.
- **Source band** (`SourceBand.tsx`; its data from `site/src/lib/shared/source-band.ts`). Whose an
  entry is: a band tinted official green (`--color-official-bg`) or homebrew
  brown (`--color-homebrew-bg`), bordered all round in a mid tint of its status
  color with `--source-band-radius`, holding a solid status tag, the source's
  name in bold ink ("SRD 5.2", or "Uncollected homebrew"), and "by <publisher
  or author>" in the status color, all one link to the source's page
  ([Source pages](../site/landing.md#source-pages)). It sizes to its content, never wider
  than its column, and wraps inside it. The preview pane's head shows it. `credit` is
  the same tag, name, and author without the band, in the corner of a detail page's hero
  ([Detail page](../site/detail.md#detail-page)).
- **Volume** (`Volume.astro`, styles in `styles/volume.css`, its words from
  `site/src/lib/shared/volume.ts`). A link drawn as the spine of an antique
  reference book, `415.22` units high at `--volume-unit` a unit, and its
  `width` (`--volume-width-*`) wide, with `--volume-shadow`. Its grounds are
  the binding and an accent in fixed bands: the head band, the title's label,
  and the foot band are the binding. Raised bands cross it at the head band, above and
  below the title's label, and on the foot band (`--volume-cord-*`), each lit
  along its top and casting a crisp shadow below, the label's two tooled with a gilt rule; a gilt hair
  parts the series from the number. All sit at the same heights on every spine,
  so they line up along a shelf. The title is the brightest gilt
  (`--volume-title-shadow`); the series and number are a dimmer gilt. Stacked,
  its shadow is `--volume-stack-shadow`, so it falls the same way. `tone` sets the
  accent: `type`, the `data-type`'s; `binding`, the binding all through;
  `rule`, `--volume-rule-bg`. Three panels hold its title (the heading face in
  small caps), series, and number, each set from bottom to top in gilt at the
  medium weight, an ordinal's suffix raised. A panel's words break into lines
  (`spineLines`): "and" reads "&", each word is capitalized, "&" starts a line
  with the word after it, and words share a line while it holds at most
  `TITLE_LINE` characters in a title, `SERIES_LINE` in a series. The panels
  are hidden from assistive technology; `label`, in visually hidden text, is
  the accessible name.
  Hovered, it rises by `--volume-lift`. `.shelves` holds groups of volumes, each
  a `.shelf`, that wrap as a whole, `--shelf-gap` apart, every row a recess
  over a plank ([The shelf](landing.md#the-shelf)).
- **SectionHeading** (`SectionHeading.astro`), the one section title, at the
  `level` the page gives it. `page`: a small-caps title at
  `--section-title-size`, linking somewhere with `href`, a muted description beside it ("329"), an
  optional action at the far end (a link such as "Browse in the Library →",
  with a hidden context naming its section, or a CopyLinkButton in the
  `action` slot), and a strong rule under them all; on a narrow screen the
  action wraps under the title. With `accent`, the title takes the nearest
  `data-type`'s accent; with `ribbon`, a bookmark ribbon in that accent hangs from
  a rule over them, in place of the rule under. `margin`: a Label over a strong rule, for the detail
  margin's sections and the "other subclasses" list. Landing and source pages,
  rules pages, the lore and Difficulty sections use it
  ([Source pages](../site/landing.md#source-pages)).
- **Contents** (`Contents.astro`), the one in-page table of contents, from
  `items`. `box`: the page's structured summary, its title a Label, its
  chips Chips and its levels LevelBadges. With `disclosure`, the box opens
  from a native summary before a detail page's body
  ([Accordion pages](../site/rules.md#accordion-pages)). `foot`: one run of links
  across a hero's foot, a list-layout rules page's contents. `rail`: the list of links
  down a rule that the detail margin's "On this page" and a rules page's side
  list share, marking the current section with `aria-current`. The sidebar's
  Sidebar is a different component.
- **CopyLinkButton** (`CopyLinkButton.tsx`), the one copy-link control, for a
  `target` (a section id on the page, or a full href; none is the page) and a
  `title` that the toast names. `icon` is a ghost icon alone, `labeled` a
  button reading "Copy link". One helper copies and confirms in the toast
  (`copyLink` in `site/src/lib/shared/copy-link.ts`); the buttons in a rules page's
  static markup carry `data-copy-id` and share one delegated listener.
- **LevelBadge** (`LevelBadge.astro`), the one level marker. `medal`: a small
  word over a number on a timeline, solid or outlined, or empty as a dot; with
  no word, the number alone is a step, as an encounter's stages show it.
  `cell`: one level of the subclass track, a link when it has a target.
  `inline`: the number beside a line of text, in a subclass card or the
  Contents box.
- **Entry row** (`EntryRow.tsx`). One link per entry or rule: its name in
  the body face at weight 500, ellipsized; its key line
  ([Key lines](../site/gallery.md#key-lines)) at the right in its type's accent, in
  Alegreya Sans at `--entry-row-key-size`; and an optional second line in the
  muted ink. With `source`, the row reads in that source's color
  (`--color-official` or `--color-homebrew`) and renders a second line holding a
  status tag and the source's name; `overflow` marks rows past a margin list's
  first eight. Rows sit in a `<ul class="entry-rows">` with a thin rule under
  each, flowing in as many columns as fit at `--entry-rows-min-width` with
  `--entry-rows-gap` between them. Source pages and detail page margins use it.
  From Preact, a row takes an `action`, a control after its link at the row's
  end (`entry-row--action`), as the Collection's Remove
  ([The Collection](../site/collection.md#the-collection)).
  With `rating`, a compact Rating opens the row's line, before its text.
  `EntryRow.tsx` has three more `variant`s. `ledger` is a row of a list a
  reader works through, as Your library's entries
  ([User library](../site/user-library.md#the-page)): the type swatch and name
  (a link, or a button when the caller passes `onOpen`) with a line under them, a status (usually a `Tag`), and actions at
  the right in `--entry-row-ledger-status` and `--entry-row-ledger-actions`
  columns, with any panel the caller passes under the row. In a narrow
  layout the name and metadata can wrap across the full row, followed
  by status and actions. The panel always comes last. `ref` is an object a part
  refers to: an optional thumbnail and a line of inline Markdown, in a
  `RowList` of `variant="ref"` (`entry-rows--ref`), as a roster, a hook, a
  map part, and a spawn-table cell show them. `option` is a listbox row
  (`role="option"`, `aria-selected`), a link or a plain row, its name with the
  query's match underlined, its key line at the right, and the active one
  inverted (`--search-selected-*`): the header search's suggestions and
  Recent Searches' results.
- **Rating** (`Rating.tsx`). An individual review supplies a whole-star
  `value`. A summary supplies its `mean` out of five and an optional `count`,
  computed in `site/src/lib/reviews/summary.ts`. `compact`: a star in `--rating-star`, the
  mean to one decimal, and the count in muted ink. `large`: five filled and
  outline stars, rounded to the nearest whole star, with its text beside it
  when `label` is set. A null mean is a muted dash with a `title`. Each form
  carries its text name for assistive technology ("4.2 out of 5, 5 reviews")
  and hides the glyphs.
- **Rating input** (`RatingInput.tsx`). A visibly labeled `role="group"` of
  five `aria-pressed` buttons, each `--rating-input-size` square. Click or
  arrow keys choose the value from one to five. Pointer hover previews a
  rating until the pointer leaves, keeping the pressed state and keyboard
  tab stop on the chosen value.
- **Dialog** (`Dialog.tsx`). The one modal base, a `<dialog>` over the ink
  scrim, named by its heading (`labelledBy`) or a `label`. `placement` is
  `center` (the caller's own markup, as Recent Searches draws it
  ([Recent Searches](../site/search.md#recent-searches)), with `ComboboxInput` for ARIA
  combobox fields), `right` (the sheet below), or `bottom`. `right` is a
  drawer from the page's right edge, `--modal-drawer-width` wide and the
  full width on phones: the sheet with the float shadow, padded to the safe
  areas, over the ink scrim with `--modal-drawer-blur` behind it. Its `head` is fixed with a thin rule under it, its
  body scrolls, and its optional `foot` is fixed on the raised sheet over a
  thin rule. Escape and the scrim close it, and focus returns to what
  `returnFocus` gives, the control that opened it. Its caller holds whether
  it's open and puts a Close button in the head. With `sample`, it renders a
  still copy in place, not modal, for the style guide. With
  `placement="bottom"`, it rises from the bottom instead, the full width, to
  `--modal-sheet-top` (`10vh`) from the top, its top corners at
  `--modal-sheet-radius` (`14px`). The Collection uses it, its foot holding
  export ([The Collection](../site/collection.md#the-collection)), and `PreviewShell` uses
  the bottom placement below `69rem`.
- **PanelHead** (`PanelHead.tsx`). The head of every preview and panel:
  an eyebrow in the accent, the title at `--panel-title-size` in the display
  face, an optional subtitle, an actions slot, a ghost Close button, and a slot
  below for a source band or buttons. The preview pane, the preview list's
  preview, the hover preview, the Recent Searches preview, and the Collection
  use it. `PreviewBody` is the status text and fragment wrapper under it.
- **Tag** (`Tag.tsx`, rendered statically from Astro). A small uppercase mark in
  Alegreya Sans 700, with `variant`: `status` is "Official" or "Homebrew" in its
  status color on its tint at `--tag-size` and `--tag-radius`, or with `solid`
  in white on its status color, as a source band's; `short` is "HB" or "SRD"
  with the full word as its accessible name (the Library table, Library
  cards); `badge` is a short value, outlined or, with `solid`, filled in the
  accent, and `tone="type"` takes the nearest `data-type` accent (a class's
  ability and save badges, the style guide's type and rarity badges). A source
  page's head, the landing page's source cards, cross-source rows in a detail
  page's margin, and the Library show it. Astro passes `text` where Preact
  passes children.
- **Chip** (`Chip` in `Controls.tsx`). One value as a pill, with `as` for its
  behavior and `tone` for its color. `as`: `toggle` (`aria-pressed`, or with
  `onPress` and no `pressed`, a button that acts when clicked), `link` (to
  `href`), `removable` (a value in force, its label then a ×, named "Remove
  <label>", which `onRemove` removes), or `static`. `tone`: `rule` (the rules
  accent on a slate border, deepening on hover; rule links in detail page
  margins, opened in place by the hover preview), `type` (the
  nearest `data-type` accent), `neutral` (ink on the strong-rule border), or
  `suggestion` (the type accent as an outline over a tint of it: what the create
  forms suggest, which the author may dismiss).
  `layout`: `pill` (the default), or `tag`, a card-stock tag that fills its
  cell: a pointed end dyed in `--chip-tag-dye` (the rules accent unless a
  parent sets it) and punched with an eyelet, cut to a chevron over a gilt
  band, the label centred on raised card with a double rule, and a slim gilt
  tail; the end and tail are hidden from assistive technology (the style
  guide shows it).
  `count` shows a plain Count. Filter value chips, the active filters bar, the
  preview list's Includes chips, Contents box chips, class equipment pills, spell
  preview class chips, and a table's casting-time and class pills use it
  ([Landing page](../site/landing.md#landing-page), [Detail page](../site/detail.md#detail-page)).
- **Toast** (`Toast.astro`, with `showToast(message, options)` in
  `site/src/lib/shared/toast.ts`). It confirms what a reader did, such as collecting,
  copying a link, or resetting filters. The page layout renders the one region
  on every page ([The frame](../site/shell.md#the-frame)): `role="status"`, polite,
  fixed at the bottom center `--toast-offset` above the safe area, in paper on
  ink with the float shadow and `--toast-radius`. `showToast` shows a message
  for 2.6 seconds (`TOAST_MS`), fading and rising in over `--duration-base`;
  a new message replaces the one showing and restarts its time. Hidden, the
  region fades and then leaves the accessibility tree. On a page without the
  region it does nothing. With `{ action: { label, run } }`, such as Undo, the
  message shows its button and stays 5 seconds (`TOAST_ACTION_MS`); the button
  runs the action once and hides the toast. With `{ link: { label, href } }` the
  message shows that link and stays as long. With `sample`, `Toast.astro` renders a still copy in
  place, no live region, for the style guide, with `action` its button too. `tests/site/toast.test.ts`
  checks the timing, replacement, and actions.
- **Keyboard hint** (`Kbd.tsx`). One key as a `<kbd class="kbd">`: Alegreya Sans at
  `--kbd-size` (`0.78em`, so it follows its text), a strong-rule border with a
  `2px` bottom border, and `--kbd-radius` (`4px`), on the sheet in the
  secondary ink. A page renders no `<kbd>` of its own; the scan above fails
  one.
- **Page forms** (`site/src/components/create/page/`). Inline-editing primitives
  for the create forms ([Page forms](create.md#page-forms)):
  `PageForm` (the sheet in a `Sheet` beside the `Margin`, a single open editor
  card, focus back to the line a card closes from, problem-link focus),
  `EditText` (plain line or `RulesField` prose) and `EditList`, `Scrub` (drag up or down,
  ArrowUp/ArrowDown, Shift for 10, typed input, or fixed `steps`), `ToggleChip`,
  `CycleChip`, `AbilityChips`, `AbilityJoin`, `ChipSet`, `ListPick`, `RefList`, `RefPick` (a library ref by name),
  `EditableLine` + `EditorCard` (a popover on desktop, bottom `Dialog` on phone;
  `inline` inside running text), `EntryList`, `GhostAdd`, `RulesDataEditor`,
  and the cards and track the component types share: `StartingEquipmentCard`,
  `FeatureList`, `FeatureCard`, `ArmorField`, `WeaponFields`, `OptionCard`, and `LevelTrack`. They take their colours,
  spacing, and type from the `--create-*` tokens, with `--create-accent` from
  the type's category colour. Shown together in `/styleguide/` via
  `PageFormDemo.tsx`.

## Where the rules live

- `site/src/components/shared/`, with `shared.css`, `card.css`, and
  `media.css`.
- `site/src/components/templates/`, `site/src/rulesets/dnd-5e-2024/templates/`, and `site/src/rulesets/dnd-5e-2024/lib/stat-block-configs.ts`.
- `tests/site/shared-components.test.ts` and the component tests beside it in
  `tests/site/`.
- `site/src/styleguide/StyleGuide.astro`, served at `/styleguide/`.

## Extending

| To | Do |
|---|---|
| Show a pattern somewhere new | Use its component with the caller's data |
| Arrange a component differently for one job | Add a named `layout` or `variant` to it, and show it on `/styleguide/` |
| Render a new kind of table cell | Add an entry to `DataTable`'s cell map |
| Format a new card footer | Add an entry to `FOOTER_FORMATTERS` in `Card.tsx` |
| Give a simple type its sheet | Add a config to `site/src/rulesets/<ruleset>/lib/stat-block-configs.ts` ([Templates](../site/templates.md#templates)) |
| Add a pattern no component covers | Create a general component in `shared/`, add it to [The component set](#the-component-set) and `/styleguide/`, and extend the scan in `tests/site/shared-components.test.ts` |
| Change a component's look everywhere | Its knobs in `tokens/components.css` ([Extending](../styling.md#extending)) |
