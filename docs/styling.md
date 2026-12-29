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
  `components/shared/shared.css`, `card.css`, and `media.css` for the shared
  components) and linted like any other. `shared.css` is the ordered list of
  `@import`s of the shared components' partials in `components/shared/styles/`.
- `site/src/styles/` holds only the global layers (reset, tokens, base,
  layout, utilities, overrides) and `diagram.css`, which is global because map
  thumbnails show on every page. A component's styles go in its `<style>` block
  (`.astro`) or in a sibling `.css` it imports (`.tsx`).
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
| `tokens/components.css` | Per-component knobs that default to semantic tokens: `--statblock-rule-color`, `--card-min-width`, `--grid-gap`, `--table-*`, `--callout-*`, `--rating-*`, `--tabs-*`, `--segmented-*`, `--slider-*`, `--class-*`, `--subclass-*`, … | One component's look without touching its code |
| `tokens/content.css` | Data-driven accents: one variable per registered entry type (`--accent-subclass`, …), item rarity, and spell school (`--school-*`) | Type, rarity, and school colors |
| `tokens/print.css` | Print sizing and margins for the wide and narrow print layouts, and the page-width breakpoint between them ([Print layout](export.md#print-layout)) | Print density, margins, or the breakpoint |

- **Components use only semantic, component, and content tokens**, never
  primitives or literal values. A color, font, size, spacing, radius, shadow, or
  duration written as a literal outside `tokens/` fails Stylelint in
  `npm run check`: hex, named, and functional colors, length and time units,
  and literal font families, weights, line heights, and shadows. Percentages,
  viewport units, `0`, `auto`, and keywords are allowed.
  `tests/repo/stylelint.test.ts` proves each rule fires.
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
  button's display, and the top bar's grid; [The frame](site/shell.md#the-frame)),
  the phone breakpoint (`40rem`) switches the toolbar's, the hero's, and the
  detail pager's knobs (`--toolbar-*`, `--active-*`, `--hero-*`,
  `--detail-pager-*`), and the detail page's (`74rem`) switches the sheet
  and sticky margin (`--detail-columns`, `--detail-margin-*`), since a media
  query can't read a custom property. The list's table hides its priority
  columns by two container queries on its results (`46rem`, then `34rem`),
  which set `--list-p2-display`, then the narrow table's
  `--list-rest-display`, `--list-shown-display`, `--list-name-inline-size`,
  and its header knobs
  ([Gallery](site/gallery.md#gallery) "The table"), and a detail sheet switches
  creatures to two columns from `42rem` (`--creature-columns`,
  `--creature-column-rule`, `--ability-strip-columns`) and narrow sheets to
  three ability boxes across below `30rem` ([Detail page](site/detail.md#detail-page)).

### Palette

- The site has one palette: warm paper and ink. Its colors are one set of
  semantic tokens (and type, rarity, and spell school colors) on `:root`, with no theme
  attribute, no `prefers-color-scheme` block, and no theme switch. Screen,
  print, and PNG capture all render with it. `tests/site/palette.test.ts`
  fails if a theme attribute or color-scheme query returns to the site's
  source.
- **The frame's colors** ([The frame](site/shell.md#the-frame)): the **binding**,
  the contents sidebar's dark ground (`--color-binding`), its raised ground for
  hover and the current link, its rule, ink, muted ink, title ink, a focus color
  that shows on it, and a **gilt** (`--color-gilt`) for the current link's bar (a deeper gilt, `--color-gilt-deep`, is gilt on paper: the tag chip's band and tail)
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
  weights 400, 500 and 700, plus 400 and 700 italic, load. Self-hosting keeps PNG captures
  faithful.
- **Title sizes** are tokens, one for each size of hero
  ([PageHero](site/components.md#component-reference)): a tool's (`--title-page`,
  which `--text-h1` reads) for lists, the create page, and account pages; an entry's or a rules
  page's (`--title-detail`); and a cover's (`--title-display`) for a source.
  The landing page's logo is sized from `--title-landing`.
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
  (a class table's column, a class card, and a class page's at-a-glance strip), and as the
  header of any table column that names a die (`d8`, or `1d8`), whether a
  pipe table in text or a spawn table's roll, in a piece of equipment's
  lines (a weapon's damage and versatile die), and in pipe-table body cells on
  templates that enable table-cell dice (`variant-rule-page`), capped at two
  repeated die icons (`3d6` renders as `3` plus the d6 icon). The shapes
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
  component nests (`Heading.tsx`), so their size comes from a component
  token instead: `--card-title-size`, `--statblock-title-size`,
  `--statblock-heading-size`. The site title and a detail page's summary line
  read `--site-title-size` and `--entry-summary-size`. Headings use
  `--font-heading` (small caps) at the label weight and the tight leading,
  but an `h1`, which is in the display face.
- **Stat block sections.** Every section heading inside a stat block carries
  the `statblock-heading` class, which `statblock.css` styles once: the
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

Every pattern has one component in `site/src/components/shared/`, styled by
`shared.css` beside them, and every page builds the pattern through it.
[site/components.md](site/components.md) lists the set, says when to reuse,
extend, or create a component, and describes each one.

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
  `rules/pages.json`, plus its Extensions page when it has one, and every
  source page `site/dist` holds ([Source pages](site/landing.md#source-pages)). On the
  first detail page at 390px it also checks the contents drawer
  (`scripts/a11y/drawer.ts`): Tab reaches no link of the closed drawer, opening
  it moves focus to its first link, and Escape returns focus to the menu
  button ([The frame](site/shell.md#the-frame)). On the filtered type's page, at
  390 and 1440px, it collects the first card by its bookmark, opens the
  Collection's drawer, and checks the page with it open
  (`scripts/a11y/collection.ts`); focus must move into the drawer, and Escape
  must close it and return focus to the Collection button
  ([The Collection](site/collection.md#the-collection)). On the same page, at 390 and
  1440px, it opens a filter's popover and checks the page with it open
  (`scripts/a11y/popover.ts`); focus must move into it, and Escape must
  return focus to its button. At 1440 and 820px it presses Enter on the first
  row or card and checks the page with the preview open, a pane and then a
  sheet (`scripts/a11y/preview.ts`); the row must read selected, and Escape
  must close the preview and return focus to the row
  ([Gallery](site/gallery.md#gallery) "The preview pane"). It also checks the search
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
  the heading levels, the link underlines, and the rhythm; every standard
  component ([site/components.md](site/components.md)) in its layouts and
  states;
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
- **Audits.** The [`ui-review`](../.agents/skills/ui-review/SKILL.md) skill
  judges chosen page types on the built site at the same three widths, scores
  each component from 1 to 10 on consistency, clarity, mobile and desktop
  legibility, navigation, and aesthetics, and files one `ui` issue per page
  type, a table of scores, issues, and suggestions, for the owner to direct.
  It builds nothing; each direction becomes its own issue or spec amendment.
- **UI changes are dev work**, on `dev/` branches, labeled `ui` automatically.
  Routines never touch `site/`; CI rejects it.

## Where the rules live

- `site/src/styles/`: the layers and `tokens/`.
- `stylelint.config.mjs` and `tests/repo/stylelint.test.ts`.
- `site/src/components/shared/` and `tests/site/shared-components.test.ts`.
- `tests/site/motion.test.ts`, `tests/site/palette.test.ts`, and
  `site/src/styleguide/design-tokens.ts`.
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
| A standard component, everywhere it appears | Its knobs in `tokens/components.css` (`--button-*`, `--chip-*`, `--tag-*`, `--rating-*`, `--count-*`, `--card-*`, `--section-heading-*`, `--entry-row*`, `--callout-*`, …), or its layouts in `site/src/components/shared/` ([Components](site/components.md#reuse-extend-or-create)) |
| A key line | Its type's `keyLine.<type>` sentence in `rulesets/<ruleset>/phrases.json` ([Key lines](site/gallery.md#key-lines)) |
| A quick experiment | `overrides.css`, then move the result into tokens or the component |
