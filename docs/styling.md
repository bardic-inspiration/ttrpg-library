# Styling

## Purpose

How the site looks and how that's kept accessible and easy to change. Most
visual changes are an edit to one tokens file, every rendered state can be seen
on one page, and tests catch accessibility regressions.

## Behavior

### Styling system

- Plain modern CSS: custom properties, nesting, cascade layers, and container
  queries. No CSS framework, preprocessor, or CSS-in-JS. The target is the last
  two versions of evergreen browsers.
- Component styles live in each Astro component's scoped `<style>` block. A
  Preact island can't carry one, so its styles sit in one stylesheet beside its
  components, imported by the island (`components/gallery/gallery.css`, and
  `components/gallery/card.css` for the Library's card wherever it shows) and
  linted like any other.
- Global styles are a small, fixed set of files in `site/src/styles/`, loaded in
  this layer order:

  ```css
  @layer reset, tokens, base, layout, components, utilities, overrides;
  ```

  Each scoped `<style>` block wraps its rules in `@layer components { … }`,
  because unlayered styles would beat every layer. `overrides.css` is an empty
  file reserved for quick experiments, which always win without specificity
  fights.
- Class names are stable, readable, and component-scoped
  (`.statblock__header`, `.card__summary`), so an experiment can target
  anything.

### Tokens

| File | Holds | Edit it to change |
|---|---|---|
| `tokens/primitives.css` | Raw values: palette, font families, type scale, spacing, radii, shadows, durations | The palette or the scales |
| `tokens/semantic.css` | Meanings mapped to primitives: `--color-bg`, `--color-text`, `--color-accent`, `--color-callout-bg`, `--font-heading`, `--space-card`, … | What a role looks like |
| `tokens/components.css` | Per-component knobs that default to semantic tokens: `--statblock-rule-color`, `--card-min-width`, `--grid-gap`, `--table-*`, `--callout-*`, `--tabs-*`, `--segmented-*`, `--slider-*`, `--class-*`, `--subclass-*`, … | One component's look without touching its code |
| `tokens/content.css` | Data-driven accents: one variable per registered entry type (`--accent-subclass`, …), item rarity, and spell school (`--school-*`) | Type, rarity, and school colors |
| `tokens/print.css` | Print sizing and margins for the wide and narrow print layouts, and the page-width breakpoint between them ([Print layout](export.md#print-layout)) | Print density, margins, or the breakpoint |

- **Components use only semantic, component, and content tokens**, never
  primitives or literal values. A color, font, size, spacing, radius, shadow, or
  duration written as a literal outside `tokens/` fails Stylelint in
  `npm run check`: hex, named, and functional colors, length and time units,
  and literal font families, weights, line heights, and shadows. Percentages,
  viewport units, `0`, `auto`, and keywords are allowed.
  `tests/stylelint.test.ts` proves each rule fires.
- **Accents come from data attributes**, not per-type CSS. Cards and stat
  blocks carry `data-type` (and `data-rarity` for items), and one rule maps each
  to `--accent`. Spell school seals, dots, and chips carry `data-school`, mapped
  to `--school-color`. Every registered type has its accent in `content.css`, and its
  mapping rule; `tests/site/accents.test.ts` fails when one is missing. The
  contents sidebar's swatches read it too. Tokens built on `--accent` are re-declared on
  `[data-type]` and `[data-rarity]`, so each element takes its own accent.
- **Layout values are tokens too**: card minimum width, gaps, stat-block column
  gap, and container-query breakpoints. The frame's breakpoint (`56rem`) is one
  media query in `tokens/components.css` that switches the frame's knobs
  (`--shell-columns`, the contents sidebar's and drawer's position, the menu
  button's display, and the top bar's grid; [The frame](site.md#the-frame)),
  the type list's (`40rem`) switches the toolbar's and
  detail hero actions' knobs (`--toolbar-name-width`, `--toolbar-filters-wrap`,
  `--toolbar-filters-overflow`, `--active-hint-display`, and
  `--detail-action-flex`), the wide hero aside breakpoint (`48rem`) sets
  `--detail-hero-aside-columns`, and the detail page's (`74rem`) switches the sheet
  and sticky margin (`--detail-columns`, `--detail-margin-*`), since a media
  query can't read a custom property. The list's table hides its priority
  columns by two container queries on its results (`46rem`, then `34rem`),
  which set `--list-p2-display` and `--list-p1-display`
  ([Gallery](site.md#gallery) "The table"), and a detail sheet switches
  creatures to two columns from `42rem` (`--creature-columns`,
  `--creature-column-rule`, `--ability-strip-columns`) and narrow sheets to
  three ability boxes across below `30rem` ([Detail page](site.md#detail-page)).

### Palette

- The site has one palette: warm paper and ink. Its colors are one set of
  semantic tokens (and type, rarity, and spell school colors) on `:root`, with no theme
  attribute, no `prefers-color-scheme` block, and no theme switch. Screen,
  print, and PNG capture all render with it. `tests/site/palette.test.ts`
  fails if a theme attribute or color-scheme query returns to the site's
  source.
- **The frame's colors** ([The frame](site.md#the-frame)): the **binding**,
  the contents sidebar's dark ground (`--color-binding`), its raised ground for
  hover and the current link, its rule, ink, muted ink, title ink, a focus color
  that shows on it, and a **gilt** (`--color-gilt`) for the current link's bar
  and the ruleset line; the **desk** (`--color-desk`), the main column's
  ground, a step darker than the page surface; the **sheet**
  (`--color-sheet`, `#fdfbf6`), the lighter paper lists, detail pages, and
  rules pages sit on, with a **raised sheet** (`--color-sheet-raised`) for
  bars and feet on it, an **inset sheet** (`--color-sheet-inset`) for empty
  badges and tracks, and a **callout ground** (`--color-callout-bg`, a light
  sea tint) for callout boxes; and the **official** and **homebrew** colors, a green
  and a brown, each with its tinted ground (`--color-official-bg`,
  `--color-homebrew-bg`), for status tags, source badges, and cross-source
  tags, a mid tint (`--color-official-rule`, `--color-homebrew-rule`) for a
  source band's border, white (`--color-on-status`) for the word on a solid
  status tag, and the **homebrew spine** (`--color-homebrew-spine`) for a
  homebrew source card's spine.
- **Inks and rules:** the ink (`--color-text`, `#1f1c18`) for body text; the
  **secondary ink** (`--color-text-secondary`) for summaries, sample names,
  and table cells; the **muted ink** (`--color-text-muted`) for counts,
  descriptions, and second lines, which reaches 4.5:1 on the desk and the
  sheet; the **thin rule** (`--color-rule`) between rows and around sheets,
  and the **strong rule** (`--color-rule-strong`) under section heads.
- **Focus and confirm:** the focus color (`--color-focus`, `#2b67a8`) rings
  focus on the desk and the sheet; the **confirm** green (`--color-confirm`)
  grounds a pressed primary button.
- **On the accent and the ink:** white (`--color-on-accent`) for a count
  badge's number on the accent red, and the **deep ink** (`--color-ink-deep`,
  black) under a hovered primary button.
- **The rules accent** (`--accent-rule`, the condition slate) marks rule
  links, and is the accent for rule chips and rules pages.
- **Shadows and radii:** the **sheet shadow** (`--shadow-sheet`, which
  `--shadow-card` reads) under sheets, tiles, and cards, and the **float
  shadow** (`--shadow-float`, which `--shadow-raised` reads) under popovers,
  panes, and drawers. Sheets take `--radius-sheet` (`4px`), tiles and cards
  `--radius-card` (`6px`), controls
  `--radius-control` (`7px`), popovers and joined list sheets
  `--radius-popover` (`10px`), and status tags `--radius-tag` (`3px`).
- **Type and school accents:** every registered type (including `--accent-subclass`
  for subclasses) has its own accent reaching 4.5:1 on the sheet and the desk,
  and the eight spell schools (`--school-*`) reach 4.5:1 against white.

### Visual direction

- **Feel:** a clean reference book: warm paper surfaces, dark ink text, thin
  colored rules between stat-block sections, small-caps headings. The design is
  original; it doesn't reproduce official book art, textures, ornaments, or
  logos.
- **Typefaces:** the Alegreya superfamily (OFL), self-hosted via `@fontsource`:
  - the **display face** (`--font-display`): Alegreya at weight 500
    (`--font-weight-display`), tight leading, tracked `-0.01em`
    (`--display-tracking`), for page titles: every `h1`;
  - **small caps** (`--font-heading`, Alegreya SC): other headings, section
    heads, and stat-block labels;
  - Alegreya for body and rules text, and Alegreya Sans for controls, badges,
    counts, key lines, and labels.

  Uppercase labels, such as the contents sidebar's group headings, are
  Alegreya Sans at the small step, letter-spaced (`--label-tracking`). Only
  weights 400, 500, 700, and 400 italic load. Self-hosting keeps PNG captures
  faithful.
- **Title sizes** are tokens: the landing page's title (`--title-landing`), a
  list, source, or rules page's (`--title-page`, which `--text-h1` reads), and
  a detail page's name (`--title-detail`).
- **Label:** the `label` utility, a small uppercase label (a card's type key, a
  margin heading, a hero strip's name, a filter popover's title, a sidebar
  group, a table head) in Alegreya Sans 700, letter-spaced. One recipe, three
  sizes: `--label-size` (0.8rem), `--label-size-sm` (`.label--sm`, 0.75rem, for
  the margin, strips, and table heads) and `--label-size-xs` (`.label--xs`,
  0.625rem, inside a badge). Its color is `--label-color`, the muted ink;
  `.label--accent` sets the accent for a type key. A table head reads Label
  `sm` on the raised sheet (muted passes 4.5:1 there).
- **Meta:** the `meta` utility, a line of detail under or beside a title (a
  card's footer, a preview's footer, provenance, the pager line) in Alegreya
  Sans at `--meta-size`, in `--meta-color` (the muted ink); `.meta--secondary`
  uses the secondary ink for a summary.
- **Numbers** in counts and key lines are tabular.
- **Type scale:** a modular scale (ratio 1.2), `--font-size--1` to
  `--font-size-5`, fluid with `clamp()` on screen and fixed point sizes in
  print.
- **Icons:** a few Lucide icons (ISC) inlined as SVG components in
  `site/src/icons/`, colored with `currentColor`. Entry types have no icons.
- **Dice:** a die value shown as the die's shape with its number on it
  (`site/src/icons/Die.tsx`), in the type's accent, where a hit die is shown
  (a class table's column and a class page's at-a-glance strip), and as the
  header of any table column that names a die (`d8`, or `1d8`), whether a
  pipe table in text or a spawn table's roll, and in a piece of equipment's
  lines (a weapon's damage and versatile die). The shapes
  keep their sizes relative to each other: a bigger die draws bigger.

### Hierarchy and standards

The style guide's standards, which the tokens implement and `/styleguide/`
shows.

- **Text roles.** Each role reads one semantic token:

  | Role | Token | Size |
  |---|---|---|
  | Display (unused by pages today) | `--text-display` | Step 5 |
  | Page title, `h1` | `--text-h1` | `--title-page` |
  | Page section, `h2` | `--text-h2` | Step 3 |
  | Subsection, `h3` | `--text-h3` | Step 2 |
  | Minor heading, `h4` | `--text-h4` | Step 1 |
  | `h5` and `h6` | `--text-h5`, `--text-h6` | Step 0 |
  | Body and rules text | `--text-body` | `1.0625rem` on screen |
  | Labels, counts, badges, notes, the footer | `--text-small` | Step −1 |
  | Label, uppercase | `--label-size`, `--label-size-sm`, `--label-size-xs` | 0.8, 0.75, and 0.625rem |
  | Meta | `--meta-size` | `--text-small` |
  | Section title | `--section-title-size` | 1.35rem |
  | Card title | `--card-title-size`, `--card-title-size-compact` | 1.3rem, 1.15rem |
  | Panel title | `--panel-title-size` | 1.65rem |

- **Headings.** A page has one `h1`, its title. A page heading's size comes
  from its level, in `base.css`. A component's own headings (a card's name, a
  stat block's name and section headings) take their level from where the
  component nests (`Heading.astro`), so their size comes from a component
  token instead: `--card-title-size`, `--statblock-title-size`,
  `--statblock-heading-size`. The site title and a detail page's summary line
  read `--site-title-size` and `--entry-summary-size`. Headings use
  `--font-heading` (small caps) at the label weight and the tight leading,
  but an `h1`, which is in the display face.
- **Stat block sections.** Every section heading inside a stat block carries
  the `statblock-heading` class, which `StatBlock.astro` styles once: the
  stat block heading font, the entry's accent, and `--statblock-heading-size`.
  That covers a creature's Traits and Actions, an item's Spells, a class's,
  subclass's, or species' sections (an `Accordion`'s `headingClass`), and the
  name of a stat block embedded in an item or spell (`StatBlockHeader`'s
  `section`), which reads as a section of the entry that holds it. A section
  nested in one, such as a class feature under Class Features or an embedded
  stat block's Actions, adds `statblock-heading--nested` and reads
  `--statblock-subheading-size`, a step smaller (the `h5` role). On screen,
  stat-block sections read `--statblock-screen-heading-size` (`1.3rem`) over a
  35% accent rule and nested ones `--statblock-screen-subheading-size`
  (`1.1rem`) with no rule; print and capture keep the role sizes, and the print
  view maps each role token to its print size
  ([Print layout](export.md#print-layout)).
- **Rhythm.** The gap a flow of siblings takes is one of four tokens, aliases
  of the spacing scale:

  | Token | Between |
  |---|---|
  | `--flow-line` | A label and its value, a heading and the list under it |
  | `--flow-text` | Paragraphs and list items of one text |
  | `--flow-block` | Blocks of one section: a stat block and its notes, accordion sections, a rules group's members, the main column's children |
  | `--flow-section` | A page's sections: a detail page's parts, a rules page's sections |

  Inside a component (a card, a stat block, a control), its own gaps read
  the `--space-*` scale or its component tokens.
- **Underlines.** A link in running text (rules text, lore, summaries, ref
  lists) reads in the text's own color, underlined in its accent at 60%
  (`--link-accent`: the nearest `data-type`'s accent), so it never relies on
  color alone; a link to a rules page is underlined dotted in the rules
  accent. Hovered, it takes its accent with a faint tint of it behind. Links
  in headings (card titles among them), in a `nav` (the contents sidebar, the
  breadcrumb, a page's table of contents), in the top bar, and in entry rows
  read in ink and underline only on hover and focus; an entry row underlines
  its name alone, in its type's accent. One rule in `base.css` sets this; a
  component doesn't set a link's underline itself.
  `tests/site/hierarchy.test.ts` checks the heading sizes, the display face
  on every `h1`, the stat block section headings in screen and print, the
  rhythm tokens, and the underline rule.

### Shared components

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

- **Disclosure** (`Disclosure.tsx`, and `Disclosure.astro` for Astro pages,
  with the same markup). One toggle, with the chevron on its left, pointing
  right when closed and turning down when open. `DisclosureButton` opens a
  panel it names with `aria-controls`; it can show only its chevron
  (`iconOnly`), with its label as its accessible name, and takes an optional
  `buttonRef` so a caller can return focus when its panel closes. `Details` is a
  `<details>` whose `<summary>` is the toggle. Accordion sections and the export report
  use it.
- **Throughline list** (`.throughline`, in `shared.css`). A bullet list as small
  dots on a thin line, each item's lead-in term (bold or bold italic) over its
  text: smaller and lighter than the timeline. A rules page's markdown bullet
  lists render as one (`renderMarkdown`'s `throughline` option).
- **Facts** (`Facts.astro`, `FactsCell.astro`). The one label/value display, from
  `PropertyLine[]`. `lines` is the stat block's definition list; `tiles` is an
  auto-fit grid of cells (hero strips, preview traits, module facts). Its slot takes
  rows of its own content.
- **DataTable** (`DataTable.tsx`). The one table, configured by `columns`.
  `layout` picks one of three: `list` is the Library's table (sortable,
  selectable rows, bookmarks, grouping; columns are the registry's
  `ColumnDef`); `static` is a read-only table of `columns` and `rows`, in the
  markdown tables' box and head, with optional `zebra`, `hover`, `compact`
  density, and `scroll` row and box styles, and a `divider` row (one cell across
  the table, on its own background, naming the rows after it), used by rules, spell, spawn,
  level, and calculator tables; `ability-strip` is a creature's or
  character's six scores as a strip of boxes on screen, keeping the plain
  table for print. A cell renders by its `kind` through one map in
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
  tagline, with room for rows under it; subclass cards use it. `tile` is the
  name in the accent, a Meta line, and a Count; the landing page's Chapters
  use it. `source` is a spine label beside a `SourceSummary` (Tag, name,
  by-line, and TypeBar), which the source page's title block also uses. A
  footer formatter for a type's `card.footer` path is an entry in
  `FOOTER_FORMATTERS`. Astro renders a card statically, passing its Tag and
  Count as the `tag` and `count` slots.
- **CardCollection** (`CardCollection.tsx`). The one grid or carousel of cards:
  `layout` `grid` (as many columns as fit `--card-min-width`) or `carousel`
  (a `Carousel` named by `label`). Given `cards` (the Library's card data) it
  renders Library cards with their names at heading `level` and bookmarks
  kept in step with the Collection when `bookmarks` is set; given children,
  they are its `<li>` items. A page sets `--card-min-width` on a collection
  to resize its columns.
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
  ([Gallery](site.md#gallery) "The preview pane").
- **Carousel** (`Carousel.tsx`). One row of items (its children, each an
  `<li>`) that scrolls sideways, snapping to each item's start and swiped on
  touch, at `--carousel-item-width` per item and `--carousel-gap` apart. It's
  a region named by its `label`, described as a carousel. While the row
  overflows, Previous and Next icon buttons under it step it one item and
  wrap around at either end; without script, or while everything fits, it's
  the row alone. A swipe or an arrow key in the row doesn't page the detail
  page's set. A module's preset characters use it
  ([Kit parts](site.md#kit-parts)).
- **Buttons** (`Button.tsx`, and `Button.astro` for Astro pages). A fixed set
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
  count, the sidebar, the landing tiles, the margin headings, a page's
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
    ([Display](content-model.md#display)).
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
- **Slider** (`Slider.tsx`, and `Slider.astro` for Astro pages, with the same
  markup). A native range input (`<input type="range">`) with its label,
  optional `valueText`, and optional `ticks` marks, styled with `--slider-*`
  and taking the enclosing `--accent`. `ClassProgression` uses it.
- **Tabs** (`Tabs.astro`, with progressive
  enhancement via `initTabs` in `site/src/lib/tabs.ts`). A horizontal WAI-ARIA
  tablist (`role="tablist"`, `role="tab"`, `role="tabpanel"`) with roving
  `tabindex`, `ArrowLeft`/`ArrowRight`/`Home`/`End` navigation, optional `count`
  and `sublabel`, and an accent underline (`--tabs-*`). `Tabs.astro` renders
  its tablist hidden and every panel visible under `.tabs__fallback-label`
  without JavaScript and in print, revealing the tablist when `initTabs` runs.
  Class spell lists and detail margin `Referenced by` sections use it.
- **Callout** (`Callout.astro`). `variant` is `note` or `read-aloud`. `note` is
  a tinted inset box (`--callout-bg`) with `--callout-*` padding and radius and
  an optional uppercase title in `--accent` (`<p class="callout__title">`,
  using no heading tags so detail-page outlines stay clean); spell cards and
  previews, and a class's Multiclassing box, use it. `read-aloud` is the boxed
  text a module or encounter reads out, with an accent bar
  (`--kit-read-aloud-*`), in italics on screen.
- **Sheet** (`Sheet.astro`, and `Sheet.tsx` for islands). The raised page
  surface (`--sheet-*`) under a detail page's entry and a rules chapter,
  `as` an `article`, `section`, or `div`.
- **PageHero** (`PageHero.astro`). The head of a sheet: an `eyebrow`, the
  `name` as the page's `h1`, an optional `subtitle` (HTML) and `summary`, and
  the accent bar under them (`--page-hero-accent` over `--accent`). Its slots
  are `top`, `intro`, `actions`, `aside`, and `footer`, and with `image` it holds
  art. A detail page's hero is `wide` for classes, subclasses, and modules, and
  `site/src/lib/hero-slots.ts` says, by template name, which hero part
  fills each slot. A rules page uses it for its
  title block.
- **Search field** (`SearchField.tsx`, rendered statically from Astro). A
  boxed input with a search icon and a visually hidden `label`, named by `id`.
  Matching goes through `fold()` in `site/src/lib/fold.ts`, so every list
  narrows case- and accent-blind. The Library's name search, the rules list's
  search, the filter popovers' Find, the rules page's Find, and the Extensions
  search use it; a form field that submits, with a `name`, is the header's and the
  landing page's search form before its script runs.
- **Preview shell** (`PreviewShell.tsx`). The responsive preview container
  shared by the Gallery preview pane (`PreviewPane.tsx`) and the rules
  list (`RulesList.tsx`). From `69rem` (`PANE_QUERY`), it renders a
  sticky pane beside the list with a sticky head, scrolling body, and optional
  foot, closing on Escape; below `69rem`, it renders the shared `Dialog` risen
  from the bottom as a modal sheet. Its head is a `PanelHead`. It restores focus via `returnFocus` and
  resets body scroll when `scrollKey` changes.
- **Floating** (`Floating.tsx`). The one non-modal panel placed against an
  anchor, with `trigger` `click` or `hover`. It sits fixed under its anchor,
  `--floating-viewport-margin` inside the viewport and `--floating-gap` from
  the anchor, on `--z-floating`, and follows the anchor as the page scrolls
  or resizes. A click outside it, or Escape, calls `onClose`, with the reason.
  `click` (a popover) keeps to the room below its anchor, scrolling on its own up
  to `--popover-width` wide and `--popover-height` high, and takes focus
  itself, never a field in it, so a phone's keyboard stays down until the
  reader touches one. `hover` (a preview in place) flips above the anchor when
  there is more room there. One `.floating` surface (the sheet with a
  strong-rule border, `--popover-radius`, and `--shadow-float`) serves both,
  and the header search's dropdown.
- **Popover** (`Popover.tsx`). A button (`aria-expanded`, `aria-controls`,
  `data-active` while its setting is in force) that opens a `Floating` panel
  named by its `label`, which heads it as a small uppercase label. Escape
  returns focus to its button, and a click outside closes it. Changing a
  value inside keeps it open. A type list's filter buttons use
  it ([Gallery](site.md#gallery) "Filters"), and so do the toolbar's Sort and
  Type, each holding a radio per choice.
- **Source band** (`SourceBand.tsx`, and `SourceBand.astro` for Astro pages,
  with the same markup; its data from `site/src/lib/source-band.ts`). Whose an
  entry is: a band tinted official green (`--color-official-bg`) or homebrew
  brown (`--color-homebrew-bg`), bordered all round in a mid tint of its status
  color with `--source-band-radius`, holding a solid status tag, the source's
  name in bold ink ("SRD 5.2", or "Uncollected homebrew"), and "by <publisher
  or author>" in the status color, all one link to the source's page
  ([Source pages](site.md#source-pages)). It sizes to its content, never wider
  than its column, and wraps inside it. A detail page opens with it above the
  sheet and margin ([Detail page](site.md#detail-page)).
- **SectionHeading** (`SectionHeading.astro`), the one section title, at the
  `level` the page gives it. `page`: a small-caps title at
  `--section-title-size`, a muted description beside it ("329"), an
  optional action at the far end (a link such as "Browse in the Library →",
  with a hidden context naming its section, or a CopyLinkButton in the
  `action` slot), and a strong rule under them all; on a narrow screen the
  action wraps under the title. With `accent`, the title takes the nearest
  `data-type`'s accent. `margin`: a Label over a strong rule, for the detail
  margin's sections and the "other subclasses" list. Landing and source pages,
  rules pages, the lore and Difficulty sections use it
  ([Source pages](site.md#source-pages)).
- **Contents** (`Contents.astro`), the one in-page table of contents, from
  `items`. `box`: the page's structured summary, its title a Label, its
  chips Chips and its levels LevelBadges
  ([Accordion pages](site.md#accordion-pages)). `rail`: the list of links
  down a rule that the detail margin's "On this page" and a rules page's side
  list share, marking the current section with `aria-current`. The sidebar's
  Contents menu is a different component.
- **CopyLinkButton** (`CopyLinkButton.tsx`), the one copy-link control, for a
  `target` (a section id on the page, or a full href; none is the page) and a
  `title` that the toast names. `icon` is a ghost icon alone, `labeled` a
  button reading "Copy link". One helper copies and confirms in the toast
  (`copyLink` in `site/src/lib/copy-link.ts`); the buttons in a rules page's
  static markup carry `data-copy-id` and share one delegated listener.
- **LevelBadge** (`LevelBadge.astro`), the one level marker. `medal`: a small
  word over a number on a timeline, solid or outlined, or empty as a dot; with
  no word, the number alone is a step, as an encounter's stages show it.
  `cell`: one level of the subclass track, a link when it has a target.
  `inline`: the number beside a line of text, in a subclass card or the
  Contents box.
- **Entry row** (`EntryRow.astro`, and `EntryRow.tsx` for islands, with the
  same markup). One link per entry or rule: its name in
  the body face at weight 500, ellipsized; its key line
  ([Key lines](site.md#key-lines)) at the right in its type's accent, in
  Alegreya Sans at `--entry-row-key-size`; and an optional second line in the
  muted ink. With `source`, the row reads in that source's color
  (`--color-official` or `--color-homebrew`) and renders a second line holding a
  status tag and the source's name; `overflow` marks rows past a margin list's
  first eight. Rows sit in a `<ul class="entry-rows">` with a thin rule under
  each, flowing in as many columns as fit at `--entry-rows-min-width` with
  `--entry-rows-gap` between them. Source pages and detail page margins use it.
  From Preact, a row takes an `action`, a control after its link at the row's
  end (`entry-row--action`), as the Collection's Remove
  ([The Collection](site.md#the-collection)).
  `EntryRow.tsx` has two more `variant`s. `ref` is an object a kit part
  refers to: an optional thumbnail and a line of inline Markdown, in a
  `RowList` of `variant="ref"` (`entry-rows--ref`), as a roster, a hook, a
  map part, and a spawn-table cell show them. `option` is a listbox row
  (`role="option"`, `aria-selected`), a link or a plain row, its name with the
  query's match underlined, its key line at the right, and the active one
  inverted (`--palette-selected-*`): the header search's suggestions and
  Recent Searches' results.
- **Dialog** (`Dialog.tsx`). The one modal base, a `<dialog>` over the ink
  scrim, named by its heading (`labelledBy`) or a `label`. `placement` is
  `center` (the caller's own markup, as Recent Searches draws it
  ([Recent Searches](site.md#recent-searches)), with `ComboboxInput` for ARIA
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
  export ([The Collection](site.md#the-collection)), and `PreviewShell` uses
  the bottom placement below `69rem`.
- **PanelHead** (`PanelHead.tsx`). The head of every preview and panel:
  an eyebrow in the accent, the title at `--panel-title-size` in the display
  face, an optional subtitle, an actions slot, a ghost Close button, and a slot
  below for a source band or buttons. The preview pane, the rules list's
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
  accent on a slate border, deepening on hover; rule links in Quick reference
  and detail page margins, opened in place by the hover preview), `type` (the
  nearest `data-type` accent), or `neutral` (ink on the strong-rule border).
  `count` shows a plain Count. Filter value chips, the active filters bar, the
  rules list's Includes chips, Contents box chips, class equipment pills, spell
  preview class chips, and a table's casting-time and class pills use it
  ([Landing page](site.md#landing-page), [Detail page](site.md#detail-page)).
- **Toast** (`Toast.astro`, with `showToast(message)` in
  `site/src/lib/toast.ts`). It confirms what a reader did, such as collecting,
  copying a link, or resetting filters. The page layout renders the one region
  on every page ([The frame](site.md#the-frame)): `role="status"`, polite,
  fixed at the bottom center `--toast-offset` above the safe area, in paper on
  ink with the float shadow and `--toast-radius`. `showToast` shows a message
  for 2.6 seconds (`TOAST_MS`), fading and rising in over `--duration-base`;
  a new message replaces the one showing and restarts its time. Hidden, the
  region fades and then leaves the accessibility tree. On a page without the
  region it does nothing. With `sample`, `Toast.astro` renders a still copy in
  place, no live region, for the style guide. `tests/site/toast.test.ts`
  checks the timing and replacement.
- **Keyboard hint** (`Kbd.tsx`, and `Kbd.astro` for Astro pages, with the
  same markup). One key as a `<kbd class="kbd">`: Alegreya Sans at
  `--kbd-size` (`0.78em`, so it follows its text), a strong-rule border with a
  `2px` bottom border, and `--kbd-radius` (`4px`), on the sheet in the
  secondary ink. A page renders no `<kbd>` of its own; the scan above fails
  one.

### Accessibility

Target: WCAG 2.2 AA.

- **Contrast.** Text, muted text, accent, and every type and rarity color
  reach 4.5:1 or more on `--color-bg` and `--color-surface`;
  `--color-control-border` and `--color-focus` reach 3:1 or more. Every type's
  accent, text, and muted text reach 4.5:1 on the sheet and the desk, the
  official and homebrew colors on their tinted grounds (the status tags),
  white on the official and homebrew colors (a solid status tag), the ink on
  their tinted grounds (a source band's name), and the binding's inks on the
  sidebar, with its focus color at 3:1. The ink,
  secondary and muted inks, focus color, and rules accent reach 4.5:1 on the
  desk, the sheet, and the raised sheet, the sheet on the confirm green, and
  the gilt on the homebrew spine. The sheet reaches 4.5:1 on the ink and the
  deep ink (a primary button and the toast), white on the accent (a count
  badge), white on every `--school-*` token, the ink and spell accent on
  `--color-callout-bg`, `--accent-class` on `--pine-50`, pill/tag pairs, and
  the muted ink on the inset sheet (a zero count). `tests/site/accents.test.ts`
  checks these. Axe checks rendered contrast when `npm run a11y` runs
  before a release.
- **Color is never the only signal.** Rarity, type, and concentration and
  ritual badges always carry a text label.
- **Keyboard.** Every control is reachable and operable by keyboard, in visual
  order. Focus is always visible through a shared `--focus-ring`. Escape closes
  popovers.
- **Semantics.** The gallery's result count is announced in a polite live region.
  A type list's toolbar holds Source and the type's filters: a toggle filter is
  an `aria-pressed` button in the toolbar, and every other filter is a button
  that opens a non-modal popover holding its labelled checkboxes,
  `aria-pressed` chips, or range Min and Max inputs (with a Find field above
  long checkbox lists and comboboxes); each count reads as "<n> entries". Off a
  type's page (such as the style guide), the Type control is a popover of radios.
  Art takes alt text from the entry name.
- **Motion.** Every transition and animation the site adds is instant under
  `prefers-reduced-motion: reduce`. They use duration tokens, which become
  `0ms` there; Stylelint keeps literal durations out of the site's CSS, and
  `tests/site/motion.test.ts` checks every duration token, and fails a source
  under `site/src/` that adds motion no token reaches: smooth scrolling or a
  scripted animation (`.animate()`).
- **Zoom and reflow.** Layouts work at 320 CSS px wide and at 200% zoom without
  horizontal scrolling. Data tables scroll inside their own box.
- **Automated check.** `npm run a11y` runs axe-core through Playwright on the
  built site and fails on any
  serious or critical violation. It serves `site/dist` under the site base and
  checks each ruleset's landing page.
  From `library.json` it adds the first record's type's page filtered to its
  first facet value, the first detail page of each type that has an
  entry, and the print view of those entries, checked once loaded (with
  `window.print` stubbed). Then it checks every rules page in each ruleset's
  `rules/pages.json`, and every
  source page `site/dist` holds ([Source pages](site.md#source-pages)). On the
  first detail page at 390px it also checks the contents drawer
  (`scripts/a11y/drawer.ts`): Tab reaches no link of the closed drawer, opening
  it moves focus to its first link, and Escape returns focus to the menu
  button ([The frame](site.md#the-frame)). On the filtered type's page, at
  390 and 1440px, it collects the first card by its bookmark, opens the
  Collection's drawer, and checks the page with it open
  (`scripts/a11y/collection.ts`); focus must move into the drawer, and Escape
  must close it and return focus to the Collection button
  ([The Collection](site.md#the-collection)). On the same page, at 390 and
  1440px, it opens a filter's popover and checks the page with it open
  (`scripts/a11y/popover.ts`); focus must move into it, and Escape must
  return focus to its button. At 1440 and 820px it presses Enter on the first
  row or card and checks the page with the preview open, a pane and then a
  sheet (`scripts/a11y/preview.ts`); the row must read selected, and Escape
  must close the preview and return focus to the row
  ([Gallery](site.md#gallery) "The preview pane"). It also checks the search
  field's dropdown open, the Recent Searches modal open, a rule preview dialog open, and a rules page with Find in use
  (`scripts/a11y/lookup.ts`). It launches
  Playwright's Chromium, and retries with `/opt/pw-browsers/chromium` if that
  fails and the path exists, as in cloud sessions. CI doesn't run it; the session
  runs it as part of the review before a release ([Releases](workflow.md#releases)).
- **No manual review.** The project has one owner and no manual screen-reader
  or keyboard audit. What axe can't check is held to the rules above when the
  code is written.

### Refinement workflow

- **Style guide.** `/styleguide/` (unlinked, `noindex`; the source is
  `site/src/styleguide/StyleGuide.astro`, added as a route only in the repo's
  own build, [Library root](site.md#library-root)) renders from the test
  fixtures: every token as a swatch or sample; the type scale and typefaces;
  the heading levels, the link underlines, and the rhythm; the shared
  components in their states (`Segmented`, `Slider`, `Tabs`, `Callout`,
  and the rest);
  every template in each mode, with print previews in the wide and narrow print layouts; gallery
  cards with and without art; filter controls in their states; and the Collection
  drawer in its populated (with export controls) and empty states. Edit a
  token, and every affected
  surface updates under `npm run dev`.
- **Stress fixtures:** a creature with legendary actions and spellcasting, a
  long item, a cantrip and a 9th-level spell, and a very long name. Layouts
  are judged against the hard cases.
- **Snapshots on demand.** `npm run snapshots [label]` captures the style guide,
  the home page (the first entry's ruleset's landing page), key type list pages
  (`class` and `spell`), list-layout rules pages (`conditions`), and one detail page per
  type from the built site, full-page at 390, 820, and 1440px wide (an 800px viewport height), into the git-ignored
  `snapshots/<label>/` folder as `<page>-<width>.png`. These are the widths
  UI screenshots show ([UI screenshots](workflow.md#ui-screenshots)). A label is one
  plain folder name; without one it's the current UTC time. It's not a CI
  gate, so deliberate design changes never fight a failing snapshot test.
- **Audits.** The [`ui-review`](../.claude/skills/ui-review/SKILL.md) skill
  judges chosen page types on the built site at the same three widths, scores
  each component from 1 to 10 on consistency, clarity, mobile and desktop
  legibility, navigation, and aesthetics, and files one `ui` issue per page
  type, a table of scores, issues, and suggestions, for the owner to direct.
  It builds nothing; each direction becomes its own issue or spec amendment.
- **UI changes are dev work**, on `dev/` branches, labeled `ui` automatically.
  Routines never touch `site/`; the lane check rejects it.

## Where the rules live

- `site/src/styles/`: the layers and `tokens/`.
- `stylelint.config.mjs` and `tests/stylelint.test.ts`.
- `site/src/components/shared/` and `tests/site/shared-components.test.ts`.
- `tests/site/motion.test.ts`, `tests/site/palette.test.ts`, and
  `site/src/lib/design-tokens.ts`.
- `scripts/a11y/`, `scripts/snapshots/`, and `scripts/browser/`.

## Extending

| To change | Edit |
|---|---|
| A role's color | `tokens/semantic.css` |
| The palette everywhere | `tokens/primitives.css` |
| A type, rarity, or spell school color | `tokens/content.css` |
| Fonts or the type scale | `tokens/primitives.css` (families and scale) and `semantic.css` (roles) |
| A heading level's size or the rhythm | `tokens/semantic.css` (`--text-h*`, `--flow-*`) |
| A component heading's size | `tokens/components.css` (`--card-title-size`, `--statblock-*-size`, …) |
| Card size, grid density, gaps | `tokens/components.css` |
| Print density, margins, or the page-width breakpoint | `tokens/print.css` |
| Stat-block structure or order | The template's parts in `site/src/components/templates/` |
| A disclosure, button, card link, control, slider, tabs, callout, section head, entry row, or status tag, everywhere it appears | Its component in `site/src/components/shared/`, or its knobs in `tokens/components.css` (`--disclosure-*`, `--button-*`, `--chip-*`, `--toggle-*`, `--segmented-*`, `--slider-*`, `--tabs-*`, `--callout-*`, `--section-head-*`, `--entry-row*`, `--status-tag-*`) |
| A key line | Its type's `keyLine.<type>` sentence in `rulesets/<ruleset>/phrases.json` ([Key lines](site.md#key-lines)) |
| A quick experiment | `overrides.css`, then move the result into tokens or the component |
