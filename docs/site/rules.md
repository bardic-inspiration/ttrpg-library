# Rules pages

## Purpose

The site's rules pages: chapters of rules with list and table views, and the accordion pages. The data they read is in [rulesets.md](../rulesets.md#rules-pages).

## Behavior

### Rules pages

Each page in a ruleset's `rules/pages.json` builds at
`/<ruleset>/rules/<page>/` ([Rules pages](../rulesets.md#rules-pages)), from
`site/src/components/rules/`:

- **Its blocks, in order.** Prose renders as sections with headings a level
  below the page's; a primitives block and a group tree render each
  primitive and group as a section of its own.
- **An anchored section per primitive and group**, with the id
  `<type>-<id>`, so a link lands on it and two types on one page can't
  collide. A primitive's section shows its name and its rules: with its
  type's body part when its registry template has one (a condition's
  effects; equipment's description and lines, as on its card, in a card
  frame, a leaf group's pieces in a grid of them), otherwise its rules text as
  paragraphs when that is all it has (a weapon property), its `tag` in
  brackets after its name when it has one (a glossary term, "Attack
  [Action]"), or its `stats` as
  labeled lines (the group it sits in isn't repeated). A group's shows its name, its `note`,
  and its `text`. Each lists its forward refs and back-refs under
  the ruleset's labels, like a detail page's Links, with its links to
  homebrew (an extension or a custom entry) after them under a "Homebrew"
  label, as an SRD page's [Homebrew links](detail.md#detail-page). A union group
  lists its members as links.
- **Cross-listed primitives**, from a primitives block's `crossList`: each
  sits among the block's primitives by name as a heading with its type in
  brackets, "Blinded [Condition]", linked to its section on its own page,
  with no anchor here.
- **Its extensions**, at the bottom: the extensions whose primitives would
  sit on this page, by type or by group, in a list with a search box that
  narrows it as you type, each linked to its card and identified by origin.
  With no matches, Clear restores all rows and returns focus to the search.
  A link at the end of the chapter goes back to the top.
- **No export of its own**: a rules page is for reference on the web, and the
  Collection's export acts on the Collection alone ([Controls](../export.md#controls)).

The contents sidebar and the landing page list a ruleset's rules pages in
`pages.json` order ([Contents sidebar](shell.md#contents-sidebar),
[Landing page](landing.md#landing-page)).

A link to a primitive or group, from any entry or rules page, renders as its
name linked to its anchor; refs carry the anchors' paths alongside the names
(`refPaths` in `site/src/lib/data/library.ts`).

Each rules page is laid out as a reference chapter (`RulesPage.astro`, client
logic in `site/src/lib/rules/page.ts`):

- **Two columns** from `56rem`: a sticky contents list (`15rem`) on the left,
  and the page's sheet ([The frame](shell.md#the-frame) "Sheets") on the right. Below
  `56rem`, the contents list sits above the sheet in a bordered box up to
  `16rem` high that scrolls on its own.
- **The hero** opens the sheet, as a detail page's does
  ([Detail page](detail.md#detail-page)): "Rules" as an eyebrow in the rules accent, the
  page's title as the `h1`, and "<n> sections" as its summary. The contents list in the left column replaces the
  sheet's own "Contents" block.
- **Look:** each section's heading reads in small caps at `1.4rem` in the rules
  accent, with thin rules between sections. The contents list reads in Alegreya
  Sans at `0.93rem` with a `2px` strong rule on its start edge; a hovered item
  takes the rules accent, and the current item (`aria-current="location"`)
  reads bold in ink with the rules-accent start border.
- **Find:** a page with more than twelve top-level sections (`RULES_FIND_THRESHOLD`)
  shows a "Find in <page>…" field over its contents; typing hides the sections
  and contents items whose titles don't contain the text, ignoring case and
  accents.
- **Collapsed links:** each section's forward refs, back-refs, and homebrew
  links collapse into one closed disclosure (`RefLinks.astro`), "Links · <n>",
  whose homebrew group labels read "Homebrew: <label>".
- **Copy link:** each section's heading (a SectionHeading) carries a CopyLinkButton, a Ghost icon button, at its end
  that shows while the section is hovered or the button is focused, copies the
  section's URL, and confirms in the toast ("Link to Grappled copied").
- **Arriving at a section**, by anchor on load, hash change, or clicking a
  contents item, scrolls it under the top bar, marks it briefly with a gilt
  flash (instant / none under reduced motion), and marks its contents item
  current.

Each titled prose section, each primitive, and the Extensions list renders as a
plain section under its own heading, a level below the page's or its group's
(`RuleSection`, `kind` `text`), with its body under it; a prose section's own subsections show
inside it, a level down. A group's heading, note, text, and links sit over its
members' sections and the groups nested in it. A cross-listed primitive is a
heading among the sections, not an anchored section. Titled top-level prose
Sections are anchored as described above. The contents list each titled prose section, each primitive (not a cross-listed
one), each group with its subgroups nested under it, and Extensions
(`pageContents` in `site/src/lib/rules/data.ts`).

A block with `"view": "table"` (adventuring gear, mounts and vehicles, and the
weapon and tool groups) shows its members as one table (`RulesTable.astro`, a static DataTable; columns from
`site/src/lib/rules/table.ts`) in place of a section each: a name column, then
each statistic any member has (capacity, speed, crew, weight, cost) and its
description or rule. Each row is anchored at its key, so a link to a member
lands on its row (and Find hides rows by name), and a group's tables sit under its heading and its nested
groups' headings; a group's heading is its `heading` when it has one. A dice
notation in a cell ("1d8", "2d6") draws as die icons, one per die. With
`"view": "combined"` (armor), one table holds every leaf group under a group,
a delineator row on its own background naming each, anchored at the group's key. Outside a rules page, a member given an `href` (a character's equipped
item) links its name there instead and isn't anchored.
A union group has no section on the page or in its contents. Pipe tables
follow the site's one table style, scrolling in their own box when wider than
the column.

A prose section's `display` sets how it reads: `collapsible` closes it under
its title (the Glossary's conventions and abbreviations), and `timeline` and
`steps` set its nested sections on a compact `Timeline` of dots or of numbered
steps (Magic Items; Crafting Nonmagical Items). A rules page's markdown bullet
lists are throughline lists ([Components](components.md#component-reference)).
Headings nested under a section's title read smaller than it. A primitives
block's `title` and `text` head its list inside the list's sheet.

A list page with `"collapsible": true` (Weapons, Tools, Adventuring Gear) opens with a Contents box of its
titled sections, and each closes under its title, open at first. The section
links are present before the list loads. Where one list combines a group and
its subgroups, their equipment links all lead to the start of that list.
Links to individual items still select the matching row.

A rules page with `"layout": "list"` (Weapons, Tools, Adventuring Gear, Conditions,
Glossary) renders its primitives block, or a group block with `"view": "list"`
(the weapons), as a single-column selectable list
(`PreviewList.tsx`, `preview-list.css`) paired with the shared `PreviewShell`
([Components](components.md#component-reference)). The page's prose blocks
stand above the list. The list is configured, not coded per type
(`previewListConfig`, `listBlockItems` in `site/src/lib/rules/list.ts`, with the
Conditions builder in `site/src/rulesets/dnd-5e-2024/lib/condition.ts`):

- **The hero** is a sheet of its own above the list sheet, with no left-column contents list. A
  collapsible page's titled sections and Extensions, when present, are links
  across its foot in place of its summary. A lone link repeating the page title
  is omitted.
  A block's `title` and `text` head the list sheet above its search field.
- **The list sheet** holds a search field ("Find a condition…", matching names,
  tags and summaries ignoring case and accents) and a row per primitive: its name
  (a term's tag in brackets), a one-line summary (a weapon's: its damage with a die icon for
  each die, its category, Melee or Ranged, and the SRD's hand property), and `Includes` chips for other entries its text grants. A cross-listed primitive is a link row to its
  own page, with no preview.
- **The preview** (`PreviewShell`) sits beside a list at least `49rem` wide
  (`PANE_MIN_REM`, the list's own width, so a list in a text's column counts as
  narrow on any screen). It shows the selected match or the first matching row
  with a preview, with no Close button. It disappears for no matches or only
  cross-links. Filtering keeps the hash and selection intact, so clearing can
  restore the pick, and never opens a mobile sheet. The list keeps one width.
  The pane takes the
  preview's width or `--preview-list-pane-share` of the list's, whichever is
  less, and the wheel over it scrolls the page once its own text runs out. A
  list closed under its heading puts its pane away. A narrower list keeps its
  full width, and its preview is a modal `Dialog` opened by picking a row: a
  drawer from the right on a page `69rem` wide or more, a sheet from the bottom
  below that. It shows the name, `Includes` chips (selecting and scrolling to the included
  row), **Copy link** (`#<type>-<id>`), and the rule's text. The type's
  related group is optional and labeled by the config: Conditions has
  **Caused by**, non-rule back-references (excluding immunity lists and
  rule-to-rule links) grouped by display category with proportional count bars
  and official-first entry links, plus a link to the creatures immune to it;
  the Weapons page's Mastery Properties list has **Used by**, the weapons with it as one plain list of
  entry links, with no categories; a weapon has **Magic <Weapons>:**, up to five
  SRD magic items that name it, or a group it belongs to, as their base item
  (its own first, then the rarest), each link in its rarity's color; a type
  with none shows no group.
- **The A–Z rail** (a block's `"rail": "alpha"`, the Glossary) is a timeline
  along the list's left: a throughline with a medal for each letter that has a
  term, aligned with that letter's first row. The list has no scroll box of its
  own; the page scrolls. Dragging along the rail glides the page like a scroll
  bar, keeps gliding when the pointer leaves the rail, and cancels, leaving the
  page where it is, when the pointer leaves the window. Clicking a medal jumps
  to its letter; the rail is also reachable by keyboard.
- **Hash and keyboard:** selecting a row updates `#<type>-<id>` via
  `replaceState`; arriving with or changing to it selects and scrolls to that
  row (clearing any non-matching search) and opens the preview. Rows support
  `↑`/`↓`/`Home`/`End` (beside the list, the preview follows the focused row),
  `Enter`/`Space`, and `Escape`, which closes the dialog.
- **Groups, marks and depth:** an item's optional `group` heads the first row of a run of rows
  that share it, `markHtml` draws at the row's right (a campaign's chapter marks), and `depth`
  indents the row, as in a tree of maps.
- **Without JavaScript**, `PreviewList` renders nothing until mounted and
  `<noscript>` renders the standard anchored reference sections; any Extensions
  section renders below on its own sheet.

### Accordion pages

Page types (classes, species, and any page type whose components render after
its template) are long pages laid out as accordion sections
(`site/src/components/templates/parts/`, and `site/src/rulesets/<ruleset>/templates/parts/` for a ruleset's own). They and rules pages open with a
structured summary of their sections:

- **A section** (`Accordion`) is the shared disclosure
  ([Components](components.md#component-reference)), a `<details>` that
  starts collapsed, its heading inside the `<summary>`, which toggles it. Its id is its anchor:
  `<type>-<id>` for a primitive, group, or component, and `section-<slug>` for
  any other titled section (`sectionId` in `site/src/lib/entries/accordion.ts`), such
  as "Core Barbarian Traits" at `#section-core-barbarian-traits`.
- **The structured summary** (`Contents`) joins a detail page's section links
  with the template's feature, option and arrangement links. At `74rem` and
  up they appear in the margin rail. Below that, a native disclosure before
  the body holds the same links and a section count. Its columns follow its
  own width. A page without a structured summary needs two headings to get
  generated contents. Campaigns use their own tabs. In the disclosure,
  `tocBlocks` (`site/src/lib/entries/accordion.ts`) sorts items by shape:
  - **Plain sections** in a row are one bulleted list of links, a long label
    wrapping under its own text.
  - **A group whose lines hold links of their own** is a numbered list under
    the group's heading: a class's features by level, one numbered line per
    level (`featuresByLevel` in `site/src/rulesets/dnd-5e-2024/lib/class.ts`) holding a link to
    each feature by name. The level's number is a mark, linked nowhere, and
    reads to a screen reader as "Level 1:".
  - **A group of plain links** is a run of chips under its heading: a class's
    option list, or a module's contained arrangements.

  A group's heading links to its section when it has an id. An item with no
  id (`TocItem` in `site/src/lib/entries/accordion.ts`) is a label that links
  nowhere, and one with an `href` links to another page, as a module's
  contained arrangements do ([Parts](templates.md#parts)).
- **A link to a section**, or to anything inside one, opens it and every
  section around it, then scrolls to it: on load, on a new hash, and on a
  click on a link to the hash already showing. This includes every link to a
  component, from any page. Without JavaScript, a
  section still opens from its heading.
- **Printing the page** from the browser opens every section first and closes
  the ones that were closed afterwards.
- **What stays open.** A class's Features table, a
  species' lines and opening sentence, and a heading that holds sections (a
  class's Class Features, an option list) with its intro.
- **Page types.** A class page's sections are its Core Traits, "Becoming a
  <Class> as a Level 1 or Multiclass Character", each feature, each option,
  its spell list, and its subclasses; Class Features and each option list are
  open headings over theirs, and group their features by level or list their
  options in the summary. A species page's sections are its traits, open
  cards on a compact `FeatureTimeline` whose medals are small dots. Components
  that render after a template are one section each. Subclass pages use open
  level-medal timeline feature cards on screen ([Detail page](detail.md#detail-page)).
- **Class page width.** On screen a class page is as wide as its Features
  table needs, so the table's links don't wrap: never narrower than the
  detail page's column, and past the column's measure up to the main column
  (the main column is a size container, `.site-main__inner` in
  `layout.css`). Only the table sizes it; its other parts fill that width. On
  a narrower screen the table scrolls sideways in its own box, as every
  table does ([Templates](templates.md#templates)).
- **Print and PNG capture** use the same components with `mode` `print` or
  `capture`: each section renders as a plain section with its heading, and
  there is no summary.


## Where the rules live

- `site/src/components/rules/`: the rules page, its sections, lists, and tables.
- `site/src/lib/rules/`: their logic.
