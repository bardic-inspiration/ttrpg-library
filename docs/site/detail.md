# Detail page

## Purpose

An entry's page: the sheet, hero, margin, pager, and Collection button. The overview is [site.md](../site.md).

## Behavior

### Detail page

From `74rem`, a detail page (`components/detail/EntryDetail.astro`,
`components/detail/EntryFrame.astro`, `components/detail/EntrySheet.astro`,
`components/detail/EntryMargin.astro`) lays out two
columns: the **sheet** (the entry, on `--sheet-bg` with `--sheet-border`,
`--sheet-radius`, and `--sheet-shadow`, padded `--detail-sheet-padding-top`
above and `--detail-sheet-padding-inline` at the sides) beside a `17.5rem`
**margin** that sticks under the top bar and scrolls on its own. Below `74rem`,
the related lists follow the sheet, with whole sections flowing down columns where they fit.
The section links move into a native disclosure before the body, so long entries keep
their navigation near the top even without JavaScript.

- **The hero** (`EntryHero.astro`, the shared
  [PageHero](components.md#component-reference)), tinted in the type's accent, at the head of the sheet, or
  on a sheet of its own across the sheet and margin on a class, subclass,
  campaign, module, character, or variant rule page or when `hero-top`,
  `hero-corner`, or `hero-footer` slots are given. It says each fact once:
  1. **Parent-class band** (`SubclassParentBand.astro`, in `hero-top` on a
     subclass page when its parent class resolves): full-bleed `--accent-class`
     link to the parent class with text-only primary abilities, saving throws,
     and hit die.
  2. Art, only when the entry has it.
  3. **An eyebrow** in the type's accent: the type's label, then the parts of
     its key line ([Key lines](gallery.md#key-lines)) that the subtitle, band, and foot
     don't already say, "Creature · CR 14" over "Huge Dragon (Chromatic), Chaotic Evil"
     (`heroEyebrow` in `site/src/lib/detail/detail.ts`).
  4. **The name**, the page's only `h1`, in the display face at the detail size
     (`--title-detail`).
  5. **The subtitle** (the stat block's header subtitle, keeping any inline
     links), in italics at `1.15rem` in the secondary ink, omitted when it
     reads only the type's label or repeats the summary (`heroSubtitle` in
     `site/src/lib/detail/detail.ts`).
  6. **The summary**, at `1.12rem` in the secondary ink, up to `44rem` wide.
     Where the template's hero slots ask for it (`loreLink`, a character's) and
     the entry has a description, it ends with a "Lore ↓" link to the Lore
     heading (`LORE_ID`).
  7. **Actions** (`components/detail/EntryActions.tsx`, one Preact island that
     renders once hydrated in space reserved by the hero): the Collection button
     ([The Collection](collection.md#the-collection)) and **Copy link**, a Ghost button with
     a link icon, which copies the page's URL and confirms in the toast
     ([Components](components.md#component-reference) "Toast"): "Link
     copied", or "Copying isn't allowed here" when the browser refuses
     (`copyLink` in `site/src/lib/shared/copy-link.ts`). For a type with a [`form`](../site.md#type-registry), a **Make a copy** button links to the type's [create page](create.md#entry-points) with `?from=<id>`. Below `40rem` the two Ghost buttons show
     their icons alone, keeping their labels as accessible names. In the narrowest
     sheets the Collection button keeps its text and drops its icon. The page has no export controls of its own: the Collection's
     export acts on the Collection alone ([Controls](../export.md#controls)).
  8. **The corner:** the entry's source, the one it counts under in the contents
     sidebar, with its status and who it's by, linking to the source's page
     ([Components](components.md#component-reference) "Source band", `credit`;
     [Source and author](../content-model.md#source-and-author),
     [Source pages](landing.md#source-pages); an author of `"publisher"` reads as the
     ruleset's publisher, "Official SRD 5.2 by Wizards of the Coast"), and on a homebrew entry the
     **rating link** ("★ 3.4 · 5 reviews ↓", or "No reviews yet ↓") to the Reviews section
     ([Reviews](reviews.md#on-the-detail-page)). In a hero at the head of the sheet it's one line beside
     the eyebrow, without the author; below `40rem` it follows the actions. A subclass's also lists its
     **siblings** (`SubclassSiblings.astro`), the other subclasses of its parent class, each a link with its status.
  9. **Intro** (in `hero-intro` on a subclass page): its `text` rendered via
     `RulesText` in place of the summary, before the actions, and omitted from `.entry-body`.
  10. **At-a-glance strip** (`Facts` `tiles`, in `hero-footer`), cells across
      the hero's foot, each a small caps label over its content. On a class page (`ClassGlanceStrip.astro`),
      five columns: primary ability, saving throws, the hit die drawn as its
      die, training (armor, weapons, and optional tools with inline links), and
      skills. On a campaign page, Levels, Modules, Players, Length and Complexity.
      On a module page (`ModuleGlanceStrip.astro`), the module's
      [lines](templates.md#parts), Length, Levels, Encounters, and Maps, and its
      place in its campaign ("6 of 10") when it's in one; the template then leaves
      its lines out of the body (`omitIntro`). On a character page (`CharacterGlanceStrip.astro`),
      its six combat lines (Armor Class, Hit Points, Initiative, Speed,
      Proficiency Bonus, Passive Perception) in one row, three across below
      `48rem`. On a variant rule page (`VariantRuleGlanceStrip.astro`),
      Relationship, Domain, optional Complexity, Affects Core Rules, and Requires.
  11. **Subclass level track** (`SubclassLevelTrack.astro`, in `hero-footer` on
      a subclass page when its parent class resolves): 20 cells (`1..20`,
      scrollable on narrow viewports) jumping to `#class-feature-<first>` at
      subclass levels and to the parent class at class-feature levels, with
      non-overlapping under-track feature labels bounded to column 21.
- **The body** is the type's template in `screen` mode at `level={1}` with its
  first stat-block header removed (`splitNameHeader` in
  `site/src/lib/detail/detail.ts`), so the name isn't repeated on screen and the
  template's top-level sections are `h2`s under the hero's `h1`. Then a page
  type's components, in its order: each a section with its name as a heading
  one level below the entry's, anchored at `#<type>-<id>`, holding its rules
  text as paragraphs or its other `stats` as the generic lines
  (`PageComponents`), unless its template places them itself
  (`PLACES_COMPONENTS` in `site/src/lib/entries/template.ts`), as the species page
  prints its traits as titled paragraphs and the class and subclass pages
  print their features and options in their own sections.
  - **Classes:** On screen, `ClassPage` orders sections as `Progression`
    (`ClassProgression.tsx`, a level 1–20 `Slider` island omitted in
    `PreviewEntry` fragments, hiding `[data-progression-fallback]` on mount and
    restoring it for print and no-JS), `Subclasses` (cards with a timeline
    overlay toggle dispatching `class-subclass-change` to `ClassProgression`),
    `Starting equipment` (option cards with inline ref/text pills and gold,
    separated by *or*), `<Class> Spell List` (`Tabs` per present level over spell tables,
    omitted for non-casters), `Multiclassing`, a collapsed `All <Class> features`
    `Accordion` holding a compact `FeatureTimeline` (the subclass page's
    level-medal cards at a smaller size), and option lists below.
    Print and capture keep every section and feature open in SRD order without
    `<details>` or tablists.
  - **Subclasses:** on screen, open feature cards on a `FeatureTimeline`, a
    circular level-medal timeline (solid `--accent` for the first feature at a level, outlined for
    subsequent features at the same level) and `#class-feature-<id>` on each
    feature heading; in print and PNG capture, compact `Level N: Name`
    sections preserving anchors and spell tables.
  - **Creatures:** from a `42rem` sheet (`@container entry-sheet`), the stat
    block flows in two columns with a thin rule between them, with no property
    group, ability strip, trait, or action split across columns.
  - **Ability scores** read on screen as a strip of six boxes (three across in
    two-column creature mode and on sheets narrower than `30rem`), each on the
    raised sheet with a thin-rule border and a `5px` radius: the ability in
    small caps in the accent, the score bold beside its modifier, and its save
    under them ("Save +7"), a proficient save in the accent and bold. Print and
    capture keep the ability table.
  - **Page types** keep their accordion sections and contents
    ([Accordion pages](rules.md#accordion-pages)); print and PNG capture show every
    section open, the species page's traits as titled paragraphs. Magic items
    with a complete set of spell links in their effect can collapse the
    supplementary list of spells ([Templates](templates.md#templates)).
  - **Lore** (`description`) opens with a drop cap in the type's accent, three
    lines deep in the display face, under a thin rule, in the secondary ink.
  - An encounter's page renders its parts ([Parts](templates.md#parts)), then
    adds a **Difficulty** section after its template
    ([Difficulty calculator](templates.md#difficulty-calculator)). A module's page opens
    with its structured summary, then renders its parts.
- **The Reviews section** (homebrew entries only; [reviews.md](reviews.md#on-the-detail-page)) follows the body, under a
  static `Reviews` heading (`#reviews`), before the provenance line.
- **The provenance line** sits at the foot of the sheet, under a thin rule:
  created and updated dates, without naming the entry's source issues (an entry
  page links nothing on GitHub outside the contents sidebar's foot). An
  imported entry's line adds "Adapted from a work by <author>", linked to the
  source, "licensed under <license>", linked to its legal code
  ([Meta](../content-model.md#meta)).
- **The margin** (`components/detail/EntryMargin.astro`, data from
  `site/src/lib/detail/margin.ts` and `site/src/lib/detail/similar.ts`) holds its sections in
  order, each omitted when empty, each under a small uppercase label
  (Alegreya Sans 700 at `0.74rem`, tracked `0.12em`, muted ink, over a strong
  rule):
  1. **On this page** combines the template's structured section links, including
     nested features, options and contained arrangements, with the remaining
     top-level headings and Reviews when present. `bodyHeadings` reuses existing
     anchors and assigns a `section-<slug>` id to a bare heading.
     `entryContents` in `site/src/lib/detail/detail.ts` merges the links.
     A generated list needs at least two headings. A campaign keeps its tabs
     instead. Only one layout is visible at a time. A matching hash marks
     the current link, opens enclosing disclosures and brings the destination
     below the top bar, including when the same link is followed again.
  2. **Each label's links** ([content-model.md](../content-model.md#references)):
     forward refs and back-refs grouped under the ruleset's labels; a page
     type's include its components'
     ([content-model.md](../content-model.md#components)), and a back-link into a
     map's zone stays under its zone (`outsideZones` in `site/src/rulesets/dnd-5e-2024/lib/map.ts`).
     The current entry drops out before counting. Different component
     anchors and zone paths stay distinct. When a reverse link has several
     labels, a specific relationship such as "Required by" or "Set here"
     takes precedence over "Appears in" and the generic "Referenced by"
     ([The ruleset module](../rulesets.md#the-ruleset-module)).
     - Links to rules (primitives and groups of the ruleset) render as term
       chips ([Components](components.md#component-reference) "Chip");
       under the generic forward label they sit under **Rules referenced**.
     - Links to entries render as entry rows with their key lines
       ([Components](components.md#component-reference) "Entry row"), under
       **Mentions** for the generic forward label, with the list's count after
       the label ("Casts · 5"). The count excludes rule chips and is omitted
       for fixed singletons such as "Subclass of". Rows omit key lines that
       repeat only the type. Component targets (`class-feature`,
       `class-option`, `species-trait`) carry their parent's `type` accent and
       key line, labeled `"<Parent> › <Component>"` (`buildMarginIndex` in
       `site/src/lib/detail/margin.ts`). Duplicate section labels across forward and
       back-links (such as "Classes") merge into one list, and back-links
       across "Cast by" and "Referenced by" spanning two or more display
       categories consolidate into one **Referenced by** section with
       category tabs (`Tabs`), omitting the section-level count because each tab
       carries its own count; **Required by** likewise groups entries into
       category tabs when they span two or more display categories; a
       single-category back-link stays an untabbed list. A tab uses the registry
       category for a mix of types or the type's plural for a single type.
       Each list or tab groups rows by source and alphabetizes them within it.
       The page's own source comes first, then entries from other sources,
       which read in their source's color (green
       for official, brown for homebrew) with a second line holding an
       "Official" or "Homebrew" tag and the source's name. With JavaScript, the
       first eight rows per list or tab show and a **Show all <n>** link button
       reveals the rest and focuses the first new link
       (`initMarginMore` in `site/src/lib/detail/detail.ts`). Without
       JavaScript every row stays visible and the button stays hidden.
  3. **Similar <plural>:** up to six entries like this one, computed at build
     time (`buildMarginIndex` in `site/src/lib/detail/margin.ts`, `similarEntries` in
     `site/src/lib/detail/similar.ts`). When the type declares `similar` in the
     registry (`creature`: creature type near CR; `spell`: level preferring
     school; `item`: category preferring rarity; `subclass`: class), candidates
     are the type's other entries matching `match`, ordered by `prefer` matches,
     then distance on `near`, then name; a type without `similar` lists entries
     from the same source, by name. Entries from another source than the page's
     carry the same source color, status tag, and source name.
- **The set** (`components/detail/EntrySetNav.tsx`, logic in
  `site/src/lib/detail/set.ts`): a detail page steps through the list it was
  opened from:
  - **From a type's list:** its results in their order, under its filters
    ([Gallery](gallery.md#gallery) "Opening an entry").
  - **From a source page:** that source's entries of the type, by name
    ([Source pages](landing.md#source-pages)).
  - **From a detail page in the set**, by previous or next: the same set. The
    set lasts while the reader moves between detail pages in it; every
    non-detail page clears `ttrpg-library:set` on load (`layouts/Base.astro`),
    and following a margin link to another page in the same tab clears it
    before navigation. An in-page link or a rule preview keeps it.
  - **From anywhere else** (search, a margin link, a recent list, a direct
    visit): the type's list under its current filters (the session's saved
    query for the type, else the defaults).
  - The set is kept in session storage (`ttrpg-library:set`): its keys, the
    href of its list or source page, its label, and its kind. It needs
    JavaScript; without it the page has no pager.
  - **The pager**, at the end of the breadcrumb's row: a link to the
    **previous** entry, this one's **place** in the set, and a link to the
    **next**. The previous and next links have a chevron and the neighbor's
    name, ellipsized to fit up to `14rem`, titled and labelled "Previous: <name>" or
    "Next: <name>". Either end reserves the missing link's space. The place links back to
    the set and reads "27 of 45" and what narrowed the set, "· SRD 5.2,
    Dragon" for a list's active filters (the first two then "+n") or the
    source's name; its accessible name is the whole line, "27 of 45 creatures · SRD
    5.2, Dragon" or "2 of 73 creatures in Bardic's Compendium of Test
    Fixtures". The only entry of its type has no pager. Below `40rem` the names
    and what narrowed the set are left out, and the breadcrumb is a link back to the
    type's list. A long source trail can wrap between links within its part
    of the row. The current title and the pager's filter or source label
    shorten first, keeping the linked crumbs and the position readable.
  - **Outside the set:** when the entry isn't in the type's current filters,
    a line in the pager's place reads "Not in your current filters
    (<the filters>)" in italic with a small secondary **Reset filters** button.
    Reset clears the type's saved filters to the defaults, which hold every
    entry. The page then shows its pager in the new set, the toast says
    "<Plural> filters reset", and focus moves to the entry's place. An
    entry missing from `library.json` can't join a set, so Reset leaves it
    outside and saves nothing.
  - **Swipe and keys:** a quick horizontal swipe (over 70px, at least twice as
    far horizontally as vertically, within 0.7s) goes to the next entry
    leftward and the previous rightward. ← and → do the same outside
    fields and overlays. Both gestures leave sideways scrolling to a table,
    carousel row or enlarged map that overflows its box.
- `<title>` and Open Graph tags (name, summary, and art when present).


## Where the rules live

- `site/src/components/detail/`: the page's components.
- `site/src/lib/detail/`: their logic.
